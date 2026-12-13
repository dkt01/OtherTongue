// Tests for mirror.mjs against a fake GitHub (fake-github.mjs). Run: npm run test:infra
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import {
  copyFileSync,
  mkdirSync,
  mkdtempSync,
  readdirSync,
  readFileSync,
  rmSync,
  writeFileSync,
} from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { canonical, fakeGitHub, release, sha256 } from './fake-github.mjs';
import { mirror } from './mirror.mjs';

const SCRIPT = fileURLToPath(new URL('mirror.mjs', import.meta.url));
const ONE = Buffer.from('first clip');
const TWO = Buffer.from('second clip');
const nameOf = (bytes, extension = 'webm') => `${sha256(bytes)}.${extension}`;
const takedownList = (...clips) => ({
  'content/audio/te/takedowns.json': canonical({
    language_id: 'te',
    takedowns: clips.map(sha256).sort(),
  }),
});

function folder(t) {
  const dir = mkdtempSync(join(tmpdir(), 'ot-mirror-'));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  return dir;
}

/** Run one mirror over `stores` and extra `files`. `assets` changes what the releases serve. */
async function run(t, dir, { stores = [], files = {}, assets = {}, truncated } = {}) {
  const fake = await fakeGitHub({
    files: { ...Object.fromEntries(stores.map((s) => [s.path, s.text])), ...files },
    assets: Object.assign({}, ...stores.map((s) => s.assets), assets),
    truncated,
  });
  t.after(fake.close);
  const lines = [];
  const ok = await mirror(dir, fake.source, (line) => lines.push(line));
  return { ok, log: lines.join('\n'), calls: fake.calls };
}

const cli = (...args) => spawnSync(process.execPath, [SCRIPT, ...args], { encoding: 'utf8' });

test('copies each asset of each live stores file, with 2 REST API calls', async (t) => {
  const dir = folder(t);
  const stores = [
    release('audio-te-20260101-1', [ONE]),
    release('audio-te-20260102-1', [TWO], { extension: 'flac' }),
    release('audio-te-20260103-1', [Buffer.from('old')], { replaced_by: 'audio-te-20260101-1' }),
  ];
  const { ok, calls } = await run(t, dir, { stores });
  assert.equal(ok, true);
  assert.deepEqual(readdirSync(dir).sort(), [nameOf(ONE), nameOf(TWO, 'flac')].sort());
  assert.deepEqual(readFileSync(join(dir, nameOf(ONE))), ONE);
  assert.equal(calls.filter((url) => url.startsWith('/api/')).length, 2);

  const again = await run(t, dir, { stores });
  assert.equal(again.ok, true);
  assert.equal(again.calls.filter((url) => url.startsWith('/releases/')).length, 0);
});

test('a repository with no stores file is not an error', async (t) => {
  assert.equal((await run(t, folder(t))).ok, true);
});

test('a download with a wrong hash is not kept, and the other files arrive', async (t) => {
  const dir = folder(t);
  const store = release('audio-te-20260101-1', [ONE, TWO]);
  const { ok, log } = await run(t, dir, {
    stores: [store],
    assets: { [`audio-te-20260101-1/${nameOf(ONE)}`]: Buffer.from('FIRST CLIP') },
  });
  assert.equal(ok, false);
  assert.match(log, /does not match its size and SHA-256/);
  assert.deepEqual(readdirSync(dir), [nameOf(TWO)]);
});

test('a corrupt file is replaced only by a verified download', async (t) => {
  const dir = folder(t);
  const store = release('audio-te-20260101-1', [ONE]);
  const path = join(dir, nameOf(ONE));
  writeFileSync(path, 'corrupt!!!'); // the same size as ONE
  const bad = await run(t, dir, {
    stores: [store],
    assets: { [`audio-te-20260101-1/${nameOf(ONE)}`]: Buffer.from('also wrong') },
  });
  assert.equal(bad.ok, false);
  assert.equal(readFileSync(path, 'utf8'), 'corrupt!!!');
  assert.deepEqual(readdirSync(dir), [nameOf(ONE)], 'no temporary file remains');

  assert.equal((await run(t, dir, { stores: [store] })).ok, true);
  assert.deepEqual(readFileSync(path), ONE);
});

test('stops a download that is longer than the stated size', async (t) => {
  const dir = folder(t);
  const store = release('audio-te-20260101-1', [ONE]);
  const { ok, log } = await run(t, dir, {
    stores: [store],
    assets: { [`audio-te-20260101-1/${nameOf(ONE)}`]: Buffer.alloc(1024 * 1024) },
  });
  assert.equal(ok, false);
  assert.match(log, /more than 10 bytes/);
  assert.deepEqual(readdirSync(dir), []);
});

test('refuses a bad name, a path, a wrong hash field and a bad size before any use', async (t) => {
  const root = folder(t);
  const dir = join(root, 'mirror');
  mkdirSync(dir);
  const hash = sha256(ONE);
  const good = { name: nameOf(ONE), sha256: hash, bytes: ONE.length };
  const bad = [
    { ...good, name: `../${good.name}` },
    { ...good, name: `${hash}.webm/../../x` },
    { ...good, name: `${hash}.exe` },
    { ...good, name: [good.name] },
    { ...good, name: nameOf(TWO) },
    { ...good, bytes: 0 },
    { ...good, bytes: 20 * 1024 * 1024 + 1 },
    { ...good, bytes: '10' },
    null,
  ];
  const store = release('audio-te-20260101-1', [TWO]);
  const text = JSON.parse(store.text);
  text.assets.push(...bad);
  const { ok, log, calls } = await run(t, dir, {
    stores: [{ ...store, text: canonical(text) }],
  });
  assert.equal(ok, false);
  assert.equal(log.match(/bad asset/g).length, bad.length);
  assert.equal(calls.filter((url) => url.startsWith('/releases/')).length, 1);
  assert.deepEqual(readdirSync(dir), [nameOf(TWO)]);
  assert.deepEqual(readdirSync(root), ['mirror']);
});

test('a malformed stores file copies nothing from it and fails', async (t) => {
  const store = release('audio-te-20260101-1', [ONE]);
  const data = JSON.parse(store.text);
  const other = release('audio-te-20260102-1', [TWO]);
  const cases = {
    'not JSON': { ...store, text: '{' },
    'not canonical': { ...store, text: JSON.stringify(data) },
    null: { ...store, text: canonical(null) },
    'other tag': { ...store, text: canonical({ ...data, tag: 'audio-te-20260101-2' }) },
    'other language': { ...store, text: canonical({ ...data, language_id: 'hi' }) },
    'no replaced_by': { ...store, text: canonical({ ...data, replaced_by: undefined }) },
    'bad replaced_by': { ...store, text: canonical({ ...data, replaced_by: '../x' }) },
    'no assets': { ...store, text: canonical({ ...data, assets: undefined }) },
    'bad file name': { ...store, path: 'content/audio/te/stores/notes.json' },
  };
  for (const [label, broken] of Object.entries(cases)) {
    const dir = folder(t);
    const { ok, log } = await run(t, dir, { stores: [broken, other] });
    assert.equal(ok, false, label);
    assert.match(log, /error: content\/audio\/te\/stores\//, label);
    assert.deepEqual(readdirSync(dir), [nameOf(TWO)], label);
  }
});

test('never copies a taken-down value, also from a live stores file', async (t) => {
  const dir = folder(t);
  const { ok, calls } = await run(t, dir, {
    stores: [release('audio-te-20260101-1', [ONE, TWO])],
    files: takedownList(ONE),
  });
  assert.equal(ok, true);
  assert.deepEqual(readdirSync(dir), [nameOf(TWO)]);
  assert.ok(!calls.some((url) => url.endsWith(nameOf(ONE))));
});

test('reports a taken-down file that is in the mirror, and does not delete it', async (t) => {
  const dir = folder(t);
  writeFileSync(join(dir, nameOf(ONE, 'flac')), ONE);
  const { ok, log } = await run(t, dir, { files: takedownList(ONE) });
  assert.equal(ok, false);
  assert.match(log, new RegExp(`${nameOf(ONE, 'flac')} is taken down. Delete it by hand.`));
  assert.deepEqual(readdirSync(dir), [nameOf(ONE, 'flac')]);
});

test('a malformed takedown list stops the run before any copy', async (t) => {
  const hashes = [sha256(ONE), sha256(TWO)].sort().reverse();
  for (const text of [
    '{',
    canonical({ language_id: 'te' }),
    canonical({ language_id: 'hi', takedowns: [] }),
    canonical({ language_id: 'te', takedowns: hashes }),
    canonical({ language_id: 'te', takedowns: ['abc'] }),
    canonical({ language_id: 'te', takedowns: [], reason: 'x' }),
  ]) {
    const dir = folder(t);
    await assert.rejects(
      run(t, dir, {
        stores: [release('audio-te-20260101-1', [ONE])],
        files: { 'content/audio/te/takedowns.json': text },
      }),
      /content\/audio\/te\/takedowns\.json/,
      text,
    );
    assert.deepEqual(readdirSync(dir), []);
  }
});

test('an incomplete file list or an API error stops the run', async (t) => {
  await assert.rejects(run(t, folder(t), { truncated: true }), /not complete/);
  const fake = await fakeGitHub();
  t.after(fake.close);
  const source = { ...fake.source, api: `${fake.source.api}/missing` };
  await assert.rejects(mirror(folder(t), source), /HTTP 404/);
});

test('never deletes a mirrored file, only its own temporary files', async (t) => {
  const dir = folder(t);
  writeFileSync(join(dir, nameOf(ONE)), ONE);
  writeFileSync(join(dir, 'notes.txt'), 'mine');
  writeFileSync(join(dir, '.partial-left-by-a-crash'), 'x');
  const { ok } = await run(t, dir, {
    stores: [release('audio-te-20260101-1', [ONE], { replaced_by: 'audio-te-20260102-1' })],
  });
  assert.equal(ok, true);
  assert.deepEqual(readdirSync(dir).sort(), [nameOf(ONE), 'notes.txt'].sort());
});

test('--check: one file restored from a copy passes, a damaged one fails', async (t) => {
  const dir = folder(t);
  await run(t, dir, { stores: [release('audio-te-20260101-1', [ONE, TWO])] });
  const restored = folder(t);
  assert.equal(cli('--check', restored).status, 1, 'an empty folder proves nothing');
  copyFileSync(join(dir, nameOf(ONE)), join(restored, nameOf(ONE)));
  assert.equal(cli('--check', restored).status, 0);
  writeFileSync(join(restored, nameOf(ONE)), 'damaged');
  const damaged = cli('--check', restored);
  assert.equal(damaged.status, 1);
  assert.match(damaged.stdout, /checked 1 files, 1 bad/);
});

test('--check fails on a file with another name, and a wrong call changes nothing', (t) => {
  const dir = folder(t);
  writeFileSync(join(dir, 'notes.txt'), 'x');
  assert.equal(cli('--check', dir).status, 1);
  assert.equal(cli('--check', join(dir, 'missing')).status, 1);
  for (const args of [[], ['--check'], ['--help'], [dir, dir]]) {
    assert.equal(cli(...args).status, 2, args.join(' '));
  }
  assert.deepEqual(readdirSync(dir), ['notes.txt']);
});
