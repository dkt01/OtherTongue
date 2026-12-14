/**
 * The git steps of the local render (ADR-0017 section 1): the tool commit, and the plan from the
 * PR data. `render-cli.ts` calls them for the checkout; the tests call them for a temporary one.
 */
import { execFileSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { readBlobs } from '../base.ts';
import { buildPlan, checkPr, readTree } from './plan.ts';
import type { PlanItem, TreeFile } from './plan.ts';
import { selectEntries, storeAssets } from './rework.ts';
import type { Mode, ReworkProfile } from './rework.ts';

export const gitIn = (repo: string, ...args: string[]): string =>
  execFileSync('git', args, {
    cwd: repo,
    maxBuffer: 1 << 28,
    stdio: ['ignore', 'pipe', 'pipe'],
  }).toString('utf8');

/** The tool commit: HEAD of a clean checkout, and on origin/main (ADR-0017 section 1, rule 1). */
export function toolCommit(repo: string): string {
  if (gitIn(repo, 'status', '--porcelain', '--untracked-files=all').trim())
    throw new Error('The checkout is not clean. Render from a clean checkout of a commit of main.');
  gitIn(repo, 'fetch', '--quiet', 'origin', 'main');
  try {
    gitIn(repo, 'merge-base', '--is-ancestor', 'HEAD', 'origin/main');
  } catch {
    throw new Error('HEAD is not on origin/main. Render from a commit of main.');
  }
  return gitIn(repo, 'rev-parse', 'HEAD').trim();
}

/** `owner/name` of a GitHub remote URL. The message does not quote the URL: it can hold a token. */
export function githubRepo(url: string): string {
  const found =
    /^(?:https:\/\/(?:[^@/]+@)?github\.com\/|git@github\.com:|ssh:\/\/git@github\.com\/)([\w.-]+\/[\w.-]+?)(?:\.git)?\/?$/.exec(
      url.trim(),
    );
  if (!found) throw new Error('The URL of the remote origin is not a GitHub repository');
  return found[1]!;
}

/** Write the named blobs with no checkout, so no hook, filter or symbolic link applies. */
function writeBlobs(repo: string, files: { oid: string; path: string }[], to: string): void {
  const texts = readBlobs(
    files.map((f) => f.oid),
    repo,
  );
  files.forEach(({ path }, i) => {
    const file = join(to, path);
    mkdirSync(dirname(file), { recursive: true });
    writeFileSync(file, texts[i]!);
  });
}

/**
 * Run `use` on the data of one PR head: the profile of the checkout, the trees of `sha` and
 * origin/main, and a temporary folder with the JSON data of `sha`.
 */
function withPr<T>(
  repo: string,
  pr: unknown,
  sha: string,
  language: string,
  use: (data: {
    content: string;
    profile: ReworkProfile;
    head: ReturnType<typeof readTree>;
    main: ReturnType<typeof readTree>;
  }) => T,
): T {
  checkPr(pr, sha);
  gitIn(repo, 'fetch', '--quiet', 'origin', 'main', sha);
  const profile = JSON.parse(
    readFileSync(join(repo, `tools/tts/profiles/${language}.json`), 'utf8'),
  ) as ReworkProfile;
  const tree = (ref: string) =>
    readTree(gitIn(repo, 'ls-tree', '-r', '-z', '--full-tree', ref, '--', 'content'), language);
  const head = tree(sha);
  const main = tree('origin/main');
  const folder = mkdtempSync(join(tmpdir(), 'ot-tts-plan-'));
  try {
    writeBlobs(repo, head.files, folder);
    return use({ content: join(folder, 'content'), profile, head, main });
  } finally {
    rmSync(folder, { recursive: true, force: true });
  }
}

/**
 * The keys to render for one PR head. `pr` is the pull request object of the GitHub API. The
 * profile comes from the checkout; the data comes from `sha`; entries from `sha` and origin/main.
 */
export function planFromRepo(repo: string, pr: unknown, sha: string, language: string): PlanItem[] {
  return withPr(repo, pr, sha, language, ({ content, profile, head, main }) =>
    buildPlan(content, language, profile, (id) => head.entries.has(id) || main.entries.has(id)),
  );
}

/**
 * The entries of one PR head for `screen-only` or `add-rendition`, and the release of each asset
 * of the live `stores/` files of the head and of origin/main.
 */
export function existingFromRepo(
  repo: string,
  pr: unknown,
  sha: string,
  language: string,
  mode: Mode,
) {
  return withPr(repo, pr, sha, language, ({ content, profile, head, main }) => {
    const texts = (files: TreeFile[]) =>
      readBlobs(
        files.map((f) => f.oid),
        repo,
      );
    const read = texts([...head.entries.values()]);
    const entries = new Map([...head.entries.keys()].map((key, i) => [key, read[i]!]));
    return {
      ...selectEntries(content, language, profile, mode, entries),
      profile,
      assets: storeAssets(texts([...main.stores, ...head.stores])),
    };
  });
}

/**
 * `render` and `screen-only` load only the recorded ASR file. Stop before the image build and the
 * confirmation if the profile of the checkout records none.
 */
export function requireAsrRecord(repo: string, language: string): void {
  const profile = JSON.parse(
    readFileSync(join(repo, `tools/tts/profiles/${language}.json`), 'utf8'),
  ) as { models?: { asr?: { converted_sha256?: string | null } } };
  if (!profile.models?.asr?.converted_sha256)
    throw new Error(
      'The profile records no SHA-256 of the converted ASR weights. Run `npm run tts -- convert`. ' +
        'Then add the SHA-256 that it prints to the profile on main.',
    );
}

/** `YYYY-MM-DD` of the local date, with no locale data. */
export function localDate(now: Date): string {
  const two = (n: number) => String(n).padStart(2, '0');
  return `${now.getFullYear()}-${two(now.getMonth() + 1)}-${two(now.getDate())}`;
}
