// Cases where infra/upgrade/upgrade.sh stops before it changes the running stack.
// Run: npm run test:infra
// Needs sh and tar on the PATH (Git Bash on Windows).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { NEW, digest, host, unchanged } from './fake-host.mjs';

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

for (const step of ['pull', 'backup']) {
  test(`changes nothing if the ${step} fails`, (t) => {
    const h = host(t, { rc: { [step]: 1 } });
    const { status, output } = h.run();
    assert.equal(status, 1);
    assert.match(output, step === 'pull' ? /failed step: pull the images/ : /failed step: back up/);
    assert.match(
      h.read('upgrade-report.txt'),
      step === 'pull'
        ? /output of the failed command\n\| manifest unknown/
        : /output of the failed command\n\| dump failed/,
    );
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
