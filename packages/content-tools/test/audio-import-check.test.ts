/** The checks and the local steps of an import (ADR-0017 section 3). No test uses the network. */
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { existsSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { describe, test } from 'node:test';
import { checkFlac } from '../src/audio/format/flac.ts';
import { checkImport, readPlan } from '../src/audio/import-check.ts';
import { loadManifest } from '../src/audio/manifest.ts';
import { clipsOf, fetchClips } from '../src/pack/audio.ts';
import { Report } from '../src/report.ts';
import type { ImportMode, Trusted } from '../src/audio/import-check.ts';
import {
  applyImport,
  applyRestore,
  checkFolder,
  commands,
  nextTag,
  prepareRestore,
  readReleasePlan,
} from '../src/audio/import-flow.ts';
import type { ReleasePlan } from '../src/audio/import-flow.ts';
import { flac, webm } from './audio-format-helpers.ts';
import { makeClip } from './audio-helpers.ts';
import { tempFolder } from './helpers.ts';
import type { Json } from './helpers.ts';

const hash = (value: Buffer) => createHash('sha256').update(value).digest('hex');
const json = (value: unknown) => Buffer.from(`${JSON.stringify(value, null, 2)}\n`);
const TAG = 'audio-te-20261216-1';
const COMMIT = 'a'.repeat(64);

const master = flac('tone');
const rendition = webm('tone');
const MASTER = hash(master);
const RENDITION = hash(rendition);
const info = checkFlac(master);

interface Output {
  mode: ImportMode;
  clip: ReturnType<typeof makeClip>;
  files: Map<string, Buffer>;
  trusted: Trusted & { items: Map<string, unknown> };
  plan: Json;
  /** The assets of the draft stores file. */
  assets: { name: string; sha256: string; bytes: number }[];
  root: string;
}

const asset = (bytes: Buffer, ext: string) => ({
  name: `${hash(bytes)}.${ext}`,
  sha256: hash(bytes),
  bytes: bytes.length,
});
const sorted = <T extends { name: string }>(list: T[]) =>
  list.sort((a, b) => (a.name < b.name ? -1 : 1));

/** The entry that the render writes for the fixtures. */
function rendered() {
  const clip = makeClip('test');
  Object.assign(clip.entry.master as Json, {
    sha256: MASTER,
    bytes: master.length,
    duration_ms: Math.round((info.samples * 1000) / info.sampleRate),
    sample_rate: info.sampleRate,
  });
  clip.entry.renditions = [
    { profile: 'webm-opus-32k-v1', sha256: RENDITION, bytes: rendition.length },
  ];
  return clip;
}

/** An output folder of the container. `change` edits it before the files are written. */
function output(change: (o: Output) => void = () => {}, mode: ImportMode = 'render'): Output {
  const clip = rendered();
  const old = structuredClone(clip.entry);
  if (mode === 'screen-only') Object.assign(old, { screening: null, status: 'generated' });
  if (mode === 'add-rendition') old.renditions = [{ profile: 'old-v1', sha256: COMMIT, bytes: 1 }];
  if (mode === 'add-rendition')
    clip.entry.renditions = [...(old.renditions as Json[]), ...(clip.entry.renditions as Json[])];
  const files = new Map<string, Buffer>();
  const assets =
    mode === 'render'
      ? sorted([asset(master, 'flac'), asset(rendition, 'webm')])
      : mode === 'add-rendition'
        ? [asset(rendition, 'webm')]
        : [];
  if (mode === 'render') files.set(`files/${MASTER}.flac`, master);
  if (mode !== 'screen-only') files.set(`files/${RENDITION}.webm`, rendition);
  const o: Output = {
    mode,
    clip,
    files,
    assets,
    root: tempFolder(),
    trusted: {
      encoding: 'webm-opus-32k-v1',
      items: new Map([[clip.id, mode === 'render' ? clip.entry.recipe : old]]),
      masters: new Set<string>(),
      takedowns: new Set<string>(),
    },
    plan: {
      mode,
      language_id: 'te',
      tool_commit: COMMIT,
      pr: 7,
      head_sha: COMMIT,
      items: [{ id: clip.id }],
    },
  };
  change(o);
  files.set('plan.json', json(o.plan));
  files.set(`content/${clip.path}`, json(clip.entry));
  if (o.assets.length)
    files.set(
      `content/audio/te/stores/${TAG}.json`,
      json({ tag: TAG, language_id: 'te', replaced_by: null, assets: o.assets }),
    );
  write(o.root, files);
  const sums = [...files].map(([path, bytes]) => `${hash(bytes)}  ${path}\n`).sort();
  write(o.root, new Map([['SHA256SUMS', Buffer.from(sums.join(''))]]));
  return o;
}

function write(root: string, files: Map<string, Buffer>): void {
  for (const [path, bytes] of files) {
    mkdirSync(dirname(join(root, path)), { recursive: true });
    writeFileSync(join(root, path), bytes);
  }
}

const check = (o: Output) => checkImport(o.root, o.trusted);
const refuses = (change: (o: Output) => void, problem: RegExp, mode?: ImportMode) =>
  assert.throws(() => check(output(change, mode)), problem);

describe('the checks of an output folder', () => {
  test('each mode passes', () => {
    assert.equal(check(output()).assets.length, 2);
    assert.equal(check(output(undefined, 'screen-only')).assets.length, 0);
    assert.equal(check(output(undefined, 'add-rendition')).assets.length, 1);
  });

  test('the SHA-256 list covers each file', () => {
    const o = output();
    writeFileSync(join(o.root, `files/${MASTER}.flac`), Buffer.concat([master, Buffer.from('x')]));
    assert.throws(() => check(o), /wrong SHA-256/);
    const extra = output();
    writeFileSync(join(extra.root, 'files', `${COMMIT}.flac`), 'x');
    assert.throws(() => check(extra), /wrong SHA-256/);
    const lost = output();
    rmSync(join(lost.root, `files/${MASTER}.flac`));
    assert.throws(() => check(lost), /names missing files/);
  });

  test('no file that the render does not write', () => {
    // The name is refused before the SHA-256 list is read.
    const planted = output();
    writeFileSync(join(planted.root, 'files/note.txt'), 'x');
    assert.throws(() => check(planted), /Unexpected file/);
    refuses(
      (o) => void o.files.set(`content/audio/hi/entries/aa/${COMMIT}.json`, Buffer.from('{}')),
      /Unexpected file/,
    );
    refuses((o) => void o.files.set('notes.txt', Buffer.from('x')), /Unexpected file/);
    refuses((o) => void o.files.set(`files/${COMMIT}.flac`, master), /Unreferenced asset/);
  });

  test('a wrong size, SHA-256 or magic bytes', () => {
    refuses((o) => ((o.clip.entry.master as Json).bytes = 1), /Wrong hash or size/);
    refuses((o) => void o.files.set(`files/${MASTER}.flac`, rendition), /Wrong hash or size/);
    refuses((o) => void o.files.delete(`files/${MASTER}.flac`), /Missing file/);
    const bad = Buffer.concat([Buffer.from('OggS'), master.subarray(4)]);
    refuses((o) => {
      Object.assign(o.clip.entry.master as Json, { sha256: hash(bad) });
      o.files.delete(`files/${MASTER}.flac`);
      o.files.set(`files/${hash(bad)}.flac`, bad);
    }, /not a FLAC file/);
  });

  test('too many files or a large file stop before a file is read', () => {
    const large = output();
    writeFileSync(join(large.root, 'plan.json'), Buffer.alloc(4 * 1024 * 1024 + 1));
    assert.throws(() => check(large), /Too large: plan\.json/);
    const many = output();
    for (let i = 0; i < 1400; i++)
      writeFileSync(join(many.root, 'files', `${String(i).padStart(64, '0')}.flac`), '');
    assert.throws(() => check(many), /too many files/);
  });

  test('a key that does not match its recipe, or is not in the plan', () => {
    refuses(
      (o) => ((o.clip.entry.recipe as Json).seed = 9),
      /does not equal the hash of the recipe/,
    );
    refuses((o) => void o.trusted.items.set(o.clip.id, { seed: 1 }), /rebuilt recipe/);
    refuses((o) => (o.plan.items = [{ id: COMMIT }]), /not in the plan/);
  });

  test('an existing entry or master', () => {
    refuses((o) => void o.trusted.items.clear(), /not requested, or its entry exists/);
    refuses((o) => void (o.trusted.masters as Set<string>).add(MASTER), /already in an entry/);
  });

  test('the entry: tool commit, reviews, status, rate and duration', () => {
    refuses((o) => (o.plan.tool_commit = 'b'.repeat(64)), /Wrong tool commit/);
    refuses((o) => (o.clip.entry.superseded_by = COMMIT), /no review and no successor/);
    refuses((o) => (o.clip.entry.status = 'approved'), /Status does not match/);
    refuses((o) => ((o.clip.entry.master as Json).sample_rate = 8000), /sample rate or duration/);
    refuses((o) => ((o.clip.entry.master as Json).duration_ms = 5000), /sample rate or duration/);
    refuses((o) => ((o.clip.entry.renditions as Json[])[0]!.profile = 'x-v1'), /one rendition/);
  });

  test('a rendition of another length than the master', () => {
    const long = webm('clusters');
    refuses((o) => {
      o.clip.entry.renditions = [
        { profile: 'webm-opus-32k-v1', sha256: hash(long), bytes: long.length },
      ];
      o.files.delete(`files/${RENDITION}.webm`);
      o.files.set(`files/${hash(long)}.webm`, long);
    }, /differ in length/);
  });

  test('a taken-down file', () => {
    refuses((o) => void (o.trusted.takedowns as Set<string>).add(RENDITION), /taken down/);
  });

  test('a draft stores file with other assets', () => {
    refuses((o) => o.assets.pop(), /does not list exactly/);
    refuses((o) => (o.assets = []), /Expected one store/);
  });

  test('screen-only and add-rendition change nothing else', () => {
    refuses(
      (o) => ((o.clip.entry.rendered as Json).date = '2027-01-01'),
      /changes only screening/,
      'screen-only',
    );
    refuses(
      (o) => Object.assign(o.clip.entry, { screening: null, status: 'generated' }),
      /adds its screening/,
      'screen-only',
    );
    refuses(
      (o) => ((o.clip.entry.master as Json).bytes = 1),
      /adds one rendition/,
      'add-rendition',
    );
  });

  test('a bad plan', () => {
    const good = output().plan;
    readPlan(JSON.stringify(good));
    for (const bad of [
      { mode: 'other' },
      { language_id: '../te' },
      { tool_commit: 'main' },
      { head_sha: '' },
      { pr: 0 },
      { items: [] },
      { items: [{ id: '../x' }] },
      { items: [{ id: COMMIT }, { id: COMMIT }] },
      { items: Array.from({ length: 451 }, (_, i) => ({ id: String(i).padStart(64, '0') })) },
    ])
      assert.throws(() => readPlan(JSON.stringify({ ...good, ...bad })), /plan\.json/);
  });
});

const releaseOf = (o: Output): ReleasePlan => ({
  tag: 'audio-te-20261216-2',
  tool_commit: COMMIT,
  language_id: 'te',
  replaces: null,
  assets: o.assets,
});
const read = (into: string, path: string) => readFileSync(join(into, 'content', path), 'utf8');

describe('apply', () => {
  test('writes the entries and the stores file, and never changes a file', () => {
    const o = output();
    const into = tempFolder();
    const run = () => applyImport(into, check(o), o.trusted, releaseOf(o));
    // One target differs: no file is written.
    const entry = join(into, 'content', o.clip.path);
    mkdirSync(dirname(entry), { recursive: true });
    writeFileSync(entry, '{}\n');
    assert.throws(run, /exists with other content/);
    assert.ok(!existsSync(join(into, 'content/audio/te/stores')));
    rmSync(entry);
    assert.equal(run().length, 2);
    assert.equal(run().length, 2); // The same bytes: no change.
    assert.match(read(into, 'audio/te/stores/audio-te-20261216-2.json'), /"replaced_by": null/);
    writeFileSync(join(into, 'content', o.clip.path), '{}\n');
    assert.throws(run, /exists with other content/);
    assert.equal(read(into, o.clip.path), '{}\n');
    assert.throws(() => applyImport(into, check(o), o.trusted, undefined), /need a release/);
    const other = { ...releaseOf(o), assets: [] };
    assert.throws(() => applyImport(into, check(o), o.trusted, other), /does not hold the assets/);
  });

  test('the pack build finds every new file of an import by its SHA-256', async () => {
    const o = output();
    const into = tempFolder();
    applyImport(into, check(o), o.trusted, releaseOf(o));
    const report = new Report();
    const manifest = loadManifest(join(into, 'content'), report);
    assert.deepEqual(report.errors, []);
    // Each new file is in a live stores file under its SHA-256.
    const stored = [...manifest.stores.values()]
      .filter(({ store }) => store.replaced_by === null)
      .flatMap(({ store }) => store.assets.map((a) => a.name));
    for (const { name } of o.assets) assert.ok(stored.includes(name), name);

    const entry = manifest.entries.get(o.clip.id)!.entry;
    entry.status = 'approved';
    entry.reviews = [
      {
        verdict: 'approve',
        reviewer: 'ns-1',
        batch: 'b',
        item: 'b-001',
        date: '2026-12-27',
        master_sha256: MASTER,
        rendition_sha256: RENDITION,
      },
    ];
    const clips = clipsOf(manifest, 'te', [o.clip.id]);
    const files = await fetchClips(clips.values(), async (tag, name) => {
      assert.equal(tag, releaseOf(o).tag);
      return o.files.get(`files/${name}`)!;
    });
    assert.deepEqual([...files.keys()], [RENDITION]);
  });

  test('screen-only changes only the entry that it checked', () => {
    const o = output(undefined, 'screen-only');
    const into = tempFolder();
    const file = join(into, 'content', o.clip.path);
    mkdirSync(dirname(file), { recursive: true });
    writeFileSync(file, '{}\n');
    const run = () => applyImport(into, check(o), o.trusted, undefined);
    assert.throws(run, /differs from the one that was checked/);
    writeFileSync(file, json(o.trusted.items.get(o.clip.id)));
    run();
    assert.equal(readFileSync(file, 'utf8'), json(o.clip.entry).toString());
  });
});

describe('the release and the restore', () => {
  test('the next free tag of the date', () => {
    assert.equal(nextTag('te', '2026-12-16', []), TAG);
    const used = [TAG, 'audio-te-20261216-3', 'audio-te-20261215-9', 'audio-te-20261216-x'];
    assert.equal(nextTag('te', '2026-12-16', used), 'audio-te-20261216-4');
    assert.throws(() => nextTag('te', '2026-12-16', ['audio-te-20261216-999']), /No free tag/);
  });

  test('the commands name the draft, the commit and the folder', () => {
    const text = commands(releaseOf(output()), 'o/r', 'C:\\out');
    assert.match(text, /--draft --prerelease --latest=false --target a{64}/);
    assert.match(text, /in 'C:\/out'\/files\/\*/);
    assert.match(commands(releaseOf(output()), 'o/r', "a'b"), /--out 'a'\\''b'/);
    // The agent steps, then a stop, then the publish step of the human.
    const order = [
      'gh release create',
      'gh release upload',
      ' compare --out',
      'If compare fails',
      'If compare passes, STOP.',
      '--draft=false',
    ];
    const at = order.map((part) => text.indexOf(part));
    assert.ok(at.every((index, i) => index > (at[i - 1] ?? -1)));
    assert.match(text, /The human publishes, outside an agent session/);
    assert.match(text, /agent deletes only a draft that it made.*\n"Audio import" step 2/);
    const restore = commands({ ...releaseOf(output()), replaces: TAG }, 'o/r', 'out');
    const steps = [' compare --out', 'Publish only if compare passes', '--draft=false'];
    const found = steps.map((part) => restore.indexOf(part));
    assert.ok(found.every((index, i) => index > (found[i - 1] ?? -1)));
  });

  test('a restore copies only checked files, and replaces the old stores file', () => {
    const from = tempFolder();
    write(from, new Map([...output().files].filter(([p]) => p.startsWith('files/'))));
    const store = {
      tag: TAG,
      language_id: 'te',
      replaced_by: null,
      assets: sorted([asset(master, 'flac'), asset(rendition, 'webm')]),
    };
    const restore = (without: string[] = [], out = tempFolder()) =>
      prepareRestore({
        store,
        from: join(from, 'files'),
        out,
        without: new Set(without),
        profiles: new Map(),
        tag: 'audio-te-20261217-1',
        toolCommit: COMMIT,
      });
    const out = tempFolder();
    const release = restore([RENDITION], out);
    assert.deepEqual(release.assets, [asset(master, 'flac')]);
    assert.deepEqual(readReleasePlan(out), release);
    checkFolder(out, release.assets);
    writeFileSync(join(out, 'files', 'extra'), 'x');
    assert.throws(() => checkFolder(out, release.assets), /exactly the assets/);
    assert.throws(() => restore([MASTER, RENDITION]), /All files of this release/);

    const into = tempFolder();
    const old = join(into, 'content', `audio/te/stores/${TAG}.json`);
    mkdirSync(dirname(old), { recursive: true });
    writeFileSync(old, json(store));
    applyRestore(into, release);
    applyRestore(into, release); // The same result: no change.
    assert.match(readFileSync(old, 'utf8'), /"replaced_by": "audio-te-20261217-1"/);
    assert.throws(() => applyRestore(into, { ...release, tag: TAG }), /already replaced/);
    assert.throws(() => applyRestore(into, { ...release, replaces: null }), /not a restore/);

    writeFileSync(join(from, 'files', `${MASTER}.flac`), 'changed');
    assert.throws(() => restore(), /Wrong hash or size/);
  });

  test('a bad release.json', () => {
    const out = tempFolder();
    for (const bad of [{ tag: 'audio-hi-20261216-1' }, { tool_commit: 'x' }, { assets: [] }]) {
      writeFileSync(join(out, 'release.json'), json({ ...releaseOf(output()), ...bad }));
      assert.throws(() => readReleasePlan(out), /Invalid release\.json/);
    }
  });
});
