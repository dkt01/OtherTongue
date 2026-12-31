/** Helpers for the tests of the rules against a base commit: a temporary git repository. */
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { rmSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { validateContent } from '../src/validate.ts';
import { lines, schemaDir, syncTree, tempFolder, validTree } from './helpers.ts';
import type { Tree } from './helpers.ts';

export const git = (cwd: string, ...args: string[]) =>
  execFileSync('git', ['-c', 'user.name=t', '-c', 'user.email=t@example.com', ...args], {
    cwd,
    stdio: 'pipe',
  });

/** Replace `<repo>/content` with the files of `tree`. */
export function writeContent(repo: string, tree: Tree): void {
  syncTree(join(repo, 'content'), tree);
}

/** A git repository with no commit. */
function emptyRepo(): string {
  const repo = tempFolder();
  // No template: git would copy its sample hooks into each repository.
  git(repo, 'init', '-q', '--template=');
  // A file outside the content folder, so that the first commit is never empty.
  writeFileSync(join(repo, 'README.md'), 'x\n');
  return repo;
}

/** Commit `tree` as `content/`. */
export function commitContent(repo: string, tree: Tree): void {
  writeContent(repo, tree);
  // With no index, git reads every file again. It cannot miss a change that keeps size and time.
  rmSync(join(repo, '.git', 'index'), { force: true });
  git(repo, 'add', '.');
  git(repo, 'commit', '-q', '--allow-empty', '-m', 'base');
}

/** A new git repository whose one commit holds `tree` as `content/`. */
export function repoWith(tree: Tree): string {
  const repo = emptyRepo();
  commitContent(repo, tree);
  return repo;
}

/** The one repository that `compare` reuses, and the tree of its `HEAD`. */
let reused: { repo: string; head?: string } | undefined;

/** The reused repository, with `tree` as the one commit of `HEAD`. */
function reusedRepo(tree: Tree): string {
  reused ??= { repo: emptyRepo() };
  const head = JSON.stringify([...tree]);
  if (reused.head !== head) {
    reused.head = undefined;
    // Each base is a first commit: the history of one test is not the history of the next one.
    git(reused.repo, 'update-ref', '-d', 'HEAD');
    commitContent(reused.repo, tree);
    reused.head = head;
  }
  return reused.repo;
}

/**
 * Commit a valid tree (after `setup`) as the base, apply `edit` to a copy of it, and validate the
 * result against the base. `today` is the day of the run for the festival date warning.
 * `bylinePublishers` replaces the publisher list of the writer name move check.
 */
export function compare(
  edit: (head: Tree) => void,
  setup: (base: Tree) => void = () => {},
  migrationsDir?: string,
  tree: () => Tree = validTree,
  today?: string,
  bylinePublishers?: string[],
) {
  const base = tree();
  setup(base);
  const repo = reusedRepo(base);
  const head = structuredClone(base);
  edit(head);
  writeContent(repo, head);
  const result = validateContent({
    root: join(repo, 'content'),
    gitDir: repo,
    base: 'HEAD',
    schemaDir,
    migrationsDir,
    today,
    bylinePublishers,
  });
  return { ...result, errorLines: lines(result.errors) };
}

export function assertOneError(errorLines: string[], pattern: RegExp): void {
  assert.equal(errorLines.length, 1, errorLines.join('\n'));
  assert.match(errorLines[0] ?? '', pattern);
}
