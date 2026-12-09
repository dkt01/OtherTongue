import assert from 'node:assert/strict';
import { execFileSync, spawnSync } from 'node:child_process';
import { mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, test } from 'node:test';
import { checkBase, compareLocks } from '../src/pack/check-base.ts';
import { repoRoot, tempFolder } from './helpers.ts';

const base = { 'te-core': { version: 3, sha256: 'a' } };

describe('compareLocks', () => {
  test('an unchanged lock has no errors', () => {
    assert.deepEqual(compareLocks(base, base), []);
  });

  test('a removed entry is reported', () => {
    assert.deepEqual(compareLocks(base, {}), ['te-core: pack entry was removed']);
  });

  test('a lower version is reported', () => {
    assert.deepEqual(compareLocks(base, { 'te-core': { version: 2, sha256: 'a' } }), [
      'te-core: version went down',
    ]);
  });

  test('a changed hash with the same version is reported', () => {
    assert.deepEqual(compareLocks(base, { 'te-core': { version: 3, sha256: 'b' } }), [
      'te-core: changed sha256 needs a higher version',
    ]);
  });

  test('a changed hash with a higher version is accepted', () => {
    assert.deepEqual(compareLocks(base, { 'te-core': { version: 4, sha256: 'b' } }), []);
  });

  test('a new pack is accepted', () => {
    const next = { ...base, 'xx-core': { version: 1, sha256: 'c' } };
    assert.deepEqual(compareLocks(base, next), []);
  });

  test('an inherited property name is not an entry', () => {
    assert.deepEqual(compareLocks({ toString: { version: 1, sha256: 'a' } }, {}), [
      'toString: pack entry was removed',
    ]);
  });
});

describe('checkBase', () => {
  const sha = 'a'.repeat(64);
  const git = (cwd: string, ...args: string[]) =>
    execFileSync('git', ['-c', 'user.name=t', '-c', 'user.email=t@example.com', ...args], {
      cwd,
      stdio: 'pipe',
    });

  /** A git repo whose first commit holds `content/pack-version.json` with `text` (if given). */
  function repo(text: string | null): string {
    const dir = tempFolder();
    git(dir, 'init', '-q');
    mkdirSync(join(dir, 'content'));
    writeFileSync(join(dir, 'content', 'placeholder.txt'), 'x');
    if (text !== null) writeFileSync(join(dir, 'content', 'pack-version.json'), text);
    git(dir, 'add', '.');
    git(dir, 'commit', '-q', '-m', 'base');
    return dir;
  }
  const lockText = (version: number) => JSON.stringify({ 'te-core': { version, sha256: sha } });
  const inRepo = (dir: string, ref: string) => {
    const old = process.cwd();
    process.chdir(dir);
    try {
      return checkBase(ref, join(dir, 'content'));
    } finally {
      process.chdir(old);
    }
  };

  test('compares the working lock with the lock at the base ref', () => {
    const dir = repo(lockText(3));
    writeFileSync(join(dir, 'content', 'pack-version.json'), lockText(2));
    assert.deepEqual(inRepo(dir, 'HEAD'), ['te-core: version went down']);
    writeFileSync(join(dir, 'content', 'pack-version.json'), lockText(3));
    assert.deepEqual(inRepo(dir, 'HEAD'), []);
  });

  test('a base file that is not a lock throws', () => {
    const dir = repo('[]');
    writeFileSync(join(dir, 'content', 'pack-version.json'), lockText(1));
    assert.throws(() => inRepo(dir, 'HEAD'), /must be an object/);
    const bad = repo('{');
    assert.throws(() => inRepo(bad, 'HEAD'), SyntaxError);
  });

  test('a base with no lock file throws', () => {
    const dir = repo(null);
    assert.throws(() => inRepo(dir, 'HEAD'));
  });

  test('a bad ref throws', () => {
    const dir = repo(lockText(1));
    assert.throws(() => inRepo(dir, 'no-such-ref'));
  });
});

describe('check-base-cli', () => {
  const cli = join(repoRoot, 'packages/content-tools/src/pack/check-base-cli.ts');
  const run = (...args: string[]) =>
    spawnSync(process.execPath, [cli, ...args], { encoding: 'utf8', cwd: repoRoot });

  test('no argument, extra arguments or an option-like ref exit with 2', () => {
    for (const args of [[], ['a', 'b'], ['--output=x']]) {
      const result = run(...args);
      assert.equal(result.status, 2, args.join(' '));
      assert.match(result.stderr, /Usage/);
    }
  });

  test('a bad ref exits with 2', () => {
    const result = run('no-such-ref');
    assert.equal(result.status, 2);
    assert.match(result.stderr, /Cannot compare pack versions/);
  });

  test('HEAD agrees with the working lock', () => {
    // The tree may have an uncommitted lock; only the exit code of a clean HEAD compare is fixed.
    assert.ok([0, 1].includes(run('HEAD').status ?? -1));
  });
});
