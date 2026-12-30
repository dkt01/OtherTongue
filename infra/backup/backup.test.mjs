// Tests for infra/backup/backup.sh and restore-test.sh with a fake docker command and fake dates.
// The retention rule is in retention.test.mjs. Run: npm run test:infra
// Needs sh on the PATH (Git Bash on Windows). infra/backup/test.sh tests the scripts with the
// real PostgreSQL and age in Docker.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { chmodSync, rmSync, statSync, symlinkSync, utimesSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { posixOnly, RECIPIENT, name, daysAgo, MAX_AGE_DAYS, job } from './backup-job.mjs';

// --- Backup ---

// 20 daily dumps, oldest first. All are inside the 183-day limit.
const OLD = Array.from({ length: 20 }, (_, i) => daysAgo(20 - i));
// Over the 183-day limit, oldest first.
const EXPIRED = [daysAgo(400), daysAgo(MAX_AGE_DAYS + 1)];

test('writes an encrypted dump, then deletes old dumps', (t) => {
  const j = job(t, { dumps: OLD });
  const { code, out } = j.backup();
  assert.equal(code, 0, out);
  const newest = j.files().at(-1);
  assert.match(newest, /^othertongue-\d{8}T\d{6}Z\.dump\.age$/);
  assert.ok(!OLD.includes(newest));
  assert.equal(j.read(join('dumps', newest)), 'age-encryption.org/v1\nPGDMP-test-data\n');
  assert.ok(j.files().length < OLD.length, 'old dumps are deleted');
  assert.ok(!j.files().some((file) => file.endsWith('.partial')));
  const [dump, age] = ['pg_dump', RECIPIENT].map((text) =>
    j.calls().find((call) => call.includes(text)),
  );
  assert.match(dump, /^exec stack-postgres-1 pg_dump .*--format=custom othertongue$/);
  assert.match(
    age,
    /--pull never --network none .*--log-driver none othertongue-backup-age:local -r/,
  );
});

test('only the owner can read a dump', posixOnly, (t) => {
  const j = job(t);
  assert.equal(j.backup().code, 0);
  assert.equal(statSync(join(j.dir, 'dumps', j.files()[0])).mode & 0o777, 0o600);
});

for (const [what, options, message] of [
  ['a failed pg_dump', { rc: { pg_dump: 1 } }, /pg_dump failed/],
  ['a failed encryption', { rc: { age: 1 } }, /age failed/],
  ['a bad setting', { settings: { OT_BACKUP_CONTAINER: '--help' } }, /OT_BACKUP_CONTAINER/],
]) {
  test(`${what} exits with an error, writes no file and deletes no recent dump`, (t) => {
    const j = job(t, { ...options, dumps: OLD });
    const { code, out } = j.backup();
    assert.notEqual(code, 0);
    assert.match(out, message);
    assert.deepEqual(j.files(), OLD);
  });

  test(`${what} still deletes the dumps that are over the 183-day limit`, (t) => {
    const j = job(t, { ...options, dumps: [...EXPIRED, ...OLD] });
    const { code, out } = j.backup();
    assert.notEqual(code, 0);
    assert.match(out, message);
    assert.deepEqual(j.files(), OLD);
  });
}

test('a stale newest dump prevents deletion and backup', (t) => {
  const j = job(t, { rc: { pg_dump: 1 }, dumps: EXPIRED });
  assert.notEqual(j.backup().code, 0);
  assert.deepEqual(j.files(), EXPIRED);
  assert.deepEqual(j.calls(), []);
});

test('output that is not an age file is not kept', (t) => {
  const j = job(t, { dumps: OLD });
  writeFileSync(join(j.dir, 'header'), 'plain text\n');
  const { code, out } = j.backup();
  assert.notEqual(code, 0);
  assert.match(out, /not an age file/);
  assert.deepEqual(j.files(), OLD);
});

test('removes an unfinished file that is more than a day old', (t) => {
  const j = job(t);
  const stale = join(j.dir, 'dumps', `.${OLD[0]}.partial.a1b2c3`);
  writeFileSync(stale, 'half');
  utimesSync(stale, new Date('2026-01-01'), new Date('2026-01-01'));
  assert.equal(j.backup().code, 0);
  assert.equal(j.files().length, 1);
});

for (const [what, settings, message] of [
  ['no backup folder setting', { OT_BACKUP_DIR: undefined }, /OT_BACKUP_DIR/],
  ['a relative backup folder', { OT_BACKUP_DIR: 'dumps' }, /OT_BACKUP_DIR/],
  ['a missing backup folder', { OT_BACKUP_DIR: '"$here/gone"' }, /folder is missing/],
  ['no container', { OT_BACKUP_CONTAINER: undefined }, /OT_BACKUP_CONTAINER/],
  ['a container name that is an option', { OT_BACKUP_CONTAINER: '--help' }, /CONTAINER/],
  ['no recipient', { OT_BACKUP_AGE_RECIPIENT: undefined }, /public age key/],
  ['two recipients', { OT_BACKUP_AGE_RECIPIENT: '"age1aaa age1bbb"' }, /public age key/],
]) {
  test(`refuses ${what}, before it calls Docker`, (t) => {
    const j = job(t, { settings });
    const { code, out } = j.backup();
    assert.notEqual(code, 0);
    assert.match(out, message);
    assert.deepEqual(j.calls(), []);
  });
}

test('refuses a private key as the recipient, and does not print it', (t) => {
  const j = job(t, { settings: { OT_BACKUP_AGE_RECIPIENT: 'AGE-SECRET-KEY-1TESTONLY' } });
  const { code, out } = j.backup();
  assert.notEqual(code, 0);
  assert.match(out, /private key/);
  assert.doesNotMatch(out, /1TESTONLY/);
  assert.deepEqual(j.calls(), []);
});

for (const mode of [0o770, 0o707]) {
  test(`refuses a backup folder with mode ${mode.toString(8)}`, posixOnly, (t) => {
    const j = job(t, { dumps: EXPIRED });
    chmodSync(join(j.dir, 'dumps'), mode);
    const { code, out } = j.backup();
    assert.notEqual(code, 0);
    assert.match(out, /dumps is .*others can write it/);
    assert.deepEqual(j.calls(), []);
    assert.deepEqual(j.files(), EXPIRED);
  });
}

test('refuses a backup folder that is a link', posixOnly, (t) => {
  const j = job(t, { settings: { OT_BACKUP_DIR: '"$here/link"' } });
  symlinkSync(join(j.dir, 'dumps'), join(j.dir, 'link'));
  const { code, out } = j.backup();
  assert.notEqual(code, 0);
  assert.match(out, /is a link/);
  assert.deepEqual(j.calls(), []);
});

test('refuses a settings file that others can write', posixOnly, (t) => {
  const j = job(t);
  chmodSync(join(j.dir, 'backup.env'), 0o666);
  const { code, out } = j.backup();
  assert.notEqual(code, 0);
  assert.match(out, /others can write it/);
  assert.deepEqual(j.calls(), []);
});

test('refuses to run with no settings file', (t) => {
  const j = job(t);
  rmSync(join(j.dir, 'backup.env'));
  assert.notEqual(j.backup().code, 0);
  assert.deepEqual(j.calls(), []);
});

test('refuses an unknown argument', (t) => {
  const j = job(t);
  assert.match(j.backup('--force').out, /usage/);
  assert.deepEqual(j.calls(), []);
});

// --- Restore test ---

const hoursAgo = (hours) => name(new Date(Date.now() - hours * 3600e3));
const removed = (j) => j.calls().some((call) => /^rm -f -v \S+-restore-\d+$/.test(call));

test('restores the newest dump when it is less than 26 hours old', (t) => {
  const newest = hoursAgo(25);
  const j = job(t, { dumps: [newest, hoursAgo(80)] });
  writeFileSync(join(j.dir, 'dumps', newest), 'newest\n');
  const { code, out } = j.restore();
  assert.equal(code, 0, out);
  assert.match(out, /passed.* 25 hours old/);
  assert.equal(j.read('restored'), 'newest\n');
  assert.ok(removed(j), 'the scratch container is removed');
});

for (const [what, dumps, message] of [
  ['is 27 hours old', [hoursAgo(27), hoursAgo(80)], /27 hours old; it must be less than 26/],
  ['has a date in the future', [hoursAgo(1), hoursAgo(-48)], /in the future/],
  ['does not exist', [], /no dump/],
]) {
  test(`fails when the newest dump ${what}`, (t) => {
    const j = job(t, { dumps });
    const { code, out } = j.restore();
    assert.notEqual(code, 0);
    assert.match(out, message);
    assert.deepEqual(j.calls(), []);
  });
}

for (const [what, rc, message] of [
  ['the database does not start', { start: 1 }, /cannot start/],
  ['the key cannot decrypt the dump', { decrypt: 1 }, /cannot decrypt/],
  ['pg_restore fails', { pg_restore: 1 }, /cannot restore/],
]) {
  test(`fails and removes the scratch database when ${what}`, (t) => {
    const j = job(t, { rc, dumps: [hoursAgo(1)] });
    const { code, out } = j.restore();
    assert.notEqual(code, 0);
    assert.match(out, message);
    assert.ok(removed(j));
  });
}

test('fails when the restored database has no applied migration', (t) => {
  const j = job(t, { dumps: [hoursAgo(1)] });
  writeFileSync(join(j.dir, 'migrations'), '0\n');
  const { code, out } = j.restore();
  assert.notEqual(code, 0);
  assert.match(out, /no applied migration/);
});

test('fails with no private key file', (t) => {
  const j = job(t, { dumps: [hoursAgo(1)] });
  assert.match(j.restore(['dumps', 'no-such-key']).out, /key file is missing/);
  assert.deepEqual(j.calls(), []);
});
