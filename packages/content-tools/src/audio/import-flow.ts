/**
 * The steps of an import and of a restore (ADR-0017 sections 3 and 6). `import-cli.ts` calls them.
 * Nothing here uploads, publishes or deletes a release.
 */
import { createHash } from 'node:crypto';
import { existsSync, mkdirSync, readdirSync, readFileSync, statSync } from 'node:fs';
import { writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { readBlobs } from '../base.ts';
import { MAX_ASSETS } from './check-stores.ts';
import { checkFormat, profileOfName } from './format/index.ts';
import { RELEASE_FILE } from './import-check.ts';
import type { Asset, Import, Plan, Trusted } from './import-check.ts';
import type { Store } from './manifest.ts';
import { checkRelease } from './release-check.ts';
import { draftRelease, fillDigests, publishedRelease } from './release-net.ts';
import type { GitHubApi } from './release-net.ts';
import { existingFromRepo, gitIn, planFromRepo } from './render-repo.ts';
import { safePath } from './tool.ts';

const MAX_FILE = 16 * 1024 * 1024;
const TAG = /^audio-([a-z]{2,3})-[0-9]{8}-[0-9]{1,3}$/;
const json = (value: unknown) => `${JSON.stringify(value, null, 2)}\n`;
const sha256 = (bytes: Uint8Array) => createHash('sha256').update(bytes).digest('hex');

/** `release.json`: the tag and the assets of one release, for the compare steps. */
export interface ReleasePlan {
  tag: string;
  tool_commit: string;
  language_id: string;
  /** The tag of the `stores/` file that a restore replaces. */
  replaces: string | null;
  assets: Asset[];
}

export function readReleasePlan(out: string): ReleasePlan {
  const plan = JSON.parse(readFileSync(join(out, RELEASE_FILE), 'utf8')) as ReleasePlan;
  if (
    TAG.exec(plan.tag)?.[1] !== plan.language_id ||
    !/^[a-f0-9]{40}([a-f0-9]{24})?$/.test(plan.tool_commit) ||
    !(plan.replaces === null || TAG.exec(plan.replaces)?.[1] === plan.language_id) ||
    !Array.isArray(plan.assets) ||
    plan.assets.length < 1 ||
    plan.assets.length > MAX_ASSETS
  )
    throw new Error(`Invalid ${RELEASE_FILE}`);
  return plan;
}

/** The files that the human uploads are the files of the list: no more, no less, not changed. */
export function checkFolder(out: string, assets: Asset[]): void {
  const names = readdirSync(join(out, 'files')).sort();
  if (names.join() !== assets.map((a) => a.name).join())
    throw new Error('files/ does not hold exactly the assets of the release');
  for (const asset of assets) {
    const bytes = readFileSync(join(out, 'files', asset.name));
    if (bytes.length !== asset.bytes || sha256(bytes) !== asset.sha256)
      throw new Error(`Changed file: ${asset.name}`);
  }
}

/** The entries, `stores/` files and takedown values of each ref. */
export function audioState(repo: string, refs: string[], language: string) {
  const entries: string[] = [];
  const stores: string[] = [];
  const takedowns: string[] = [];
  const wanted = new RegExp(
    `^content/audio/${language}/(entries/[a-f0-9]{2}/[a-f0-9]{64}|stores/[a-z0-9-]+|takedowns)\\.json$`,
  );
  for (const ref of refs) {
    const listing = gitIn(
      repo,
      ...['ls-tree', '-r', '-z', '--full-tree', ref, '--', `content/audio/${language}`],
    );
    const found = listing.split('\0').flatMap((record) => {
      const m = /^100(?:644|755) blob ([a-f0-9]+)\t(.+)$/.exec(record);
      return m && wanted.test(m[2]!) ? [{ oid: m[1]!, path: m[2]! }] : [];
    });
    const texts = readBlobs(
      found.map((f) => f.oid),
      repo,
    );
    found.forEach(({ path }, i) => {
      const kind = wanted.exec(path)![1]!;
      if (kind.startsWith('entries/')) entries.push(texts[i]!);
      else if (kind.startsWith('stores/')) stores.push(texts[i]!);
      else takedowns.push(...(JSON.parse(texts[i]!) as { takedowns: string[] }).takedowns);
    });
  }
  return { entries, stores, takedowns: new Set(takedowns) };
}

/**
 * The trusted values of one output folder. The recipes come from the profile of the checkout,
 * which the caller has proved to be the tool commit, and from the data of the named PR head.
 */
export function trustedFromRepo(repo: string, pr: unknown, plan: Plan): Trusted {
  const { mode, head_sha: sha, language_id: language } = plan;
  const profile = JSON.parse(
    readFileSync(join(repo, `tools/tts/profiles/${language}.json`), 'utf8'),
  ) as { encoding: { profile: string } };
  const items = new Map<string, unknown>(
    mode === 'render'
      ? planFromRepo(repo, pr, sha, language).map((i) => [i.id, i.recipe])
      : existingFromRepo(repo, pr, sha, language, mode).items.map((i) => [i.id, i.entry]),
  );
  const state = audioState(repo, [sha, 'origin/main'], language);
  const masters = new Set(
    state.entries.map((text) => (JSON.parse(text) as { master: { sha256: string } }).master.sha256),
  );
  return { encoding: profile.encoding.profile, items, masters, takedowns: state.takedowns };
}

/** `audio-<language>-<YYYYMMDD>-<n>` with the next free `<n>` (ADR-0009 section 5, rule 1). */
export function nextTag(language: string, date: string, used: Iterable<string>): string {
  const start = `audio-${language}-${date.replaceAll('-', '')}-`;
  let last = 0;
  for (const tag of used) {
    const n = tag.startsWith(start) ? tag.slice(start.length) : '';
    if (/^[0-9]{1,3}$/.test(n)) last = Math.max(last, Number(n));
  }
  if (last >= 999) throw new Error('No free tag for this date');
  return start + (last + 1);
}

/** The commands of the human: steps 3 to 7 of ADR-0017 section 3. */
export function commands(release: ReleasePlan, repo: string, out: string): string {
  const { tag, tool_commit: commit } = release;
  const folder = out.replaceAll('\\', '/');
  const tool = 'npm run content:audio-import --';
  return `Tag: ${tag}
Target commit: ${commit}
Assets: ${release.assets.length}

Run these in Git Bash or a POSIX shell, outside an agent session.
Only the human uploads and publishes.

gh release create ${tag} --repo ${repo} --draft --latest=false --target ${commit} --title ${tag} --notes "Audio store. Data only. See ADR-0017."
for f in "${folder}"/files/*; do gh release upload ${tag} "$f" --repo ${repo} || break; done
${tool} compare --out "${folder}"
gh release edit ${tag} --repo ${repo} --draft=false --latest=false
${tool} published --out "${folder}"
${tool} apply --out "${folder}" --into "<checkout for the PR>"

If compare fails, delete the draft (gh release delete ${tag} --repo ${repo}) and start again.`;
}

/** Step 4: the draft holds exactly the files, on the tool commit. */
export async function compareDraft(
  out: string,
  release: ReleasePlan,
  repo: string,
  api: GitHubApi,
): Promise<string[]> {
  checkFolder(out, release.assets);
  const found = await draftRelease(api, repo, release.tag);
  const filled = await fillDigests(api, repo, found, MAX_FILE);
  return checkRelease(release.tag, release.assets, filled, {
    draft: true,
    targetCommit: release.tool_commit,
  });
}

/**
 * Step 5: the published release is immutable, its tag is at the tool commit, and the tool commit
 * is still on main. `git` reads the remote `origin` of the checkout.
 */
export async function checkPublished(
  checkout: string,
  release: ReleasePlan,
  repo: string,
  api: GitHubApi,
): Promise<string[]> {
  const found = await publishedRelease(api, repo, release.tag);
  if (!found) return [`no published release with the tag ${release.tag}`];
  const errors = checkRelease(release.tag, release.assets, found, { draft: false });
  const ref = `refs/tags/${release.tag}`;
  // A commit tag gives one line. An annotated tag adds a line that ends with ^{}.
  const tag = gitIn(checkout, 'ls-remote', 'origin', ref, `${ref}^{}`).trim().split('\n').pop();
  if (tag?.split('\t')[0] !== release.tool_commit)
    errors.push('the tag does not point at the tool commit');
  gitIn(checkout, 'fetch', '--quiet', 'origin', 'main');
  try {
    gitIn(checkout, 'merge-base', '--is-ancestor', release.tool_commit, 'origin/main');
  } catch {
    errors.push('the tool commit is not on main');
  }
  return errors;
}

/** The content file in `into`. No path component can be a link. */
function target(into: string, path: string): string {
  const content = join(into, 'content');
  const file = join(content, path);
  safePath(content, file);
  mkdirSync(dirname(file), { recursive: true });
  return file;
}

/** Write a new file. An existing file stays as it is. */
function create(file: string, data: string | Buffer): void {
  if (!existsSync(file)) writeFileSync(file, data, { flag: 'wx' });
  else if (!readFileSync(file).equals(Buffer.from(data)))
    throw new Error(`The file exists with other content: ${file}`);
}

/** Change a file only from the content that the checks saw. */
function change(file: string, from: string, to: string | Buffer): void {
  const now = readFileSync(file);
  if (now.equals(Buffer.from(to))) return;
  if (!now.equals(Buffer.from(from)))
    throw new Error(`The file differs from the one that was checked: ${file}`);
  writeFileSync(file, to);
}

const storePath = (language: string, tag: string) => `audio/${language}/stores/${tag}.json`;
const newStore = (release: ReleasePlan) =>
  json({
    tag: release.tag,
    language_id: release.language_id,
    replaced_by: null,
    assets: release.assets,
  });

/** Step 6: put the entries and the `stores/` file into a checkout, for the PR. */
export function applyImport(
  into: string,
  result: Import,
  trusted: Trusted,
  release: ReleasePlan | undefined,
): string[] {
  const written: string[] = [];
  if (release) {
    if (json(release.assets) !== json(result.assets))
      throw new Error('The release does not hold the assets of the output folder');
    const path = storePath(release.language_id, release.tag);
    create(target(into, path), newStore(release));
    written.push(path);
  } else if (result.assets.length) throw new Error('The files need a release first');
  for (const [path, bytes] of result.entries) {
    const file = target(into, path);
    if (result.plan.mode === 'render') create(file, bytes);
    else {
      const id = (JSON.parse(bytes.toString('utf8')) as { id: string }).id;
      change(file, json(trusted.items.get(id)), bytes);
    }
    written.push(path);
  }
  return written;
}

/** Step 6 of a restore: the new `stores/` file, and `replaced_by` in the old one. */
export function applyRestore(into: string, release: ReleasePlan): string[] {
  const { language_id: language, replaces } = release;
  if (!replaces) throw new Error('This release is not a restore');
  const oldFile = target(into, storePath(language, replaces));
  const text = readFileSync(oldFile, 'utf8');
  const old = JSON.parse(text) as Store;
  if (old.replaced_by !== null && old.replaced_by !== release.tag)
    throw new Error(`${replaces} is already replaced by ${old.replaced_by}`);
  create(target(into, storePath(language, release.tag)), newStore(release));
  change(oldFile, text, json({ ...old, replaced_by: release.tag }));
  return [storePath(language, release.tag), storePath(language, replaces)];
}

export interface Restore {
  /** The old `stores/` file of main. */
  store: Store;
  /** The mirror folder, or a copy of it. */
  from: string;
  /** A new, empty folder. */
  out: string;
  /** The taken-down values of main, and the ones that the takedown PR will add. */
  without: ReadonlySet<string>;
  /** `post.master` or rendition profile by file name, from the entries. */
  profiles: ReadonlyMap<string, string>;
  tag: string;
  toolCommit: string;
}

/**
 * In place of step 1 (ADR-0017 section 6, rule 3): each file of the old `stores/` file has its
 * name, size and SHA-256, and passes the format check.
 */
export function prepareRestore(restore: Restore): ReleasePlan {
  const { store, from, out, without, profiles, tag, toolCommit } = restore;
  const assets = store.assets.filter((a) => !without.has(a.sha256));
  if (assets.length === 0)
    throw new Error('All files of this release are taken down. It needs no new release.');
  mkdirSync(join(out, 'files'), { recursive: true });
  for (const asset of assets) {
    // The name becomes a path: check it first.
    if (!/^[a-f0-9]{64}\.(flac|webm)$/.test(asset.name) || !asset.name.startsWith(asset.sha256))
      throw new Error(`Bad asset name: ${asset.name}`);
    const source = join(from, asset.name);
    if (statSync(source).size > MAX_FILE) throw new Error(`Too large: ${asset.name}`);
    const bytes = readFileSync(source);
    if (bytes.length !== asset.bytes || sha256(bytes) !== asset.sha256)
      throw new Error(`Wrong hash or size: ${asset.name}`);
    checkFormat(bytes, profiles.get(asset.name) ?? profileOfName(asset.name));
    writeFileSync(join(out, 'files', asset.name), bytes, { flag: 'wx' });
  }
  const release: ReleasePlan = {
    tag,
    tool_commit: toolCommit,
    language_id: store.language_id,
    replaces: store.tag,
    assets,
  };
  writeFileSync(join(out, RELEASE_FILE), json(release), { flag: 'wx' });
  return release;
}
