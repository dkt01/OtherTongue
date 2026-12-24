// Tests for infra/upgrade/upgrade.sh with fake docker and curl commands.
// Run: npm run test:infra
// Needs sh and tar on the PATH (Git Bash on Windows).
import { test } from 'node:test';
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
const OLD = 'v0.1.0-alpha.2';
const NEW = 'v0.1.0-alpha.3';
const digest = (letter) => letter.repeat(64);

// The fake commands read and write files of the folder in $F. `<step>.rc` makes a step fail.
const FAKE_DOCKER = `#!/bin/sh
rc() { cat "$F/$1.rc" 2>/dev/null || echo 0; }
echo "docker $*" >>"$F/calls"
case "$*" in
  ps*service=api*) echo stack-api-1 ;;
  ps*service=*) echo stack-other-1 ;;
  *environment_file*) echo "$F_SH/stack.env" ;;
  *config_files*) echo "$F_SH/src/${OLD}/infra/compose.yaml" ;;
  *State.Status*) cat "$F/status" 2>/dev/null || echo running ;;
  'inspect stack-api-1 --format {{.Config.Image}}') sed -n 's/^OT_API_DIGEST=/api@sha256:/p' "$F/stack.env" ;;
  inspect*Config.Image*) sed -n 's/^OT_CADDY_DIGEST=/caddy@sha256:/p' "$F/stack.env" ;;
  compose*' pull') exit "$(rc pull)" ;;
  compose*' up -d') exit "$(rc up)" ;;
  logs*) echo '{"message":"listening"} A record set to 203.0.113.7 for a@example.net' ;;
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
  */api/health) cat "$F/health" 2>/dev/null || echo '{"status":"ok"}' ;;
esac
`;

function host(t, { env = '', rc = {}, files = {}, newFiles = {} } = {}) {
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
      env,
    ].join('\n'),
  );
  write(
    'backup-job/backup.sh',
    'echo backup >>"$F/calls"\nexit "$(cat "$F/backup.rc" || echo 0)"\n',
  );
  write(`src/${OLD}/infra/compose.yaml`, 'services: {}\n');
  for (const [path, text] of Object.entries(files)) write(`src/${OLD}/${path}`, text);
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
          ...process.env,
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
  return { dir, run, read, calls, exists: (path) => existsSync(join(dir, path)) };
}

test('moves stack.env to the new release after a pull and a backup', (t) => {
  const h = host(t);
  const before = h.read('stack.env');
  const { status, output } = h.run();
  assert.equal(status, 0, output);
  const env = h.read('stack.env');
  assert.match(env, new RegExp(`^OT_CADDY_IMAGE=ghcr.io/example/caddy:${NEW}$`, 'm'));
  assert.match(env, new RegExp(`^OT_CADDY_DIGEST=${digest('c')}$`, 'm'));
  assert.match(env, new RegExp(`^OT_API_DIGEST=${digest('d')}$`, 'm'));
  assert.equal(h.read(`stack.env.before-${NEW}`), before);
  assert.ok(!h.exists('stack.env.next'));
  assert.ok(h.exists(`src/${NEW}/infra/compose.yaml`));
  const calls = h.calls();
  assert.ok(calls.indexOf(' pull') < calls.indexOf('backup\n'));
  assert.ok(calls.indexOf('backup\n') < calls.indexOf(' up -d'));
  assert.ok(output.includes(`${OLD} ${digest('a')} ${digest('b')}`), output);
});

const unchanged = (h) => {
  assert.match(h.read('stack.env'), new RegExp(`^OT_API_IMAGE=.*:${OLD}$`, 'm'));
  assert.ok(!h.exists('stack.env.next'));
  assert.ok(!h.calls().includes(' up -d'));
};

test('reports a command that fails without its own message', (t) => {
  const h = host(t);
  writeFileSync(join(h.dir, 'release.tar.gz'), 'not a tar file');
  const { status, output } = h.run();
  assert.notEqual(status, 0);
  assert.match(output, /failed step: get the files of the release/);
  unchanged(h);
});

test('changes nothing without a yes', (t) => {
  const h = host(t);
  assert.equal(h.run(undefined, '\n').status, 1);
  unchanged(h);
  assert.ok(!h.calls().includes('backup\n'));
});

test('-y does not ask', (t) => {
  const h = host(t);
  const { status, output } = h.run(['-y', NEW, digest('c'), digest('d')], '');
  assert.equal(status, 0, output);
});

for (const step of ['pull', 'backup']) {
  test(`changes nothing if the ${step} fails`, (t) => {
    const h = host(t, { rc: { [step]: 1 } });
    const { status, output } = h.run();
    assert.equal(status, 1);
    assert.match(output, step === 'pull' ? /failed step: pull the images/ : /failed step: back up/);
    assert.match(output, /state: the running stack and stack\.env did not change/);
    unchanged(h);
  });
}

test('stops on a variable that stack.env does not have', (t) => {
  const h = host(t, {
    newFiles: { 'infra/.env.example': 'OT_ADDED=x\n# OT_OPTIONAL=1\n' },
  });
  const { status, output } = h.run();
  assert.equal(status, 1);
  assert.match(output, /OT_ADDED/);
  assert.doesNotMatch(output, /OT_OPTIONAL/);
  unchanged(h);
});

test('refuses bad arguments before it does anything', (t) => {
  const h = host(t);
  for (const args of [[NEW], [NEW, 'abc', digest('d')], ['main', digest('c'), digest('d')]]) {
    assert.equal(h.run(args).status, 1, args.join(' '));
  }
  assert.equal(h.calls(), '');
});

for (const [name, options] of [
  ['the health check fails', { newFiles: {}, health: true }],
  ['the stack does not start', { rc: { up: 1 } }],
]) {
  test(`tells how to go back if ${name}`, (t) => {
    const h = host(t, options);
    if (options.health) writeFileSync(join(h.dir, 'health'), '{"status":"down"}\n');
    const { status, output } = h.run();
    assert.equal(status, 1);
    assert.match(output, /to go back: sh .*upgrade\.sh v0\.1\.0-alpha\.2 a{64} b{64}/);
    const report = h.read('upgrade-report.txt');
    assert.match(
      report,
      options.health ? /failed step: check the new stack/ : /failed step: start/,
    );
    assert.match(
      report,
      options.health ? /does not answer ok: \{"status":"down"/ : /did not start/,
    );
    assert.match(report, /state: stack\.env has the images of/);
    assert.match(report, /last log lines of api\n.*listening.*<ip>.*<email>/);
    assert.doesNotMatch(report, /203\.0\.113\.7|a@example|OT_PUBLIC_ORIGIN/);
  });
}

test('names what it does not update', (t) => {
  const h = host(t, {
    newFiles: {
      'infra/dns/update.sh': 'new\n',
      'infra/backup/backup.sh': 'new\n',
      'apps/api/migrations/2.sql': 'new\n',
    },
  });
  const { status, output } = h.run();
  assert.equal(status, 0, output);
  assert.match(output, /infra\/dns changed/);
  assert.match(output, /infra\/backup changed/);
  assert.match(output, /database migrations/);
  assert.doesNotMatch(output, /infra\/acme changed/);
});
