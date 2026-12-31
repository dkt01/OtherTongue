// The --check option of infra/acme/renew-cert.sh, and the settings and file access that it refuses.
// Run: npm run test:infra
// Needs sh and openssl on the PATH (Git Bash on Windows).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { chmodSync, copyFileSync, mkdirSync, rmSync, symlinkSync } from 'node:fs';
import { join } from 'node:path';
import { posixOnly, has, keys, useKeys, job } from './fake-job.mjs';

useKeys();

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
