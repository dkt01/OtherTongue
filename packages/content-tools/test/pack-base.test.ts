import assert from 'node:assert/strict';
import { execFileSync, spawnSync } from 'node:child_process';
import { mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, test } from 'node:test';
import { checkBase, compareLocks, compareShipped } from '../src/pack/check-base.ts';
import { repoRoot, tempFolder } from './helpers.ts';

const base = { 'te-core': { version: 3, sha256: 'a' } };

describe('compareLocks', () => {
  test('an alpha hash change also requires a higher version', () => {
    const base = { 'te-core': { version: 3, sha256: 'a', alphaSha256: 'b' } };
    assert.deepEqual(
      compareLocks(base, { 'te-core': { version: 3, sha256: 'a', alphaSha256: 'c' } }),
      ['te-core: changed sha256 needs a higher version'],
    );
    assert.deepEqual(
      compareLocks(base, { 'te-core': { version: 4, sha256: 'a', alphaSha256: 'c' } }),
      [],
    );
  });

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

describe('compareShipped', () => {
  const lock = (version: number) => ({ 'te-core': { version, sha256: 'a' } });
  const entry = (id: string, version: number) => ({
    id,
    first_pack: { packId: 'te-core', version },
  });

  test('a new ID at the bumped version is accepted', () => {
    assert.deepEqual(compareShipped([], lock(4), [entry('te-a', 5)], lock(5)), []);
  });

  test('an ID registered by an earlier bump in the same PR is reported', () => {
    const errors = compareShipped([], lock(4), [entry('te-a', 5), entry('te-b', 6)], lock(6));
    assert.equal(errors.length, 1);
    assert.match(errors[0] ?? '', /^te-a: first_pack\.version 5 is not the pack version 6/);
    assert.match(errors[0] ?? '', /--bump --register" once/);
  });

  test('an ID in the base is not checked', () => {
    assert.deepEqual(compareShipped([entry('te-a', 3)], lock(4), [entry('te-a', 3)], lock(6)), []);
  });

  test('with an unchanged version, an older first_pack is not checked (adoption)', () => {
    assert.deepEqual(compareShipped([], lock(5), [entry('te-a', 3)], lock(5)), []);
  });

  test('a first_pack above the pack version is reported', () => {
    assert.equal(compareShipped([], lock(5), [entry('te-a', 6)], lock(5)).length, 1);
  });

  test('a new pack must start at its own version', () => {
    assert.deepEqual(compareShipped([], {}, [entry('te-a', 1)], lock(1)), []);
    assert.equal(compareShipped([], {}, [entry('te-a', 2)], lock(3)).length, 1);
  });

  test('an ID of a pack with no lock entry is reported', () => {
    assert.equal(compareShipped([], {}, [entry('te-a', 1)], {}).length, 1);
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
  const inRepo = (dir: string, ref: string) => checkBase(ref, join(dir, 'content'), dir);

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

describe('checkBase with shipped IDs', () => {
  const sha = 'a'.repeat(64);
  const git = (cwd: string, ...args: string[]) =>
    execFileSync('git', ['-c', 'user.name=t', '-c', 'user.email=t@example.com', ...args], {
      cwd,
      stdio: 'pipe',
    });
  const lock = (version: number) => JSON.stringify({ 'te-core': { version, sha256: sha } });
  const ids = (...list: [string, number][]) =>
    JSON.stringify(
      list.map(([id, version]) => ({ id, first_pack: { packId: 'te-core', version } })),
    );

  /** A repo whose commit holds the given files in `content/`. */
  function repo(files: Record<string, string>): string {
    const dir = tempFolder();
    git(dir, 'init', '-q');
    mkdirSync(join(dir, 'content'));
    for (const [name, text] of Object.entries(files))
      writeFileSync(join(dir, 'content', name), text);
    git(dir, 'add', '.');
    git(dir, 'commit', '-q', '-m', 'base');
    return dir;
  }
  const write = (dir: string, name: string, text: string) =>
    writeFileSync(join(dir, 'content', name), text);
  const check = (dir: string) => checkBase('HEAD', join(dir, 'content'), dir);

  test('a missing base shipped ID file is empty', () => {
    const dir = repo({ 'pack-version.json': lock(4) });
    write(dir, 'pack-version.json', lock(5));
    write(dir, 'shipped-ids.json', ids(['te-a', 5]));
    assert.deepEqual(check(dir), []);
    write(dir, 'shipped-ids.json', ids(['te-a', 4]));
    assert.equal(check(dir).length, 1);
  });

  test('a double bump leaves a stale first_pack that is reported', () => {
    const dir = repo({ 'pack-version.json': lock(4), 'shipped-ids.json': ids(['te-old', 3]) });
    write(dir, 'pack-version.json', lock(6));
    write(dir, 'shipped-ids.json', ids(['te-old', 3], ['te-a', 5], ['te-b', 6]));
    const errors = check(dir);
    assert.equal(errors.length, 1);
    assert.match(errors[0] ?? '', /^te-a:/);
  });

  test('IDs added with one bump are accepted', () => {
    const dir = repo({ 'pack-version.json': lock(4), 'shipped-ids.json': ids(['te-old', 3]) });
    write(dir, 'pack-version.json', lock(5));
    write(dir, 'shipped-ids.json', ids(['te-old', 3], ['te-a', 5], ['te-b', 5]));
    assert.deepEqual(check(dir), []);
  });

  test('a base shipped ID file that is not valid throws', () => {
    const dir = repo({ 'pack-version.json': lock(4), 'shipped-ids.json': '{}' });
    assert.throws(() => check(dir), /must be an array/);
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

  test('a repo whose working files agree with the base exits with 0, and one that lowers a version exits with 1', () => {
    const dir = tempFolder();
    const git = (...args: string[]) =>
      execFileSync('git', ['-c', 'user.name=t', '-c', 'user.email=t@example.com', ...args], {
        cwd: dir,
        stdio: 'pipe',
      });
    const lock = (version: number) =>
      JSON.stringify({ 'te-core': { version, sha256: 'a'.repeat(64) } });
    git('init', '-q');
    mkdirSync(join(dir, 'content'));
    writeFileSync(join(dir, 'content', 'pack-version.json'), lock(3));
    git('add', '.');
    git('commit', '-q', '-m', 'base');
    const runIn = () => spawnSync(process.execPath, [cli, 'HEAD'], { encoding: 'utf8', cwd: dir });
    assert.equal(runIn().status, 0);
    writeFileSync(join(dir, 'content', 'pack-version.json'), lock(2));
    const result = runIn();
    assert.equal(result.status, 1);
    assert.match(result.stderr, /version went down/);
  });
});
