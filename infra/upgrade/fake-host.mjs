// A host folder with fake docker and curl commands for upgrade.sh. This is not a test file.
// Needs sh and tar on the PATH (Git Bash on Windows).
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import {
  chmodSync,
  copyFileSync,
  existsSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  rmSync,
  writeFileSync,
} from 'node:fs';
import { tmpdir } from 'node:os';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const HERE = dirname(fileURLToPath(import.meta.url));
export const OLD = 'v0.1.0-alpha.2';
export const NEW = 'v0.1.0-alpha.3';
export const digest = (letter) => letter.repeat(64);

// The fake commands read and write files of the folder in $F. `<step>.rc` makes a step fail.
const FAKE_DOCKER = `#!/bin/sh
rc() { cat "$F/$1.rc" 2>/dev/null || echo 0; }
echo "docker $*" >>"$F/calls"
case "$*" in
  ps*service=api*) echo stack-api-1 ;;
  ps*service=postgres*) echo stack-postgres-1 ;;
  ps*service=caddy*) echo stack-caddy-1 ;;
  ps*service=*) echo stack-updater-1 ;;
  *environment_file*) echo "$F_SH/stack.env" ;;
  *config_files*) v=${OLD}; [ ! -f "$F/up.done" ] || v=${NEW}; echo "$F_SH/src/$v/infra/compose.yaml" ;;
  'inspect stack-caddy-1 --format {{.Config.Image}}') cat "$F/caddy.image" 2>/dev/null || sed -n 's/^OT_CADDY_DIGEST=/caddy@sha256:/p' "$F/stack.env" ;;
  *State.Status*) cat "$F/status" 2>/dev/null || echo running ;;
  'inspect stack-api-1 --format {{.Config.Image}}') sed -n 's/^OT_API_DIGEST=/api@sha256:/p' "$F/stack.env" ;;
  compose*' pull') [ "$(rc pull)" = 0 ] || { echo 'manifest unknown' >&2; exit 1; } ;;
  compose*' up -d') : >"$F/up.done"; [ "$(rc up)" = 0 ] || { echo 'port is already allocated' >&2; exit 1; } ;;
  logs*stack-api-1) echo '{"message":"listening"} A record set to 203.0.113.7 for a@example.net' ;;
  logs*) cat "$F/other.log" 2>/dev/null || true ;;
esac
`;

const FAKE_CURL = `#!/bin/sh
echo "curl $*" >>"$F/calls"
out=''
while [ "$#" -gt 1 ]; do
  [ "$1" != -o ] || out=$2
  shift
done
case "$1" in
  *.tar.gz) cp "$F/release.tar.gz" "$out" ;;
  */manifest.sig) [ ! -f "$F/unsigned" ] || { echo 'curl: (22) error 404' >&2; exit 22; } ;;
  */api/health) cat "$F/health" 2>/dev/null || echo '{"status":"ok"}' ;;
esac
`;

export function host(t, { rc = {}, newFiles = {} } = {}) {
  const dir = mkdtempSync(join(tmpdir(), 'ot-upgrade-'));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  const write = (path, text) => {
    mkdirSync(dirname(join(dir, path)), { recursive: true });
    writeFileSync(join(dir, path), text);
  };
  const read = (path) => readFileSync(join(dir, path), 'utf8');

  // The folder as the shell and its tar see it: Git Bash needs /c/..., not C:\...
  const shellDir = spawnSync('sh', ['-c', 'cd "$1" && pwd', 'sh', dir], {
    encoding: 'utf8',
  }).stdout.trim();

  write('bin/docker', FAKE_DOCKER);
  write('bin/curl', FAKE_CURL);
  write('bin/sleep', '#!/bin/sh\n');
  for (const tool of ['docker', 'curl', 'sleep']) chmodSync(join(dir, 'bin', tool), 0o755);
  write(
    'stack.env',
    [
      `OT_CADDY_IMAGE=ghcr.io/example/caddy:${OLD}`,
      `OT_CADDY_DIGEST=${digest('a')}`,
      `OT_API_IMAGE=ghcr.io/example/api:${OLD}`,
      `OT_API_DIGEST=${digest('b')}`,
      'OT_PUBLIC_ORIGIN=https://app.example.net',
      '',
    ].join('\n'),
  );
  write(
    'backup-job/backup.sh',
    'echo backup >>"$F/calls"\n[ ! -f "$F/backup.rc" ] || { echo "dump failed" >&2; exit 1; }\n',
  );
  write(`src/${OLD}/infra/compose.yaml`, 'services: {}\n');
  const release = {
    'infra/compose.yaml': 'services: {}\n',
    'infra/.env.example': 'OT_CADDY_IMAGE=x\nOT_PUBLIC_ORIGIN=x\n# OT_OPTIONAL=1\n',
    ...newFiles,
  };
  for (const [path, text] of Object.entries(release)) write(`release/OtherTongue/${path}`, text);
  const tar = spawnSync('sh', ['-c', 'tar czf release.tar.gz -C release OtherTongue'], {
    cwd: dir,
  });
  assert.equal(tar.status, 0, String(tar.stderr));
  for (const [step, code] of Object.entries(rc)) write(`${step}.rc`, `${code}\n`);

  const run = (args = [NEW, digest('c'), `sha256:${digest('d')}`], input = 'y\n') => {
    copyFileSync(join(HERE, 'upgrade.sh'), join(dir, 'upgrade.sh'));
    const result = spawnSync(
      'sh',
      ['-c', 'PATH="$F/bin:$PATH"; export PATH; exec sh "$F/upgrade.sh" "$@"', 'sh', ...args],
      {
        env: {
          // A setting of the computer that runs the test must not change the result.
          ...Object.fromEntries(
            Object.entries(process.env).filter(([name]) => !name.startsWith('OT_')),
          ),
          F: shellDir,
          F_SH: shellDir,
          OT_UPGRADE_TRIES: '2',
          // Must not win over stack.env.
          OT_API_DIGEST: 'from-the-shell',
        },
        input,
        encoding: 'utf8',
      },
    );
    return { status: result.status, output: result.stdout + result.stderr };
  };
  const calls = () => (existsSync(join(dir, 'calls')) ? read('calls') : '');
  return { dir, shellDir, run, read, write, calls, exists: (path) => existsSync(join(dir, path)) };
}

export const unchanged = (h) => {
  assert.match(h.read('stack.env'), new RegExp(`^OT_API_IMAGE=.*:${OLD}$`, 'm'));
  assert.ok(!h.exists('stack.env.next'));
  assert.ok(!h.calls().includes(' up -d'));
};
