// Without oasdiff, the API contract check fails with one message. These tests give the commands an
// empty PATH and an empty home folder, so they need no oasdiff.
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { after, describe, test } from 'node:test';
import { fileURLToPath } from 'node:url';

const MESSAGE =
  /oasdiff is not installed.*node scripts\/oasdiff\.mjs.*"API contract check" in docs\/building\.md/g;

const folder = mkdtempSync(join(tmpdir(), 'api-contract-missing-'));
after(() => rmSync(folder, { recursive: true, force: true }));

// Windows names the variable `Path`. Without NODE_TEST_CONTEXT, a nested `node --test` runs as
// it does from a shell.
const env = Object.fromEntries(
  Object.entries(process.env).filter(
    ([name]) => name.toUpperCase() !== 'PATH' && name !== 'NODE_TEST_CONTEXT',
  ),
);
env.PATH = folder;
// No installed copy (scripts/oasdiff.mjs) is there. Windows uses USERPROFILE.
env.HOME = folder;
env.USERPROFILE = folder;

const run = (...args) => spawnSync(process.execPath, args, { encoding: 'utf8', env });
const path = (name) => fileURLToPath(new URL(name, import.meta.url));

describe('without oasdiff', () => {
  test('the command exits 2 with the message only', () => {
    const file = join(folder, 'openapi.json');
    writeFileSync(file, JSON.stringify({ paths: { '/api/health': {} } }));
    const result = run(path('api-contract.mjs'), file, file);
    assert.equal(result.status, 2);
    assert.equal(result.stderr.match(MESSAGE)?.length, 1);
    assert.equal(result.stderr.trim().split('\n').length, 1);
  });

  test('the fixture tests fail with one message and run no test', () => {
    const result = run('--test', '--test-reporter=tap', path('api-contract.test.mjs'));
    const output = result.stdout + result.stderr;
    assert.equal(result.status, 1);
    assert.equal(output.match(MESSAGE)?.length, 1, output);
    assert.match(output, /^# tests 1$/m);
    assert.doesNotMatch(output, /AssertionError|TypeError|ENOENT/);
  });
});
