/**
 * The steps of an import and of a restore (ADR-0017 sections 3 and 6). `import-cli.ts` calls them.
 * Nothing here uploads, publishes or deletes a release.
 */
import { existsSync, mkdirSync, readdirSync, readFileSync, realpathSync } from 'node:fs';
import { statSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { isDeepStrictEqual } from 'node:util';
import { readBlobs } from '../base.ts';
import { Report } from '../report.ts';
import { MAX_ASSETS } from './check-stores.ts';
import { checkFormat, profileOfName } from './format/index.ts';
import { GIT_ID, sha256 } from './hash.ts';
import { checkImport, readPlan, RELEASE_FILE } from './import-check.ts';
import type { Import, Plan, Trusted } from './import-check.ts';
import { loadManifest } from './manifest.ts';
import type { Asset, Store } from './manifest.ts';
import { checkRelease } from './release-check.ts';
import { profiles } from './release-ci.ts';
import { allReleases, draftRelease, fillDigests, publishedRelease } from './release-net.ts';
import type { GitHubApi } from './release-net.ts';
import { existingFromRepo, gitIn, localDate, planFromRepo, toolCommit } from './render-repo.ts';
import { safePath } from './tool.ts';

const MAX_FILE = 16 * 1024 * 1024;
const TAG = /^audio-([a-z]{2,3})-[0-9]{8}-[0-9]{1,3}$/;
const HASH = /^[a-f0-9]{64}$/;
const json = (value: unknown) => `${JSON.stringify(value, null, 2)}\n`;

/** `release.json`: the tag and the assets of one release, for the compare steps. */
export interface ReleasePlan {
  tag: string;
  tool_commit: string;
  language_id: string;
  /** The tag of the `stores/` file that a restore replaces. */
  replaces: string | null;
  assets: Asset[];
}

/**
 * `release.json` of an output folder. The folder is not trusted: with a `plan.json`, it is the
 * output of a render, so the file must be of that plan and can never be a restore.
 */
export function readReleasePlan(out: string): ReleasePlan {
  const plan = JSON.parse(readFileSync(join(out, RELEASE_FILE), 'utf8')) as ReleasePlan;
  if (
    TAG.exec(plan.tag)?.[1] !== plan.language_id ||
    !GIT_ID.test(plan.tool_commit) ||
    !(plan.replaces === null || TAG.exec(plan.replaces)?.[1] === plan.language_id) ||
    !Array.isArray(plan.assets) ||
    plan.assets.length < 1 ||
    plan.assets.length > MAX_ASSETS
  )
    throw new Error(`Invalid ${RELEASE_FILE}`);
  const render = join(out, 'plan.json');
  if (existsSync(render)) {
    const made = readPlan(readFileSync(render, 'utf8'));
    if (
      plan.replaces !== null ||
      plan.tool_commit !== made.tool_commit ||
      plan.language_id !== made.language_id
    )
      throw new Error(`${RELEASE_FILE} is not of this output. Delete it and run check again.`);
  }
  return plan;
}

/** A `release.json` of a render lists exactly the files that passed the checks. */
function matchOutput(release: ReleasePlan, result: Import): void {
  if (release.replaces !== null || !isDeepStrictEqual(release.assets, result.assets))
    throw new Error('The release does not hold the assets of the output folder');
}

/** The files to upload are the files of the list: no more, no less, not changed. */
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
      const m = /^([0-9]+) [a-z]+ ([a-f0-9]+)\t(.+)$/.exec(record);
      if (!m || !wanted.test(m[3]!)) return [];
      if (m[1] !== '100644' && m[1] !== '100755') throw new Error(`Not a regular file: ${m[3]}`);
      return [{ oid: m[2]!, path: m[3]! }];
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

/** One word of a POSIX shell. */
const quote = (text: string) => `'${text.replaceAll("'", "'\\''")}'`;

/**
 * The printed steps 3 to 7 of ADR-0017 section 3. In an import, an agent can do the steps before
 * the stop; only the human publishes (Amendment 1, rules 4 and 8). In a restore, the human also
 * makes the draft and uploads (rule 9).
 */
export function commands(release: ReleasePlan, repo: string, out: string): string {
  const { tag, tool_commit: commit } = release;
  const folder = quote(out.replaceAll('\\', '/'));
  const tool = 'npm run content:audio-import --';
  const restore = release.replaces !== null;
  const draftSteps = `gh release create ${tag} --repo ${repo} --draft --prerelease --latest=false --target ${commit} --title ${tag} --notes "Audio store. Data only. See ADR-0017."
for f in ${folder}/files/*; do gh release upload ${tag} "$f" --repo ${repo} || break; done
${tool} compare --out ${folder}`;
  const publish = `gh release edit ${tag} --repo ${repo} --draft=false --latest=false`;
  const after = `${tool} published --out ${folder}
${tool} apply --out ${folder} --into "<checkout for the PR>"`;
  const remove = `gh release delete ${tag} --repo ${repo}`;
  const steps = restore
    ? `This is a restore. Only the human makes the draft, uploads and publishes, outside an agent session.

${draftSteps}

Publish only if compare passes:

${publish}
${after}

If compare fails, the human deletes the draft (${remove}) and starts again.`
    : `Make the draft pre-release and compare it (the agent in an audio render bead, or the human):

${draftSteps}

If compare fails, delete the draft (${remove}). Then start again.
An agent deletes only a draft that it made in the same bead. Run the check in docs/building.md,
"Audio import" step 2, first.

If compare passes, STOP. Only the human publishes. An agent asks the human to publish. After that,
it does not change or delete the draft (docs/building.md, "Audio import" step 3).

The human publishes, outside an agent session:

${publish}

After the publication:

${after}`;
  return `Tag: ${tag}
Target commit: ${commit}
Assets: ${release.assets.length}

Run these in Git Bash or a POSIX shell.

${steps}`;
}

/** Step 4: the draft is a pre-release that holds exactly the files, on the tool commit. */
export async function compareDraft(
  out: string,
  release: ReleasePlan,
  repo: string,
  api: GitHubApi,
): Promise<string[]> {
  checkFolder(out, release.assets);
  const found = await draftRelease(api, repo, release.tag);
  const filled = await fillDigests(api, repo, found, MAX_FILE);
  const errors = checkRelease(release.tag, release.assets, filled, {
    draft: true,
    targetCommit: release.tool_commit,
  });
  // Not in checkRelease: CI reads older releases that are not pre-releases.
  if (filled.prerelease !== true) errors.push('release is not a pre-release');
  return errors;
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

interface Write {
  /** The path under `content/`. */
  path: string;
  data: string | Buffer;
  /** The content that the checks saw. A file with none is new. */
  from?: string;
}

/**
 * Write all files or none: it checks each target first. An existing file changes only from the
 * content that the checks saw. No path component can be a link.
 */
function writeAll(into: string, writes: Write[]): string[] {
  const content = join(into, 'content');
  const pending = writes.flatMap(({ path, data, from }) => {
    const file = join(content, path);
    safePath(content, file);
    const now = existsSync(file) ? readFileSync(file) : undefined;
    if (now?.equals(Buffer.from(data))) return [];
    if (from === undefined && now) throw new Error(`The file exists with other content: ${file}`);
    if (from !== undefined && !now?.equals(Buffer.from(from)))
      throw new Error(`The file differs from the one that was checked: ${file}`);
    return [{ file, data }];
  });
  for (const { file, data } of pending) {
    mkdirSync(dirname(file), { recursive: true });
    writeFileSync(file, data);
  }
  return writes.map((w) => w.path);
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
  const writes: Write[] = [];
  if (release) {
    matchOutput(release, result);
    writes.push({ path: storePath(release.language_id, release.tag), data: newStore(release) });
  } else if (result.assets.length) throw new Error('The files need a release first');
  for (const [path, data] of result.entries) {
    if (result.plan.mode === 'render') writes.push({ path, data });
    else {
      const id = (JSON.parse(data.toString('utf8')) as { id: string }).id;
      writes.push({ path, data, from: json(trusted.items.get(id)) });
    }
  }
  return writeAll(into, writes);
}

/** Step 6 of a restore: the new `stores/` file, and `replaced_by` in the old one. */
export function applyRestore(into: string, release: ReleasePlan): string[] {
  const { language_id: language, replaces } = release;
  if (!replaces) throw new Error('This release is not a restore');
  const oldPath = storePath(language, replaces);
  safePath(join(into, 'content'), join(into, 'content', oldPath));
  const text = readFileSync(join(into, 'content', oldPath), 'utf8');
  const old = JSON.parse(text) as Store;
  if (old.replaced_by !== null && old.replaced_by !== release.tag)
    throw new Error(`${replaces} is already replaced by ${old.replaced_by}`);
  return writeAll(into, [
    { path: storePath(language, release.tag), data: newStore(release) },
    { path: oldPath, data: json({ ...old, replaced_by: release.tag }), from: text },
  ]);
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

/** GitHub with the credentials of the `gh` login, and `owner/name` of the repository. */
export interface Github {
  api: GitHubApi;
  name: string;
}

/** The tags that are taken: tags, releases with drafts, and the stores files of main. */
export async function takenTags(repo: string, github: Github, language: string) {
  const refs = gitIn(repo, 'ls-remote', '--tags', 'origin', `audio-${language}-*`);
  const tags = [...refs.matchAll(/refs\/tags\/(audio-[a-z0-9-]+)/g)].map((m) => m[1]!);
  const releases = (await allReleases(github.api, github.name)).map((r) => r.tag_name);
  return [...tags, ...releases, ...mainTags(repo, language)];
}

const mainTags = (repo: string, language: string) =>
  audioState(repo, ['origin/main'], language).stores.map(
    (text) => (JSON.parse(text) as { tag: string }).tag,
  );

/**
 * The checks of step 1, with the recipes of this checkout, which must be a clean checkout of the
 * tool commit on main (section 3, step 2).
 */
export async function checkOutput(repo: string, out: string, github: Github) {
  const plan = readPlan(readFileSync(join(out, 'plan.json'), 'utf8'));
  if (toolCommit(repo) !== plan.tool_commit)
    throw new Error(`Run this from a clean checkout of the tool commit ${plan.tool_commit}`);
  const pr = await github.api.json(`repos/${github.name}/pulls/${plan.pr}`);
  if (pr === undefined) throw new Error(`No pull request ${plan.pr}`);
  const trusted = trustedFromRepo(repo, pr, plan);
  return { trusted, result: checkImport(out, trusted) };
}

/** Step 1 and 2: check the output, write `release.json`, and give the next commands. */
export async function checkStep(
  repo: string,
  out: string,
  github: Github,
  now: Date,
): Promise<string> {
  const { result } = await checkOutput(repo, out, github);
  const { plan, assets, entries } = result;
  const passed = `The output folder passes: ${entries.size} entries, ${assets.length} files.`;
  if (assets.length === 0)
    return `${passed}\nNo release is needed. Run: npm run content:audio-import -- apply --out ${quote(out)} --into <checkout for the PR>`;
  const path = join(out, RELEASE_FILE);
  let release: ReleasePlan;
  if (existsSync(path)) {
    release = readReleasePlan(out);
    matchOutput(release, result);
    if (mainTags(repo, plan.language_id).includes(release.tag))
      throw new Error(`A stores file of main has the tag ${release.tag}`);
  } else {
    const tags = await takenTags(repo, github, plan.language_id);
    release = {
      tag: nextTag(plan.language_id, localDate(now), tags),
      tool_commit: plan.tool_commit,
      language_id: plan.language_id,
      replaces: null,
      assets,
    };
    writeFileSync(path, json(release), { flag: 'wx' });
  }
  checkFolder(out, release.assets);
  return `${passed}\n${commands(release, github.name, out)}`;
}

/** Step 6, after the checks of steps 1 and 5 again. */
export async function applyStep(
  repo: string,
  out: string,
  into: string,
  github: Github,
): Promise<string[]> {
  const release = existsSync(join(out, RELEASE_FILE)) ? readReleasePlan(out) : undefined;
  if (release) {
    const problems = await checkPublished(repo, release, github.name, github.api);
    if (problems.length) throw new Error(problems.join('\n'));
  }
  // `readReleasePlan` refuses a restore in a folder with a plan.json.
  if (release?.replaces) return applyRestore(into, release);
  const { trusted, result } = await checkOutput(repo, out, github);
  return applyImport(into, result, trusted, release);
}

export interface RestoreRequest {
  language: string;
  oldTag: string;
  from: string;
  out: string;
  without: string[];
}

/** A restore of a lost release, from a checkout of the newest main (section 6, rule 3). */
export async function restoreStep(
  repo: string,
  request: RestoreRequest,
  github: Github,
  now: Date,
): Promise<string> {
  const { language, oldTag, from, out, without } = request;
  if (!/^[a-z]{2,3}$/.test(language)) throw new Error('Invalid language ID');
  if (!without.every((v) => HASH.test(v))) throw new Error('--without takes a SHA-256');
  const commit = toolCommit(repo);
  if (gitIn(repo, 'rev-parse', 'origin/main').trim() !== commit)
    throw new Error('Run a restore from a checkout of the newest origin/main');
  if (existsSync(out) && readdirSync(out).length) throw new Error('The output folder is not empty');
  const problems = new Report();
  const manifest = loadManifest(join(repo, 'content'), problems);
  if (problems.errors.length) throw new Error('content/audio is not valid');
  const found = manifest.stores.get(storePath(language, oldTag));
  if (!found || found.store.replaced_by !== null)
    throw new Error(`No live stores file ${oldTag} on main`);
  const taken = audioState(repo, ['origin/main'], language).takedowns;
  const tags = await takenTags(repo, github, language);
  mkdirSync(out, { recursive: true });
  const release = prepareRestore({
    store: found.store,
    from: realpathSync(from),
    out,
    without: new Set([...taken, ...without]),
    profiles: profiles(manifest),
    tag: nextTag(language, localDate(now), tags),
    toolCommit: commit,
  });
  return commands(release, github.name, out);
}
