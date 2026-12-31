// Tests for infra/acme/renew-cert.sh with a fake docker command and throwaway certificates.
// What the job refuses is in renew-cert-guards.test.mjs.
// Run: npm run test:infra
// Needs sh and openssl on the PATH (Git Bash on Windows). infra/acme/test.sh tests the job
// with the real client in Docker.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  chmodSync,
  copyFileSync,
  existsSync,
  mkdirSync,
  readdirSync,
  readFileSync,
  rmSync,
  utimesSync,
  writeFileSync,
} from 'node:fs';
import { join } from 'node:path';
import { has, keys, useKeys, RELOADED, job } from './fake-job.mjs';

useKeys();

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
