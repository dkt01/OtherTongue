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
import type { PlanItem, RenderProfile } from './plan.ts';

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
 * The keys to render for one PR head. `pr` is the pull request object of the GitHub API. The
 * profile comes from the checkout; the data comes from `sha`; entries from `sha` and origin/main.
 */
export function planFromRepo(repo: string, pr: unknown, sha: string, language: string): PlanItem[] {
  checkPr(pr, sha);
  gitIn(repo, 'fetch', '--quiet', 'origin', sha);
  const profile = JSON.parse(
    readFileSync(join(repo, `tools/tts/profiles/${language}.json`), 'utf8'),
  ) as RenderProfile;
  const tree = (ref: string) =>
    readTree(gitIn(repo, 'ls-tree', '-r', '-z', '--full-tree', ref, '--', 'content'), language);
  const head = tree(sha);
  const main = tree('origin/main');
  const data = mkdtempSync(join(tmpdir(), 'ot-tts-plan-'));
  try {
    writeBlobs(repo, head.files, data);
    return buildPlan(
      join(data, 'content'),
      language,
      profile,
      (id) => head.entries.has(id) || main.entries.has(id),
    );
  } finally {
    rmSync(data, { recursive: true, force: true });
  }
}

/** `YYYY-MM-DD` of the local date, with no locale data. */
export function localDate(now: Date): string {
  const two = (n: number) => String(n).padStart(2, '0');
  return `${now.getFullYear()}-${two(now.getMonth() + 1)}-${two(now.getDate())}`;
}
