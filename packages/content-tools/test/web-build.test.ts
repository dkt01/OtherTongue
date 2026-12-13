/** `apps/web/build.mjs`: the mode goes to the pack build, and only to it. */
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { test } from 'node:test';
import { repoRoot, writeTree, type Json } from './helpers.ts';

/** A copy of the script in a folder where the pack build and vite only print their arguments. */
function run(...args: string[]) {
  const root = writeTree(
    new Map<string, Json | string>([
      ['apps/web/build.mjs', readFileSync(join(repoRoot, 'apps/web/build.mjs'), 'utf8')],
      ['packages/content-tools/src/pack/cli.ts', "console.log('pack', ...process.argv.slice(2));"],
      ['node_modules/vite/package.json', { name: 'vite' }],
      ['node_modules/vite/bin/vite.js', "console.log('vite', ...process.argv.slice(2));"],
    ]),
  );
  return spawnSync(process.execPath, [join(root, 'apps/web/build.mjs'), ...args], {
    encoding: 'utf8',
  });
}

test('the web build passes the mode to the pack build', () => {
  for (const args of [[], ['--mode', 'strict'], ['--mode', 'alpha']]) {
    const result = run(...args);
    assert.equal(result.status, 0, result.stderr);
    assert.deepEqual(result.stdout.trim().split('\n'), [['pack', ...args].join(' '), 'vite build']);
  }
});

test('the web build rejects other arguments with exit code 2', () => {
  for (const args of [
    ['--mode'],
    ['--mode', 'beta'],
    ['--bump'],
    ['--previous-manifest', 'relative.json'],
  ]) {
    const result = run(...args);
    assert.equal(result.status, 2, args.join(' '));
    assert.equal(result.stdout, '');
  }
});
