// A backup job in a temporary folder, with a fake docker command. backup.test.mjs and
// retention.test.mjs use it.
import {
  chmodSync,
  copyFileSync,
  mkdirSync,
  mkdtempSync,
  readdirSync,
  readFileSync,
  rmSync,
  writeFileSync,
} from 'node:fs';
import { spawnSync } from 'node:child_process';
import { tmpdir } from 'node:os';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

export const HERE = dirname(fileURLToPath(import.meta.url));
// Windows has no real file modes in this shell.
export const posixOnly = { skip: process.platform === 'win32' && 'needs POSIX file modes' };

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

export const RECIPIENT = 'age1testonlynotarealkey';

export const name = (date) =>
  `othertongue-${date.toISOString().slice(0, 19).replaceAll(/[-:]/g, '')}Z.dump.age`;
export const at = (text) => name(new Date(`${text}Z`));
export const days = (first, last) => {
  const names = [];
  for (let t = Date.parse(`${first}T03:15:00Z`); t <= Date.parse(`${last}T03:15:00Z`); t += 864e5) {
    names.push(name(new Date(t)));
  }
  return names;
};
export const DAY = 864e5;
export const daysAgo = (count) => name(new Date(Date.now() - count * DAY));
// max_age_days of backup.sh.
export const MAX_AGE_DAYS = 183;

// `now` (a Date) sets the clock that backup.sh reads.
export function job(t, { settings = {}, rc = {}, dumps = [], now } = {}) {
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
