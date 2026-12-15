import assert from 'node:assert/strict';
import { mkdirSync, readFileSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { spawnSync } from 'node:child_process';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';
import { findMarker, MARKER } from './check-playground-absent.mjs';

const script = fileURLToPath(new URL('./check-playground-absent.mjs', import.meta.url));

function dist(files) {
  const dir = mkdtempSync(join(tmpdir(), 'ot-playground-'));
  mkdirSync(join(dir, 'assets'));
  for (const [name, text] of Object.entries(files)) writeFileSync(join(dir, name), text);
  return dir;
}

test('a build without the marker passes', () => {
  const dir = dist({ 'index.html': '<html></html>', 'assets/a.js': 'console.log(1)' });
  try {
    assert.deepEqual(findMarker(dir), []);
    assert.equal(spawnSync('node', [script, dir]).status, 0);
    assert.equal(spawnSync('node', [script, dir, '--expect-present']).status, 1);
  } finally {
    rmSync(dir, { recursive: true });
  }
});

test('a build with the marker in a chunk fails', () => {
  const dir = dist({ 'assets/playground-x.js': `var a="${MARKER}"` });
  try {
    assert.equal(findMarker(dir).length, 1);
    const run = spawnSync('node', [script, dir]);
    assert.equal(run.status, 1);
    assert.match(String(run.stderr), /playground is in the production build/);
    assert.equal(spawnSync('node', [script, dir, '--expect-present']).status, 0);
  } finally {
    rmSync(dir, { recursive: true });
  }
});

test('the playground component holds the marker', () => {
  const source = fileURLToPath(
    new URL('../apps/web/src/lib/keyboard/Playground.svelte', import.meta.url),
  );
  assert.ok(readFileSync(source, 'utf8').includes(MARKER));
});

test('a missing build fails', () => {
  assert.equal(spawnSync('node', [script, join(tmpdir(), 'ot-no-such-dist')]).status, 1);
});
