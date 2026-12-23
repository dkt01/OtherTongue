// Tests for infra/backup/offsite.sh with a fake docker command. The fake keeps the off-site
// copy in a local folder. Run: npm run test:infra
// Needs sh on the PATH (Git Bash on Windows). infra/backup/test.sh runs the real rclone.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import {
  chmodSync,
  copyFileSync,
  existsSync,
  mkdirSync,
  mkdtempSync,
  readdirSync,
  readFileSync,
  rmSync,
  symlinkSync,
  writeFileSync,
} from 'node:fs';
import { tmpdir } from 'node:os';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const HERE = dirname(fileURLToPath(import.meta.url));

// Records each call. A file `<step>.rc` makes that step fail.
const FAKE_DOCKER = `#!/bin/sh
d=\${0%/*}
rc() { cat "$d/$1.rc" 2>/dev/null || echo 0; }
echo "$*" >>"$d/calls"
case "$*" in
  exec*pg_dump*) echo PGDMP-test-data; exit "$(rc pg_dump)" ;;
  *' copy --files-from-raw - '*)
    [ "$(rc copy)" = 0 ] || exit 1
    while IFS= read -r name; do
      [ -e "$d/lost-upload" ] || cp "$d/dumps/$name" "$d/remote/$name"
    done ;;
  *' lsf --files-only '*) [ "$(rc lsf)" = 0 ] || exit 1; ls "$d/remote" ;;
  *' deletefile '*)
    [ "$(rc delete)" = 0 ] || exit 1
    for last; do :; done
    rm "$d/remote/\${last##*/}" ;;
  run*) echo age-encryption.org/v1; cat ;;
esac
`;

const posixOnly = { skip: process.platform === 'win32' && 'needs POSIX file modes' };
const AGE = 'age-encryption.org/v1\ndata\n';
const DAY = 864e5;
const name = (date) =>
  `othertongue-${date.toISOString().slice(0, 19).replaceAll(/[-:]/g, '')}Z.dump.age`;
const daysAgo = (count) => name(new Date(Date.now() - count * DAY));

// `dumps` and `remote` are file names, or [name, content] pairs.
function job(t, { settings = {}, rc = {}, dumps = [], remote = [], config = true } = {}) {
  const dir = mkdtempSync(join(tmpdir(), 'ot-offsite-'));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  for (const folder of ['dumps', 'remote', 'rclone']) mkdirSync(join(dir, folder), { mode: 0o700 });
  for (const file of ['backup.sh', 'offsite.sh', 'lib.sh']) {
    copyFileSync(join(HERE, file), join(dir, file));
    chmodSync(join(dir, file), 0o700);
  }
  writeFileSync(join(dir, 'fake-docker'), FAKE_DOCKER, { mode: 0o755 });
  if (config) writeFileSync(join(dir, 'rclone', 'rclone.conf'), '[otdropbox]\n', { mode: 0o600 });
  for (const [step, code] of Object.entries(rc))
    writeFileSync(join(dir, `${step}.rc`), `${code}\n`);
  for (const [folder, files] of Object.entries({ dumps, remote })) {
    for (const entry of files) {
      const [file, content] = Array.isArray(entry) ? entry : [entry, AGE];
      writeFileSync(join(dir, folder, file), content);
    }
  }

  // `$here` is the job folder as the shell sees it.
  const values = {
    OT_BACKUP_DIR: '"$here/dumps"',
    OT_BACKUP_AGE_RECIPIENT: 'age1testonlynotarealkey',
    OT_BACKUP_CONTAINER: 'stack-postgres-1',
    OT_BACKUP_DOCKER: '"$here/fake-docker"',
    ...settings,
  };
  writeFileSync(
    join(dir, 'backup.env'),
    'here=${0%/*}\n' +
      Object.entries(values)
        .map(([key, value]) => `${key}=${value}\n`)
        .join(''),
    { mode: 0o600 },
  );

  return {
    dir,
    run(args = []) {
      // The script needs an absolute path as the shell sees it.
      const result = spawnSync('sh', ['-c', '"$PWD/offsite.sh" "$@"', 'sh', ...args], {
        cwd: dir,
        encoding: 'utf8',
      });
      return { code: result.status, out: result.stdout + result.stderr };
    },
    remote: () => readdirSync(join(dir, 'remote')).sort(),
    local: () => readdirSync(join(dir, 'dumps')).sort(),
    calls: () => (existsSync(join(dir, 'calls')) ? readFileSync(join(dir, 'calls'), 'utf8') : ''),
  };
}

test('copies the new dump and each local dump that is at most 55 days old', (t) => {
  const recent = daysAgo(54);
  const old = daysAgo(56);
  const j = job(t, { dumps: [recent, old] });
  const { code, out } = j.run();
  assert.equal(code, 0, out);
  const made = out.match(/backup: wrote (\S+)/)[1];
  assert.deepEqual(j.remote(), [recent, made].sort());
  assert.ok(j.local().includes(old), 'the local folder keeps the older dump');
});

test('does not upload a plain file, a wrongly named file or a plain file with a dump name', (t) => {
  const fake = daysAgo(3);
  const j = job(t, {
    dumps: [
      ['othertongue.sql', 'plain text'],
      ['backup.dump.age', AGE],
      [`${daysAgo(2)}.tmp`, AGE],
      [fake, 'PGDMP plain dump\n'],
    ],
  });
  const { code, out } = j.run();
  assert.equal(code, 1, out);
  assert.match(out, new RegExp(`${fake} is not an age file; it was not copied`));
  const made = out.match(/backup: wrote (\S+)/)[1];
  assert.deepEqual(j.remote(), [made]);
});

test('does not upload a link with a dump name', posixOnly, (t) => {
  const link = daysAgo(2);
  const j = job(t);
  writeFileSync(join(j.dir, 'elsewhere'), AGE);
  symlinkSync(join(j.dir, 'elsewhere'), join(j.dir, 'dumps', link));
  const { code, out } = j.run();
  assert.equal(code, 1, out);
  assert.match(out, new RegExp(`${link} is a link; it was not copied`));
  const made = out.match(/backup: wrote (\S+)/)[1];
  assert.deepEqual(j.remote(), [made]);
});

test('a plain file with a dump name stops every off-site deletion', (t) => {
  const stale = daysAgo(120);
  const j = job(t, { dumps: [[daysAgo(3), 'plain']], remote: [stale] });
  const { code, out } = j.run();
  assert.equal(code, 1, out);
  assert.match(out, /nothing was deleted off-site/);
  assert.ok(j.remote().includes(stale));
});

test('copies nothing after a failed backup', (t) => {
  const stale = daysAgo(120);
  const j = job(t, { rc: { pg_dump: 1 }, dumps: [daysAgo(1)], remote: [stale] });
  const { code, out } = j.run();
  assert.equal(code, 1, out);
  assert.match(out, /offsite: error: the backup failed; nothing was copied/);
  assert.doesNotMatch(j.calls(), /rclone/);
  assert.deepEqual(j.remote(), [stale]);
});

test('deletes off-site dumps over 55 days old or gone locally, and no other file', (t) => {
  const expired = daysAgo(56);
  const gone = daysAgo(10);
  const kept = daysAgo(54);
  const j = job(t, {
    dumps: [expired, kept],
    remote: [expired, gone, kept, 'notes.txt'],
  });
  const { code, out } = j.run();
  assert.equal(code, 0, out);
  const made = out.match(/backup: wrote (\S+)/)[1];
  assert.deepEqual(j.remote(), ['notes.txt', kept, made].sort());
  assert.match(out, new RegExp(`offsite: deleted ${expired} off-site`));
});

test('over the delete limit, uploads the new dump and deletes nothing', (t) => {
  const remote = Array.from({ length: 6 }, (_, i) => daysAgo(i + 2));
  const j = job(t, { remote });
  const { code, out } = j.run();
  assert.equal(code, 1, out);
  assert.match(out, /6 off-site dumps are due for deletion, more than the limit of 5/);
  assert.equal(j.remote().length, 7);
  assert.doesNotMatch(j.calls(), /deletefile/);
});

test('the delete limit is a setting', (t) => {
  const remote = Array.from({ length: 6 }, (_, i) => daysAgo(i + 2));
  const j = job(t, { remote, settings: { OT_OFFSITE_MAX_DELETE: '6' } });
  const { code, out } = j.run();
  assert.equal(code, 0, out);
  assert.equal(j.remote().length, 1);
});

for (const [step, message] of [
  ['copy', /the copy failed/],
  ['lsf', /cannot list the off-site copy/],
  ['delete', /cannot delete/],
]) {
  test(`fails if the rclone ${step} step fails`, (t) => {
    const stale = daysAgo(120);
    const j = job(t, { rc: { [step]: 1 }, remote: [stale] });
    const { code, out } = j.run();
    assert.equal(code, 1, out);
    assert.match(out, message);
    assert.ok(j.remote().includes(stale));
  });
}

test('fails and deletes nothing if the new dump did not arrive', (t) => {
  const stale = daysAgo(120);
  const j = job(t, { remote: [stale] });
  writeFileSync(join(j.dir, 'lost-upload'), '');
  const { code, out } = j.run();
  assert.equal(code, 1, out);
  assert.match(out, /is not in the off-site copy/);
  assert.deepEqual(j.remote(), [stale]);
});

test('runs a pinned rclone with the dumps read-only', (t) => {
  const j = job(t);
  assert.equal(j.run().code, 0);
  const calls = j.calls();
  assert.match(calls, /rclone\/rclone:[\d.]+@sha256:[0-9a-f]{64} --config/);
  assert.match(calls, /dst=\/data,readonly/);
  assert.match(calls, /--immutable \/data otdropbox:dumps/);
});

test('needs the rclone config', (t) => {
  const j = job(t, { config: false });
  const { code, out } = j.run();
  assert.equal(code, 1, out);
  assert.match(out, /rclone\.conf is missing/);
  assert.doesNotMatch(j.calls(), /rclone/);
});

for (const [settings, message] of [
  [{ OT_OFFSITE_MAX_DELETE: 'all' }, /must be a whole number/],
  [{ OT_OFFSITE_REMOTE: 'otdropbox:' }, /must be an rclone remote and folder/],
  [{ OT_OFFSITE_REMOTE: '--flag:x' }, /must be an rclone remote and folder/],
]) {
  test(`rejects ${Object.entries(settings)[0].join('=')}`, (t) => {
    const j = job(t, { settings });
    const { code, out } = j.run();
    assert.equal(code, 1, out);
    assert.match(out, message);
    assert.deepEqual(j.remote(), []);
  });
}

test('takes no argument', (t) => {
  const j = job(t);
  const { code, out } = j.run(['--prune']);
  assert.equal(code, 1);
  assert.match(out, /usage: offsite\.sh/);
  assert.equal(j.calls(), '');
});
