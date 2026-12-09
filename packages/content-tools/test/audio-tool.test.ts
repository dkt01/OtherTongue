import assert from 'node:assert/strict';
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { test } from 'node:test';
import { AudioTool } from '../src/audio/tool.ts';
import { parseBatch } from '../src/audio/batch.ts';
import type { Profile } from '../src/audio/tool.ts';
import { tempFolder } from './helpers.ts';

const profile: Profile = {
  recipe: { key_version: 1, kind: 'tts' },
  default_preset: 'voice',
  presets: { voice: { speaker: 'x', description: 'x' } },
};
const master = 'a'.repeat(64);
const rendition = 'b'.repeat(64);
const first = 'c'.repeat(64);
const second = 'd'.repeat(64);
function fixture(status = 'screened') {
  const root = tempFolder();
  const put = (path: string, value: unknown) => {
    const file = join(root, path);
    mkdirSync(join(file, '..'), { recursive: true });
    writeFileSync(file, JSON.stringify(value, null, 2) + '\n');
  };
  put('te/lexemes/one.json', { id: 'one', language: 'te', script: 'అమ్మ', audio: [first] });
  put('te/lexemes/two.json', { id: 'two', language: 'te', script: 'అమ్మ', audio: [] });
  const entry = (id: string, s: string) => ({
    id,
    recipe: { language_id: 'te', text: 'అమ్మ', tts_text: null, seed: 0, voice: { preset: 'voice' } },
    master: { sha256: master },
    renditions: [{ sha256: rendition }],
    status: s,
    superseded_by: null,
    reviews: [],
  });
  put('audio/te/entries/aa/one.json', entry(first, status));
  return {
    root,
    put,
    entry,
    item: (name: string) =>
      JSON.parse(readFileSync(join(root, `te/lexemes/${name}.json`), 'utf8')) as {
        audio: string[];
      },
  };
}

test('request shares an existing key and sync clears a stale holder', () => {
  const f = fixture();
  let tool = new AudioTool(f.root, 'te', profile);
  tool.request(['two']);
  tool.save();
  assert.deepEqual(f.item('two').audio, [first]);
  f.put('te/lexemes/one.json', { id: 'one', language: 'te', script: 'నాన్న', audio: [first] });
  tool = new AudioTool(f.root, 'te', profile);
  tool.sync();
  tool.save();
  assert.deepEqual(f.item('one').audio, []);
});

test('request replace generates a new key and refuses approved sources', () => {
  const f = fixture();
  let tool = new AudioTool(f.root, 'te', profile);
  tool.regenerate(first);
  tool.save();
  assert.match(f.item('one').audio[0]!, /^[a-f0-9]{64}$/);
  assert.notEqual(f.item('one').audio[0], first);
  f.put('audio/te/entries/aa/one.json', f.entry(first, 'approved'));
  tool = new AudioTool(f.root, 'te', profile);
  assert.throws(() => tool.regenerate(first), /Cannot regenerate/);
});

test('replace moves holders and supersedes the approved old entry', () => {
  const f = fixture('approved');
  f.put('audio/te/entries/bb/two.json', f.entry(second, 'approved'));
  const tool = new AudioTool(f.root, 'te', profile);
  tool.replace(first, second);
  tool.save();
  assert.deepEqual(f.item('one').audio, [second]);
  const old = JSON.parse(readFileSync(join(f.root, 'audio/te/entries/aa/one.json'), 'utf8')) as {
    status: string;
    superseded_by: string;
  };
  assert.equal(old.status, 'superseded');
  assert.equal(old.superseded_by, second);
});

test('record writes a withdraw from an answered batch and clears holders', () => {
  const f = fixture('approved');
  mkdirSync(join(f.root, 'review'), { recursive: true });
  const batch = `**Batch:** A1\n**Reviewer:** ns-1\n**Bars:** correct=4 natural=3\n**Pair floor:** 3\n**Noise:** 2/3\n\n| Row | Master SHA-256 | Rendition SHA-256 | Repeat of | Choices | Your score: correct sounds | Your score: natural | Your answer: wrong sound | Your verdict |\n|---|---|---|---|---|---|---|---|---|\n| A1-001 | ${master} | ${rendition} | | approve / withdraw | - | - | - | withdraw |\n`;
  writeFileSync(join(f.root, 'review', 'batch.md'), batch);
  const tool = new AudioTool(f.root, 'te', profile);
  tool.record('batch', '2026-12-08');
  tool.save();
  assert.deepEqual(f.item('one').audio, []);
  const entry = JSON.parse(readFileSync(join(f.root, 'audio/te/entries/aa/one.json'), 'utf8')) as {
    status: string;
    reviews: { item: string }[];
  };
  assert.equal(entry.status, 'withdrawn');
  assert.equal(entry.reviews[0]?.item, 'A1-001');
});

test('a noisy repeat pair preserves a negative answer and suppresses approval', () => {
  const batch = `**Batch:** A1\n**Reviewer:** ns-1\n**Bars:** correct=4 natural=3\n**Pair floor:** 1\n**Noise:** 1/1\n\n| Row | Master SHA-256 | Rendition SHA-256 | Repeat of | Choices | Your score: correct sounds | Your score: natural | Your answer: wrong sound | Your verdict |\n|---|---|---|---|---|---|---|---|---|\n| A1-001 | ${master} | ${rendition} | A1-002 | approve / reject | 5 | 5 | no | approve |\n| A1-002 | ${master} | ${rendition} | A1-001 | approve / reject | 2 | 5 | no | approve |\n`;
  const result = parseBatch(batch, () => 'group');
  assert.equal(result.records.length, 1);
  assert.equal(result.records[0]?.id, 'A1-002');
  assert.equal(result.records[0]?.verdict, 'reject');
  assert.equal(result.records[0]?.turned, true);
});
