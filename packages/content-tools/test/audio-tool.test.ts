import assert from 'node:assert/strict';
import { cpSync, mkdirSync, readFileSync, symlinkSync, writeFileSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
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
  put('reviewers.json', { reviewers: [{ id: 'ns-1', kind: 'native-speaker', languages: ['te'] }] });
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

test('request rejects an approved key with different joiners', () => {
  const f = fixture('approved');
  f.put('te/lexemes/one.json', { id: 'one', language: 'te', script: 'అమ్మ', audio: [] });
  const entry = f.entry(first, 'approved');
  entry.recipe.text = 'అ\u200cమ్మ';
  f.put('audio/te/entries/aa/one.json', entry);
  assert.throws(
    () => new AudioTool(f.root, 'te', profile).request(['one']),
    /recipe does not match/,
  );
});

test('request refuses a text group split across two keys', () => {
  const f = fixture();
  f.put('audio/te/entries/bb/two.json', f.entry(second, 'approved'));
  assert.throws(
    () => new AudioTool(f.root, 'te', profile).request(['two']),
    new RegExp(`Run first: --replace ${first} --with ${second}`),
  );
});

test('record refuses several masters of one text group in approve / reject rows', () => {
  const f = fixture();
  const other = f.entry(second, 'screened');
  other.master.sha256 = 'e'.repeat(64);
  f.put('audio/te/entries/bb/two.json', other);
  mkdirSync(join(f.root, 'review'), { recursive: true });
  writeFileSync(
    join(f.root, 'review/batch.md'),
    batchHeader +
      row('A1-001', master, 'A1-002', 'approve / reject') +
      row('A1-002', master, 'A1-001', 'approve / reject') +
      row('A1-003', 'e'.repeat(64), 'A1-004', 'approve / reject') +
      row('A1-004', 'e'.repeat(64), 'A1-003', 'approve / reject'),
  );
  assert.throws(
    () => new AudioTool(f.root, 'te', profile).record('batch', '2026-12-08'),
    /need pick \/ reject/,
  );
});

test('regeneration refuses divergent holders and replacement refuses mismatched text', () => {
  const f = fixture();
  f.put('te/lexemes/two.json', {
    id: 'two',
    language: 'te',
    script: 'అమ్మ',
    tts_text: 'అమ్మా',
    audio: [first],
  });
  assert.throws(
    () => new AudioTool(f.root, 'te', profile).regenerate(first),
    /Conflicting holders/,
  );
  const candidate = f.entry(second, 'approved');
  candidate.recipe.text = 'అ\u200cమ్మ';
  f.put('audio/te/entries/bb/two.json', candidate);
  assert.throws(
    () => new AudioTool(f.root, 'te', profile).replace(first, second),
    /does not match holder/,
  );
});

const batchHeader = `**Batch:** A1\n**Reviewer:** ns-1\n**Bars:** correct=4 natural=3\n**Pair floor:** 1\n**Noise:** 1/1\n\n| Row | Master SHA-256 | Rendition SHA-256 | Repeat of | Choices | Your score: correct sounds | Your score: natural | Your answer: wrong sound | Your verdict |\n|---|---|---|---|---|---|---|---|---|\n`;
const row = (id: string, hash: string, repeat: string, choices: string, verdict = 'approve') =>
  `| ${id} | ${hash} | ${rendition} | ${repeat} | ${choices} | 5 | 5 | no | ${verdict} |\n`;

test('record accepts screen-failed approval and validates the reviewer and choices', () => {
  const f = fixture('screen-failed');
  mkdirSync(join(f.root, 'review'), { recursive: true });
  const batch =
    batchHeader +
    row('A1-001', master, 'A1-002', 'approve / reject') +
    row('A1-002', master, 'A1-001', 'approve / reject');
  writeFileSync(join(f.root, 'review', 'batch.md'), batch);
  const tool = new AudioTool(f.root, 'te', profile);
  tool.record('batch', '2026-12-08');
  tool.save();
  const entry = JSON.parse(readFileSync(join(f.root, 'audio/te/entries/aa/one.json'), 'utf8')) as {
    status: string;
  };
  assert.equal(entry.status, 'approved');
  f.put('reviewers.json', { reviewers: [{ id: 'ns-1', kind: 'maintainer', languages: ['te'] }] });
  assert.throws(
    () => new AudioTool(f.root, 'te', profile).record('batch', '2026-12-08'),
    /Invalid native speaker/,
  );
});

test('record rejects invalid choices and renditions even on skipped rows', () => {
  const f = fixture('screened');
  mkdirSync(join(f.root, 'review'), { recursive: true });
  const path = join(f.root, 'review/batch.md');
  writeFileSync(path, batchHeader + row('A1-001', master, '', 'approve / withdraw'));
  assert.throws(
    () => new AudioTool(f.root, 'te', profile).record('batch', '2026-12-08'),
    /Invalid choices/,
  );
  const invalidRendition = 'f'.repeat(64);
  const pair =
    row('A1-001', master, 'A1-002', 'approve / reject') +
    row('A1-002', master, 'A1-001', 'approve / reject');
  writeFileSync(
    path,
    batchHeader +
      pair
        .replaceAll(rendition, invalidRendition)
        .replaceAll('5 | 5 | no | approve', '- | - | - | -'),
  );
  assert.throws(
    () => new AudioTool(f.root, 'te', profile).record('batch', '2026-12-08'),
    /Unknown rendition/,
  );
});

test('approval reports a holderless approved entry in the same text group', () => {
  const f = fixture('screened');
  const old = f.entry(second, 'approved');
  old.master.sha256 = 'e'.repeat(64);
  f.put('audio/te/entries/bb/two.json', old);
  mkdirSync(join(f.root, 'review'), { recursive: true });
  writeFileSync(
    join(f.root, 'review/batch.md'),
    batchHeader +
      row('A1-001', master, 'A1-002', 'approve / reject') +
      row('A1-002', master, 'A1-001', 'approve / reject'),
  );
  const output = new AudioTool(f.root, 'te', profile).record('batch', '2026-12-08');
  assert.ok(output.includes(`--replace ${second} --with ${first}`));
});

test('batch rejects repeated set rows and repeated pairs of one master', () => {
  const set =
    batchHeader +
    row('A1-001', master, 'A1-002', 'pick / reject', 'pick') +
    row('A1-002', master, 'A1-001', 'pick / reject', 'pick');
  assert.throws(() => parseBatch(set, () => 'group'), /Invalid repeat/);
  const pair =
    row('A1-001', master, 'A1-002', 'approve / reject') +
    row('A1-002', master, 'A1-001', 'approve / reject');
  const other =
    row('A1-003', master, 'A1-004', 'approve / reject') +
    row('A1-004', master, 'A1-003', 'approve / reject');
  assert.throws(() => parseBatch(batchHeader + pair + other, () => 'group'), /Duplicate master/);
});

test('batch accepts a clean pair and suppresses all picks when a set picks twice', () => {
  const pair =
    row('A1-001', master, 'A1-002', 'approve / reject') +
    row('A1-002', master, 'A1-001', 'approve / reject');
  const setA = 'e'.repeat(64);
  const setB = 'f'.repeat(64);
  const set =
    row('A1-003', setA, '', 'pick / reject', 'pick') +
    row('A1-004', setB, '', 'pick / reject', 'pick');
  const result = parseBatch(batchHeader + pair + set, (hash) => (hash === master ? 'pair' : 'set'));
  assert.deepEqual(
    result.records.map((r) => r.id),
    ['A1-001'],
  );
  const skipped = pair.replace('5 | 5 | no | approve', '- | - | - | -');
  assert.deepEqual(parseBatch(batchHeader + skipped, () => 'group').records, []);
});

test('refuses linked input directories and linked review files', (t) => {
  const f = fixture();
  const outside = tempFolder();
  try {
    symlinkSync(outside, join(f.root, 'review'), 'junction');
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code === 'EPERM')
      return t.skip('Symlink permission unavailable');
    throw error;
  }
  const tool = new AudioTool(f.root, 'te', profile);
  assert.throws(() => tool.record('batch', '2026-12-08'), /symbolic link/);
});

test('CLI routes all modes with a profile from origin main', () => {
  const f = fixture();
  const repo = tempFolder();
  const audioDir = join(repo, 'packages/content-tools/src/audio');
  mkdirSync(audioDir, { recursive: true });
  cpSync(new URL('../src/audio', import.meta.url), audioDir, { recursive: true });
  cpSync(new URL('../src/hash.ts', import.meta.url), join(audioDir, '../hash.ts'));
  cpSync(f.root, join(repo, 'content'), { recursive: true });
  const runGit = (...args: string[]) => execFileSync('git', args, { cwd: repo, stdio: 'ignore' });
  runGit('init', '-q');
  mkdirSync(join(repo, 'tools/tts/profiles'), { recursive: true });
  writeFileSync(join(repo, 'tools/tts/profiles/te.json'), JSON.stringify(profile));
  runGit('add', 'tools/tts/profiles/te.json');
  runGit('-c', 'user.name=Test', '-c', 'user.email=test@example.invalid', 'commit', '-qm', 'test');
  runGit('update-ref', 'refs/remotes/origin/main', 'HEAD');
  const cli = (...args: string[]) =>
    execFileSync(process.execPath, [join(audioDir, 'cli.ts'), '--language', 'te', ...args], {
      cwd: repo,
      encoding: 'utf8',
    });
  const held = (name: string) =>
    (
      JSON.parse(readFileSync(join(repo, `content/te/lexemes/${name}.json`), 'utf8')) as {
        audio: string[];
      }
    ).audio;
  cli('--sync');
  assert.deepEqual(held('one'), [first]);
  cli('--request', 'two');
  assert.deepEqual(held('two'), [first]);
  cli('--request', '--replace', first);
  assert.notEqual(held('one')[0], first);
  // Restore a known holder and add an approved replacement for the next mode.
  cpSync(f.root, join(repo, 'content'), { recursive: true });
  const approved = f.entry(second, 'approved');
  mkdirSync(join(repo, 'content/audio/te/entries/bb'), { recursive: true });
  writeFileSync(join(repo, 'content/audio/te/entries/bb/two.json'), JSON.stringify(approved));
  cli('--replace', first, '--with', second);
  assert.deepEqual(held('one'), [second]);
  // Use a fresh fixture for a valid one-row withdrawal.
  const withdraw = fixture('approved');
  cpSync(withdraw.root, join(repo, 'content'), { recursive: true });
  const candidatePath = join(repo, 'content/audio/te/entries/bb/two.json');
  // Give the candidate a different master rather than removing another fixture's data.
  const candidate = { ...approved, master: { sha256: 'e'.repeat(64) } };
  writeFileSync(candidatePath, JSON.stringify(candidate));
  mkdirSync(join(repo, 'content/review'), { recursive: true });
  writeFileSync(
    join(repo, 'content/review/batch.md'),
    batchHeader +
      `| A1-001 | ${master} | ${rendition} | | approve / withdraw | - | - | - | withdraw |\n`,
  );
  cli('--record', 'batch', '--date', '2026-12-08');
  const result = JSON.parse(
    readFileSync(join(repo, 'content/audio/te/entries/aa/one.json'), 'utf8'),
  ) as { status: string };
  assert.equal(result.status, 'withdrawn');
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
