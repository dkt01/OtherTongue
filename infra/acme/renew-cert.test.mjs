// Tests for infra/acme/renew-cert.sh with a fake docker command and throwaway certificates.
// Run: npm run test:infra
// Needs sh and openssl on the PATH (Git Bash on Windows). infra/acme/test.sh tests the job
// with the real client in Docker.
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync, spawnSync } from 'node:child_process';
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
  utimesSync,
  writeFileSync,
} from 'node:fs';
import { tmpdir } from 'node:os';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const SCRIPT = join(dirname(fileURLToPath(import.meta.url)), 'renew-cert.sh');
// Windows has no real file modes or symbolic links in this shell.
const posixOnly = { skip: process.platform === 'win32' && 'needs POSIX file modes' };
const has = (command) => spawnSync('sh', ['-c', `command -v ${command}`]).status === 0;

// Records each call. It runs the shell text of the `publish` service on local folders.
const FAKE_DOCKER = `#!/bin/sh
d=\${0%/*}
rc() { cat "$d/$1.rc" 2>/dev/null || echo 0; }
if [ "$1" = exec ]; then
  echo "exec $2 $3" >>"$d/calls"
  exit "$(rc "$3")"
fi
for arg; do last=$arg; done
if [ "$last" = client ]; then
  echo client >>"$d/calls"
  exit "$(rc client)"
fi
echo publish >>"$d/calls"
script=$(printf '%s\\n' "$last" | sed "s|/data/certificates|$d/store|g; s|cd /certs|cd '$d/certs'|")
CERT_NAME=$OT_ACME_CA sh -c "$script"
`;

// The smallest settings that let `openssl ca` sign one request.
const CA_CONFIG = `[ca]
default_ca = test
[test]
database = index.txt
new_certs_dir = .
rand_serial = yes
default_md = sha256
policy = any
[any]
commonName = supplied
`;

let keys;
before(() => {
  keys = mkdtempSync(join(tmpdir(), 'ot-acme-keys-'));
  const openssl = (command) =>
    execFileSync('openssl', command.split(' '), {
      cwd: keys,
      stdio: 'pipe',
      env: { ...process.env, MSYS_NO_PATHCONV: '1' },
    });
  for (const name of ['a', 'b']) {
    openssl(
      'req -x509 -newkey ec -pkeyopt ec_paramgen_curve:prime256v1 -nodes -days 30 ' +
        `-subj /CN=test.invalid -keyout ${name}.key -out ${name}.crt`,
    );
  }
  // An expired certificate for key `a`. Only `ca` takes dates in the past in each OpenSSL
  // version here: 3.5 refuses `x509 -days -1`, and 3.0 has no `x509 -not_after`.
  writeFileSync(join(keys, 'ca.cnf'), CA_CONFIG);
  writeFileSync(join(keys, 'index.txt'), '');
  openssl('req -new -key a.key -subj /CN=test.invalid -out expired.csr');
  openssl(
    'ca -batch -notext -selfsign -config ca.cnf -keyfile a.key -in expired.csr ' +
      '-startdate 20200101000000Z -enddate 20200102000000Z -out expired.crt',
  );
});
after(() => rmSync(keys, { recursive: true, force: true }));

function job(t, { settings = {}, rc = {}, cert = 'a', key = 'a' } = {}) {
  const dir = mkdtempSync(join(tmpdir(), 'ot-acme-job-'));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  for (const sub of ['store', 'certs', 'account']) mkdirSync(join(dir, sub));
  copyFileSync(SCRIPT, join(dir, 'renew-cert.sh'));
  writeFileSync(join(dir, 'compose.yaml'), 'services: {}\n');
  writeFileSync(join(dir, 'fake-docker'), FAKE_DOCKER);
  chmodSync(join(dir, 'fake-docker'), 0o755);
  writeFileSync(join(dir, 'token'), 'secret-test-token\n');
  if (cert) copyFileSync(join(keys, `${cert}.crt`), join(dir, 'store', 'letsencrypt-staging.crt'));
  if (key) copyFileSync(join(keys, `${key}.key`), join(dir, 'store', 'letsencrypt-staging.key'));
  for (const [name, code] of Object.entries(rc))
    writeFileSync(join(dir, `${name}.rc`), `${code}\n`);

  // `$here` is the job folder as the shell sees it.
  const values = {
    OT_ACME_CA: 'letsencrypt-staging',
    OT_ACME_TOKEN_SECRET_PATH: '"$here/token"',
    OT_ACME_ACCOUNT_DIR: '"$here/account"',
    OT_ACME_CERT_DIR: '"$here/certs"',
    OT_ACME_PROXY_CONTAINER: 'front',
    OT_ACME_PROXY_TEST_CMD: 'cfgtest',
    OT_ACME_PROXY_RELOAD_CMD: 'reload',
    OT_ACME_DOCKER: '"$here/fake-docker"',
    OT_ACME_OPENSSL: '"$(PATH=$TEST_PATH command -v openssl)"',
    // The folder lock, also on a host that has flock.
    OT_ACME_FLOCK: '"$here/no-flock"',
    ...settings,
  };
  writeFileSync(
    join(dir, 'acme.env'),
    'here=${0%/*}\n' +
      Object.entries(values)
        .filter(([, value]) => value !== undefined)
        .map(([name, value]) => `${name}=${value}\n`)
        .join(''),
  );
  chmodSync(dir, 0o700);
  for (const file of ['renew-cert.sh', 'compose.yaml', 'acme.env'])
    chmodSync(join(dir, file), 0o600);

  const read = (...path) =>
    existsSync(join(dir, ...path)) ? readFileSync(join(dir, ...path), 'utf8') : '';
  return {
    dir,
    read,
    calls: () => read('calls').split('\n').filter(Boolean),
    run(args = [], env = {}, shell = 'sh "$(pwd)/renew-cert.sh" "$@"') {
      const result = spawnSync(
        'sh',
        ['-c', `TEST_PATH=$PATH; export TEST_PATH; ${shell}`, 'sh', ...args],
        {
          cwd: dir,
          env: { ...process.env, ...env },
          encoding: 'utf8',
        },
      );
      return { code: result.status, out: result.stdout + result.stderr };
    },
  };
}

const RELOADED = ['exec front cfgtest', 'exec front reload'];

test('runs the client, publishes both files, tests the proxy config, then reloads', (t) => {
  const j = job(t);
  const { code, out } = j.run();
  assert.equal(code, 0, out + j.read('renew-cert.log'));
  assert.deepEqual(j.calls(), ['client', 'publish', 'publish', 'publish', ...RELOADED]);
  assert.deepEqual(readdirSync(join(j.dir, 'certs')).sort(), ['fullchain.pem', 'privkey.pem']);
  assert.equal(j.read('certs', 'fullchain.pem'), readFileSync(join(keys, 'a.crt'), 'utf8'));
  assert.equal(j.read('certs', 'privkey.pem'), readFileSync(join(keys, 'a.key'), 'utf8'));
  assert.ok(!existsSync(join(j.dir, 'lock')), 'the lock is removed');
});

test('the log has no key and no token', (t) => {
  const j = job(t);
  j.run();
  const log = j.read('renew-cert.log');
  assert.match(log, /proxy reloaded/);
  assert.doesNotMatch(log, /PRIVATE KEY|secret-test-token/);
});

test('a second run replaces the files and succeeds', (t) => {
  const j = job(t);
  assert.equal(j.run().code, 0);
  copyFileSync(join(keys, 'b.crt'), join(j.dir, 'store', 'letsencrypt-staging.crt'));
  copyFileSync(join(keys, 'b.key'), join(j.dir, 'store', 'letsencrypt-staging.key'));
  assert.equal(j.run().code, 0);
  assert.equal(j.read('certs', 'privkey.pem'), readFileSync(join(keys, 'b.key'), 'utf8'));
});

test('a key that does not match the certificate changes nothing and does not reload', (t) => {
  const j = job(t, { key: 'b' });
  writeFileSync(join(j.dir, 'certs', 'privkey.pem'), 'old\n');
  const { code, out } = j.run();
  assert.equal(code, 1);
  assert.match(out, /do not match/);
  assert.equal(j.read('certs', 'privkey.pem'), 'old\n');
  assert.ok(!j.calls().some((c) => c.startsWith('exec')));
});

test('a failed proxy config test stops the reload', (t) => {
  const j = job(t, { rc: { cfgtest: 1 } });
  const { code, out } = j.run();
  assert.equal(code, 1);
  assert.match(out, /config test failed/);
  assert.deepEqual(
    j.calls().filter((c) => c.startsWith('exec')),
    ['exec front cfgtest'],
  );
});

test('a failed reload fails the run, with no restart of the proxy', (t) => {
  const j = job(t, { rc: { reload: 1 } });
  const { code, out } = j.run();
  assert.equal(code, 1);
  assert.match(out, /reload failed/);
  assert.deepEqual(j.calls().slice(-2), RELOADED);
});

test('a failed client run still loads the stored certificate, then reports failure', (t) => {
  const j = job(t, { rc: { client: 7 } });
  const { code, out } = j.run();
  assert.equal(code, 1);
  assert.match(out, /ACME client failed \(status 7\)/);
  assert.deepEqual(j.calls().slice(-2), RELOADED);
});

test('an expired certificate changes nothing and does not reload', (t) => {
  const j = job(t, { cert: 'expired' });
  writeFileSync(join(j.dir, 'certs', 'fullchain.pem'), 'old\n');
  const { code, out } = j.run();
  assert.equal(code, 1);
  assert.match(out, /has expired/);
  assert.equal(j.read('certs', 'fullchain.pem'), 'old\n');
  assert.ok(!j.calls().some((c) => c.startsWith('exec')));
});

test('--check fails for an expired certificate', (t) => {
  const j = job(t);
  copyFileSync(join(keys, 'expired.crt'), join(j.dir, 'certs', 'fullchain.pem'));
  copyFileSync(join(keys, 'a.key'), join(j.dir, 'certs', 'privkey.pem'));
  const { code, out } = j.run(['--check']);
  assert.equal(code, 1);
  assert.match(out, /has expired/);
});

test('with no stored certificate nothing is published or reloaded', (t) => {
  const j = job(t, { rc: { client: 1 }, cert: null, key: null });
  const { code, out } = j.run();
  assert.equal(code, 1);
  assert.match(out, /no certificate in the client storage/);
  assert.deepEqual(readdirSync(join(j.dir, 'certs')), []);
  assert.ok(!j.calls().some((c) => c.startsWith('exec')));
});

test('a missing certificate folder stops the job before the client runs', (t) => {
  const j = job(t);
  rmSync(join(j.dir, 'certs'), { recursive: true });
  const { code, out } = j.run();
  assert.equal(code, 1);
  assert.match(out, /certificate folder is missing/);
  assert.deepEqual(j.calls(), []);
});

test('a live lock stops a second run, and the lock stays', (t) => {
  const j = job(t);
  // The outer shell is alive while the job runs, so its PID holds the lock.
  const { code, out } = j.run(
    [],
    {},
    'mkdir lock; echo $$ >lock/pid; sh "$(pwd)/renew-cert.sh"; status=$?; exit $status',
  );
  assert.equal(code, 1);
  assert.match(out, /another run/);
  assert.deepEqual(j.calls(), []);
  assert.ok(existsSync(join(j.dir, 'lock', 'pid')));
});

test('a lock of a dead process is removed', (t) => {
  const j = job(t);
  mkdirSync(join(j.dir, 'lock'));
  writeFileSync(join(j.dir, 'lock', 'pid'), '999999999\n');
  const { code, out } = j.run();
  assert.equal(code, 0, out);
  assert.match(j.read('renew-cert.log'), /ended early/);
});

test('a new lock with no PID stops the run', (t) => {
  const j = job(t);
  mkdirSync(join(j.dir, 'lock'));
  const { code, out } = j.run();
  assert.equal(code, 1);
  assert.match(out, /has no PID/);
  assert.deepEqual(j.calls(), []);
});

const hoursAgo = (hours) => new Date(Date.now() - hours * 3600 * 1000);

test('an old lock with no PID is removed', (t) => {
  const j = job(t);
  mkdirSync(join(j.dir, 'lock'));
  utimesSync(join(j.dir, 'lock'), hoursAgo(7), hoursAgo(7));
  const { code, out } = j.run();
  assert.equal(code, 0, out);
  assert.match(j.read('renew-cert.log'), /ended early/);
});

test('an old lock is removed also when its PID is in use again', (t) => {
  const j = job(t);
  // The outer shell is alive, as an unrelated process with a reused PID would be.
  const { code, out } = j.run(
    [],
    {},
    'mkdir lock; echo $$ >lock/pid; touch -t 202001010000 lock; ' +
      'sh "$(pwd)/renew-cert.sh"; status=$?; exit $status',
  );
  assert.equal(code, 0, out);
});

test('with flock, a held lock stops the run', (t) => {
  const j = job(t, { settings: { OT_ACME_FLOCK: '"$here/fake-flock"' } });
  writeFileSync(join(j.dir, 'fake-flock'), '#!/bin/sh\nexit 1\n');
  chmodSync(join(j.dir, 'fake-flock'), 0o755);
  const { code, out } = j.run();
  assert.equal(code, 1);
  assert.match(out, /another run holds the lock/);
  assert.deepEqual(j.calls(), []);
});

test('a flock program that is not found is named in the log, and the job still runs', (t) => {
  const j = job(t);
  const { code, out } = j.run();
  assert.equal(code, 0, out);
  assert.match(j.read('renew-cert.log'), /no program \S*no-flock, so the lock is a folder/);
});

test(
  'with the real flock, only a running holder stops the job',
  { skip: !has('flock') && 'needs flock' },
  (t) => {
    const j = job(t, { settings: { OT_ACME_FLOCK: undefined } });
    const held = j.run(
      [],
      {},
      'exec 8>>lock.flock; flock -n 8; sh "$(pwd)/renew-cert.sh"; status=$?; exit $status',
    );
    assert.equal(held.code, 1, held.out);
    assert.match(held.out, /another run holds the lock/);
    assert.deepEqual(j.calls(), []);
    // The holder has ended. The lock file stays, and does not block the next runs.
    assert.equal(j.run().code, 0);
    assert.equal(j.run().code, 0);
  },
);

test('--check passes only when both published files match, and uses no Docker', (t) => {
  const j = job(t);
  const missing = j.run(['--check']);
  assert.equal(missing.code, 1);
  assert.match(missing.out, /mounted/);
  assert.equal(j.run().code, 0);
  const before = j.calls().length;
  assert.equal(j.run(['--check']).code, 0);
  assert.equal(j.calls().length, before);
  copyFileSync(join(keys, 'b.key'), join(j.dir, 'certs', 'privkey.pem'));
  assert.equal(j.run(['--check']).code, 1);
});

for (const file of ['fullchain.pem', 'privkey.pem']) {
  test(`--check refuses ${file} as a link`, posixOnly, (t) => {
    const j = job(t);
    assert.equal(j.run().code, 0);
    copyFileSync(join(j.dir, 'certs', file), join(j.dir, 'real'));
    rmSync(join(j.dir, 'certs', file));
    symlinkSync(join(j.dir, 'real'), join(j.dir, 'certs', file));
    const { code, out } = j.run(['--check']);
    assert.equal(code, 1);
    assert.match(out, /is a link or not a regular file/);
  });

  test(`--check refuses ${file} as a folder`, (t) => {
    const j = job(t);
    assert.equal(j.run().code, 0);
    rmSync(join(j.dir, 'certs', file));
    mkdirSync(join(j.dir, 'certs', file));
    const { code, out } = j.run(['--check']);
    assert.equal(code, 1);
    assert.match(out, /is a link or not a regular file/);
  });
}

test('settings come from acme.env, not from the environment', (t) => {
  // A setting that acme.env lacks stays unset, also when the caller has it.
  const j = job(t, { settings: { OT_ACME_PROXY_TEST_CMD: undefined } });
  const { code, out } = j.run([], { OT_ACME_PROXY_TEST_CMD: 'cfgtest' });
  assert.equal(code, 1);
  assert.match(out, /TEST_CMD is not set/);
  assert.deepEqual(j.calls(), []);
});

for (const [name, value, message] of [
  ['OT_ACME_CA', 'https://ca.example.invalid/dir', /OT_ACME_CA must be/],
  ['OT_ACME_CA', '', /OT_ACME_CA must be/],
  ['OT_ACME_CERT_DIR', 'certs', /must be an absolute path/],
  ['OT_ACME_ACCOUNT_DIR', '', /must be an absolute path/],
  ['OT_ACME_PROXY_CONTAINER', '--privileged', /must be a container name/],
  ['OT_ACME_PROXY_CONTAINER', '"two words"', /must be a container name/],
  ['OT_ACME_PROXY_TEST_CMD', '', /TEST_CMD is not set/],
  ['OT_ACME_PROXY_RELOAD_CMD', '', /RELOAD_CMD is not set/],
]) {
  test(`refuses ${name}=${value}`, (t) => {
    const j = job(t, { settings: { [name]: value } });
    const { code, out } = j.run();
    assert.equal(code, 1);
    assert.match(out, message);
    assert.deepEqual(j.calls(), []);
  });
}

test('refuses a relative script path and an unknown argument', (t) => {
  const j = job(t);
  assert.match(j.run([], {}, 'sh renew-cert.sh').out, /absolute path/);
  assert.match(j.run(['--force']).out, /usage/);
  assert.deepEqual(j.calls(), []);
});

for (const file of ['.', 'renew-cert.sh', 'acme.env', 'compose.yaml']) {
  for (const [who, mode] of [
    ['the group', 0o720],
    ['other users', 0o702],
  ]) {
    test(`refuses to run when ${who} can write ${file}`, posixOnly, (t) => {
      const j = job(t);
      chmodSync(join(j.dir, file), mode);
      const { code, out } = j.run();
      assert.equal(code, 1);
      assert.match(out, /others can write it/);
      assert.deepEqual(j.calls(), []);
    });
  }
}

test(
  'refuses a settings file with an ACL',
  { skip: (process.platform === 'win32' || !has('setfacl')) && 'needs setfacl' },
  (t) => {
    const j = job(t);
    // A read entry: the group and other write bits stay clear, so only the `+` shows it.
    execFileSync('setfacl', ['-m', 'u:65534:r', join(j.dir, 'acme.env')]);
    const { code, out } = j.run();
    assert.equal(code, 1);
    assert.match(out, /ACL/);
    assert.deepEqual(j.calls(), []);
  },
);

test('refuses a settings file that is a symbolic link', posixOnly, (t) => {
  const j = job(t);
  copyFileSync(join(j.dir, 'acme.env'), join(j.dir, 'real.env'));
  rmSync(join(j.dir, 'acme.env'));
  symlinkSync(join(j.dir, 'real.env'), join(j.dir, 'acme.env'));
  const { code, out } = j.run();
  assert.equal(code, 1);
  assert.match(out, /is a link/);
  assert.deepEqual(j.calls(), []);
});
