import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { test } from 'node:test';
import { validateContent } from '../src/validate.ts';
import { A, AKKA, course, PATHS } from './course.ts';
import { rec, repoRoot, schemaDir, tempFolder, writeTree } from './helpers.ts';

const run = (...args: string[]) =>
  spawnSync(process.execPath, [join(repoRoot, 'packages/content-tools/src/pack/cli.ts'), ...args], {
    encoding: 'utf8',
  });

test('--register lists the track, unit, lesson and note IDs of both modes', () => {
  const tree = course();
  // A strict pack keeps only the first lesson. The note and the second unit ship in alpha only.
  // The kept lesson has no audio quiz, so the strict build passes.
  for (const id of [A, AKKA]) {
    const word = rec(tree, PATHS.word(id));
    word.verification = {
      state: 'agent-checked',
      reviewer: 'linguist',
      promoted_by: null,
      evidence: [],
      reopened: [],
    };
    word.sources = [{ source: 'te-src-web' }];
  }
  const root = writeTree(tree);
  const args = ['--root', root, '--out', join(tempFolder(), 'packs')];
  const register = run(...args, '--bump', '--register', '--allow-audio-gap');
  assert.equal(register.status, 0, register.stderr);

  const path = join(root, 'shipped-ids.json');
  const shipped = JSON.parse(readFileSync(path, 'utf8')) as { id: string }[];
  const ids = new Set(shipped.map((entry) => entry.id));
  const expected = [
    'te-track-core',
    'te-unit-one',
    'te-unit-two',
    'te-lesson-hello',
    'te-lesson-more',
    'te-note-sister',
  ];
  for (const id of expected) assert.ok(ids.has(id), id);
  assert.deepEqual(validateContent({ root, schemaDir }).errors, []);
  assert.equal(run(...args, '--allow-audio-gap').status, 0);
  assert.equal(run(...args, '--mode', 'alpha').status, 0);

  for (const missing of ['te-track-core', 'te-unit-two', 'te-note-sister']) {
    writeFileSync(path, JSON.stringify(shipped.filter((entry) => entry.id !== missing)));
    const result = run(...args, '--mode', 'alpha');
    assert.equal(result.status, 1, missing);
    assert.match(result.stderr, new RegExp(`does not list: ${missing}`));
  }
});
