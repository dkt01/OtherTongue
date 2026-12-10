/** Helpers for the tests of the rules against a base commit: a temporary git repository. */
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { cpSync, rmSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { validateContent } from '../src/validate.ts';
import { lines, schemaDir, tempFolder, validTree, writeTree } from './helpers.ts';
import type { Tree } from './helpers.ts';

export const git = (cwd: string, ...args: string[]) =>
  execFileSync('git', ['-c', 'user.name=t', '-c', 'user.email=t@example.com', ...args], {
    cwd,
    stdio: 'pipe',
  });

/** Replace `<repo>/content` with the files of `tree`. */
export function writeContent(repo: string, tree: Tree): void {
  const content = join(repo, 'content');
  rmSync(content, { recursive: true, force: true });
  cpSync(writeTree(tree), content, { recursive: true });
}

/** A git repository whose one commit holds `tree` as `content/`. */
export function repoWith(tree: Tree): string {
  const repo = tempFolder();
  git(repo, 'init', '-q');
  writeContent(repo, tree);
  // A file outside the content folder, so that the commit is never empty.
  writeFileSync(join(repo, 'README.md'), 'x\n');
  git(repo, 'add', '.');
  git(repo, 'commit', '-q', '-m', 'base');
  return repo;
}

/**
 * Commit a valid tree (after `setup`) as the base, apply `edit` to a copy of it, and validate the
 * result against the base.
 */
export function compare(
  edit: (head: Tree) => void,
  setup: (base: Tree) => void = () => {},
  migrationsDir?: string,
  tree: () => Tree = validTree,
) {
  const base = tree();
  setup(base);
  const repo = repoWith(base);
  const head = structuredClone(base);
  edit(head);
  writeContent(repo, head);
  const result = validateContent({
    root: join(repo, 'content'),
    gitDir: repo,
    base: 'HEAD',
    schemaDir,
    migrationsDir,
  });
  return { ...result, errorLines: lines(result.errors) };
}

export function assertOneError(errorLines: string[], pattern: RegExp): void {
  assert.equal(errorLines.length, 1, errorLines.join('\n'));
  assert.match(errorLines[0] ?? '', pattern);
}
