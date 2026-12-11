/** What the key tool writes must pass the audio validator (ADR-0009 section 4, bead OtherTongue-6l7.43). */
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { test } from 'node:test';
import { AudioTool } from '../src/audio/tool.ts';
import type { Profile } from '../src/audio/tool.ts';
import { validateContent } from '../src/validate.ts';
import { APPROVE, batchFile, REJECT, rowId, scenario } from './audio-helpers.ts';
import type { Answer } from './audio-helpers.ts';
import { lines, schemaDir, validTree, writeTree } from './helpers.ts';

const profile: Profile = { recipe: {}, default_preset: 'te-lalitha-v1', presets: {} };
const NAME = '2026-12-27-audio-batch-1';

const validate = (root: string) => lines(validateContent({ root, schemaDir }).errors);

test('--record writes approve records that the validator accepts', () => {
  const root = writeTree(
    (() => {
      const tree = validTree();
      scenario(tree, { answers: APPROVE });
      return tree;
    })(),
  );
  // The answers are in the batch file, but the entries have no record yet.
  assert.match(
    validate(root).join('\n'),
    /the answer gives a approve record, but the entry has none/,
  );
  const tool = new AudioTool(root, 'te', profile);
  tool.record(NAME, '2026-12-27');
  tool.save();
  assert.deepEqual(validate(root), []);
});

test('--record writes reject records that the validator accepts', () => {
  const tree = validTree();
  scenario(tree, { answers: REJECT });
  const root = writeTree(tree);
  const tool = new AudioTool(root, 'te', profile);
  const output = tool.record(NAME, '2026-12-27');
  tool.save();
  assert.ok(output.some((line) => line.startsWith('--request --replace ')));
  assert.deepEqual(validate(root), []);
});

test('--record writes a withdraw record, and --sync clears the holder', () => {
  const tree = validTree();
  const { clips } = scenario(tree, { answers: APPROVE, records: true });
  // A later batch asks about the approved clip of te-kannu only. Its rows need no pair.
  const row = { id: rowId('A2', 1), clip: clips[0]!, choices: 'approve / withdraw' };
  const answer: Answer = ['-', '-', '-', 'withdraw'];
  tree.set('review/2026-12-30-audio-batch-2.md', batchFile('A2', [{ ...row, answer }]));
  const root = writeTree(tree);
  const tool = new AudioTool(root, 'te', profile);
  tool.record('2026-12-30-audio-batch-2', '2026-12-30');
  tool.save();
  assert.deepEqual(validate(root), []);
  const kannu = JSON.parse(readFileSync(join(root, 'te/lexemes/te-kannu.json'), 'utf8')) as {
    audio: string[];
  };
  assert.deepEqual(kannu.audio, []);
});
