// A job folder with a fake docker command and throwaway certificates for renew-cert.sh. This
// is not a test file. Needs sh and openssl on the PATH (Git Bash on Windows).
import { before, after } from 'node:test';
import { execFileSync, spawnSync } from 'node:child_process';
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

const SCRIPT = join(dirname(fileURLToPath(import.meta.url)), 'renew-cert.sh');
// Windows has no real file modes or symbolic links in this shell.
export const posixOnly = { skip: process.platform === 'win32' && 'needs POSIX file modes' };
export const has = (command) => spawnSync('sh', ['-c', `command -v ${command}`]).status === 0;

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

/** The folder of the throwaway keys and certificates. It is set only inside a test, after `useKeys()`. */
export let keys;

function makeKeys() {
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
}

/** Make the keys before the tests of the file, and remove them after. */
export function useKeys() {
  before(makeKeys);
  after(() => rmSync(keys, { recursive: true, force: true }));
}

export function job(t, { settings = {}, rc = {}, cert = 'a', key = 'a' } = {}) {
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

export const RELOADED = ['exec front cfgtest', 'exec front reload'];
