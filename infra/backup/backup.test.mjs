// Tests for infra/backup/backup.sh and restore-test.sh with a fake docker command and fake dates.
// Run: npm run test:infra
// Needs sh on the PATH (Git Bash on Windows). infra/backup/test.sh tests the scripts with the
// real PostgreSQL and age in Docker.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import {
  chmodSync,
  copyFileSync,
  mkdirSync,
  mkdtempSync,
  readdirSync,
  readFileSync,
  rmSync,
  statSync,
  symlinkSync,
  utimesSync,
  writeFileSync,
} from 'node:fs';
import { tmpdir } from 'node:os';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const HERE = dirname(fileURLToPath(import.meta.url));
// Windows has no real file modes in this shell.
const posixOnly = { skip: process.platform === 'win32' && 'needs POSIX file modes' };

// Records each call. A file `<step>.rc` makes that step fail.
const FAKE_DOCKER = `#!/bin/sh
d=\${0%/*}
rc() { cat "$d/$1.rc" 2>/dev/null || echo 0; }
echo "$*" >>"$d/calls"
case "$*" in
  exec*pg_dump*) echo PGDMP-test-data; exit "$(rc pg_dump)" ;;
  exec*pg_restore*) cat >"$d/restored"; exit "$(rc pg_restore)" ;;
  exec*'count(*)'*) cat "$d/migrations" 2>/dev/null || echo 1 ;;
  'run -d '*) exit "$(rc start)" ;;
  run*--mount*) cat; exit "$(rc decrypt)" ;;
  run*) cat "$d/header" 2>/dev/null || echo age-encryption.org/v1; cat; exit "$(rc age)" ;;
esac
`;

const RECIPIENT = 'age1testonlynotarealkey';

const name = (date) =>
  `othertongue-${date.toISOString().slice(0, 19).replaceAll(/[-:]/g, '')}Z.dump.age`;
const at = (text) => name(new Date(`${text}Z`));
const days = (first, last) => {
  const names = [];
  for (let t = Date.parse(`${first}T03:15:00Z`); t <= Date.parse(`${last}T03:15:00Z`); t += 864e5) {
    names.push(name(new Date(t)));
  }
  return names;
};
const DAY = 864e5;
const daysAgo = (count) => name(new Date(Date.now() - count * DAY));
// max_age_days of backup.sh.
const MAX_AGE_DAYS = 183;

// `now` (a Date) sets the clock that backup.sh reads.
function job(t, { settings = {}, rc = {}, dumps = [], now } = {}) {
  const dir = mkdtempSync(join(tmpdir(), 'ot-backup-'));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  mkdirSync(join(dir, 'dumps'));
  chmodSync(join(dir, 'dumps'), 0o700);
  for (const file of ['backup.sh', 'lib.sh']) copyFileSync(join(HERE, file), join(dir, file));
  writeFileSync(join(dir, 'fake-docker'), FAKE_DOCKER);
  chmodSync(join(dir, 'fake-docker'), 0o755);
  writeFileSync(join(dir, 'key'), 'not a real key\n');
  for (const [step, code] of Object.entries(rc))
    writeFileSync(join(dir, `${step}.rc`), `${code}\n`);
  for (const file of dumps) writeFileSync(join(dir, 'dumps', file), 'old\n');

  // `$here` is the job folder as the shell sees it.
  const values = {
    OT_BACKUP_DIR: '"$here/dumps"',
    OT_BACKUP_AGE_RECIPIENT: RECIPIENT,
    OT_BACKUP_CONTAINER: 'stack-postgres-1',
    OT_BACKUP_DOCKER: '"$here/fake-docker"',
    ...settings,
  };
  // The shell reads backup.env, so a function there can replace `date`.
  const clock = now
    ? `date() { if [ "$*" = '-u +%s' ]; then echo ${Math.floor(now / 1000)}; else command date "$@"; fi; }\n`
    : '';
  writeFileSync(
    join(dir, 'backup.env'),
    'here=${0%/*}\n' +
      clock +
      Object.entries(values)
        .filter(([, value]) => value !== undefined)
        .map(([key, value]) => `${key}=${value}\n`)
        .join(''),
  );
  chmodSync(dir, 0o700);
  for (const file of ['backup.sh', 'lib.sh', 'backup.env']) chmodSync(join(dir, file), 0o600);

  const read = (file) => {
    try {
      return readFileSync(join(dir, file), 'utf8');
    } catch {
      return '';
    }
  };
  const sh = (script, args, env = {}) => {
    const result = spawnSync('sh', ['-c', script, 'sh', ...args], {
      cwd: dir,
      env: { ...process.env, ...env },
      encoding: 'utf8',
    });
    return { code: result.status, out: result.stdout + result.stderr };
  };
  return {
    dir,
    read,
    files: () => readdirSync(join(dir, 'dumps')).sort(),
    calls: () => read('calls').split('\n').filter(Boolean),
    backup: (...args) => sh('sh "$(pwd)/backup.sh" "$@"', args),
    restore: (args = ['dumps', 'key']) =>
      sh('OT_BACKUP_DOCKER="$(pwd)/fake-docker" sh "$RESTORE_SCRIPT" "$@"', args, {
        RESTORE_SCRIPT: join(HERE, 'restore-test.sh').replaceAll('\\', '/'),
      }),
  };
}

// --- Retention ---

for (const args of [[], ['--prune']]) {
  const mode = args[0] ?? 'backup';
  test(`future dump stops ${mode} mode before any deletion or new dump`, (t) => {
    const dumps = [at('2025-01-01T00:00:00'), at('2026-12-11T12:05:01')];
    const j = job(t, { dumps, now: new Date('2026-12-11T12:00:00Z') });
    const result = j.backup(...args);
    assert.notEqual(result.code, 0);
    assert.match(result.out, /dump othertongue-\S+ has a date more than 5 minutes in the future/);
    assert.deepEqual(j.files(), dumps.sort());
    assert.deepEqual(j.calls(), []);
  });
}

test('accepts a dump exactly 300 seconds ahead', (t) => {
  const dumps = [at('2026-12-10T03:15:00'), at('2026-12-11T12:05:00')];
  const j = job(t, { dumps, now: new Date('2026-12-11T12:00:00Z') });
  const { code, out } = j.backup('--prune');
  assert.equal(code, 0, out);
});

test('accepts a newest dump exactly 183 days old and refuses 184 days', (t) => {
  const now = new Date('2026-12-11T12:00:00Z');
  const ok = job(t, { dumps: [at('2026-06-11T12:00:00')], now });
  assert.equal(ok.backup('--prune').code, 0);
  const bad = job(t, { dumps: [at('2026-06-10T12:00:00')], now });
  const { code, out } = bad.backup('--prune');
  assert.notEqual(code, 0, out);
  assert.match(out, /newest dump is more than 183 days old/);
});

test('keeps 7 daily, 4 weekly and 6 monthly dumps', (t) => {
  const j = job(t, {
    dumps: days('2025-11-01', '2026-12-11'),
    now: new Date('2026-12-11T04:00:00Z'),
  });
  const { code, out } = j.backup('--prune');
  assert.equal(code, 0, out);
  // 2026-12-11 is a Friday. A week runs from Monday to Sunday.
  const older = [
    '2026-12-06', // the last day of each of the 4 weeks: this one, and 3 before it
    '2026-11-29',
    '2026-11-22',
    '2026-11-30', // the last day of each of the 6 months: December, and 5 before it
    '2026-10-31',
    '2026-09-30',
    '2026-08-31',
    '2026-07-31',
  ].map((day) => at(`${day}T03:15:00`));
  const expected = [...days('2026-12-05', '2026-12-11'), ...older]; // 7 days, then the rest
  assert.deepEqual(j.files(), [...new Set(expected)].sort());
});

test('keeps only the newest dump of a day', (t) => {
  const dumps = ['01:00:00', '08:09:08', '23:59:59'].map((time) => at(`2026-12-11T${time}`));
  const j = job(t, { dumps, now: new Date('2026-12-12T00:00:00Z') });
  assert.equal(j.backup('--prune').code, 0);
  assert.deepEqual(j.files(), [dumps[2]]);
});

test('deletes a dump that is more than 183 days old, also when the rule would keep it', (t) => {
  // 183 days before 2026-12-11T12:00:00 is 2026-06-11T12:00:00.
  const kept = ['2026-06-11T12:00:00', '2026-08-09T03:15:00', '2026-12-11T03:15:00'].map(at);
  const old = ['2025-12-31T03:15:00', '2026-05-31T03:15:00', '2026-06-11T11:59:59'].map(at);
  const j = job(t, { dumps: [...old, ...kept], now: new Date('2026-12-11T12:00:00Z') });
  const { code, out } = j.backup('--prune');
  assert.equal(code, 0, out);
  assert.deepEqual(j.files(), kept);
});

test('refuses pruning when the newest dump is over 183 days old', (t) => {
  const dumps = ['2020-01-01', '2020-02-29', '2021-08-09'].map((day) => at(`${day}T03:15:00`));
  const j = job(t, { dumps, now: new Date('2026-12-11T12:00:00Z') });
  const { code, out } = j.backup('--prune');
  assert.notEqual(code, 0, out);
  assert.match(out, /newest dump is more than 183 days old/);
  assert.deepEqual(j.files(), dumps);
});

// The same rule in JavaScript, to check the date arithmetic of lib.sh.
function expectedKeep(names, now) {
  const keep = new Set();
  const newestFirst = [...names].sort().reverse();
  const parts = (file) => {
    const [, y, m, d] = /-(\d{4})(\d\d)(\d\d)T/.exec(file);
    const days = Date.UTC(y, m - 1, d) / 864e5;
    return { day: days, week: Math.floor((days + 3) / 7), month: `${y}${m}` };
  };
  for (const [period, count] of [
    ['day', 7],
    ['week', 4],
    ['month', 6],
  ]) {
    const seen = new Set();
    for (const file of newestFirst) {
      const key = parts(file)[period];
      if (!seen.has(key) && seen.size < count) {
        seen.add(key);
        keep.add(file);
      }
    }
  }
  const oldest = name(new Date(now - MAX_AGE_DAYS * DAY));
  return [...keep].filter((file) => file === newestFirst[0] || file >= oldest).sort();
}

test('applies the rule over gaps, year ends and leap days', (t) => {
  // Fixed seed, so each run uses the same dates.
  let seed = 7;
  const next = (below) => (seed = (seed * 48271) % 2147483647) % below;
  for (const [start, step] of [
    ['2027-12-20', 3],
    ['2028-02-20', 2],
    ['2028-12-24', 1],
    ['2026-01-01', 40],
    ['2031-01-01', 9],
  ]) {
    const dumps = [];
    let time = Date.parse(`${start}T00:00:00Z`);
    for (let i = 0; i < 30; i++) {
      time += (next(step) + 1) * 864e5;
      dumps.push(name(new Date(time + next(86400) * 1000)));
    }
    // The run is at the end of the day of the newest dump or later.
    const now = new Date(time + DAY);
    const j = job(t, { dumps, now });
    const { code, out } = j.backup('--prune');
    assert.equal(code, 0, out);
    assert.deepEqual(j.files(), expectedKeep(dumps, now), `from ${start}`);
  }
});

test('leaves other files alone', (t) => {
  const others = ['notes.txt', 'othertongue-latest.dump.age', 'othertongue-20200101T000000Z.dump'];
  const j = job(t, {
    dumps: [...others, ...days('2025-01-01', '2025-03-01')],
    now: new Date('2025-03-02T00:00:00Z'),
  });
  assert.equal(j.backup('--prune').code, 0);
  for (const file of others) assert.ok(j.files().includes(file), file);
});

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
