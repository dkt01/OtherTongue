/** Rule 4.8.8, the weekly check and the release steps, with a fake GitHub (ADR-0017 section 4). */
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, test } from 'node:test';
import { audioState, checkPublished, compareDraft } from '../src/audio/import-flow.ts';
import type { ReleasePlan } from '../src/audio/import-flow.ts';
import type { Manifest, Store } from '../src/audio/manifest.ts';
import { checkReleases, DOWNLOADS } from '../src/audio/release-ci.ts';
import { httpApi, publicAsset } from '../src/audio/release-net.ts';
import type { GitHubApi } from '../src/audio/release-net.ts';
import { flac, webm } from './audio-format-helpers.ts';
import { audioErrors, kannuClip, masterOf, renditionOf, sha } from './audio-helpers.ts';
import { compare, git } from './base-helpers.ts';
import { assertSome, tempFolder, validTree } from './helpers.ts';
import type { Json, Tree } from './helpers.ts';

const hash = (value: Buffer) => createHash('sha256').update(value).digest('hex');
const bytes = [flac('tone'), webm('tone')];
const assets = [
  { name: `${hash(bytes[0]!)}.flac`, sha256: hash(bytes[0]!), bytes: bytes[0]!.length },
  { name: `${hash(bytes[1]!)}.webm`, sha256: hash(bytes[1]!), bytes: bytes[1]!.length },
].sort((a, b) => (a.name < b.name ? -1 : 1));
const content = new Map(bytes.map((b, i) => [`${hash(b)}.${i === 0 ? 'flac' : 'webm'}`, b]));

const TAG = 'audio-te-20261216-1';
const FILE = `audio/te/stores/${TAG}.json`;
const store: Store = { tag: TAG, language_id: 'te', replaced_by: null, assets };
const manifest = (takedowns: string[] = []): Manifest => ({
  entries: new Map(),
  broken: new Set(),
  requests: [],
  takedowns: new Map([['te', { file: 'x', hashes: takedowns }]]),
  stores: new Map([[FILE, { file: FILE, store }]]),
});

const released = () => ({
  id: 5,
  tag_name: TAG,
  draft: false,
  immutable: true,
  target_commitish: 'c'.repeat(64),
  assets: assets.map((a, i) => ({
    id: i + 1,
    name: a.name,
    size: a.bytes,
    digest: `sha256:${a.sha256}` as string | null,
  })),
});

/** A GitHub with one release. */
function fake(release = released(), found = true): GitHubApi {
  return {
    async json(path) {
      if (path.includes('/releases/tags/')) return found ? release : undefined;
      if (path.includes('/releases/5/assets')) return path.endsWith('page=1') ? release.assets : [];
      if (path.includes('/releases?')) return found ? [release] : [];
      throw new Error(`unexpected ${path}`);
    },
    async asset(path) {
      const id = Number(path.split('/').pop());
      return content.get(release.assets[id - 1]!.name)!;
    },
  };
}
const download = async (_repo: string, _tag: string, name: string) => content.get(name)!;

describe('rule 4.8.8 and the weekly check', () => {
  const run = (options: Partial<Parameters<typeof checkReleases>[0]> = {}) =>
    checkReleases({
      manifest: manifest(),
      base: new Map(),
      repo: 'o/r',
      api: fake(),
      download,
      ...options,
    });

  test('a new stores file with a good release passes', async () => {
    assert.deepEqual(await run(), []);
    assert.deepEqual(await run({ base: undefined }), []);
  });

  test('each difference of the release fails', async () => {
    const cases: [(r: ReturnType<typeof released>) => unknown, RegExp][] = [
      [(r) => (r.draft = true), /draft state/],
      [(r) => (r.immutable = false), /not immutable/],
      [(r) => (r.assets[0]!.digest = null), /wrong or missing digest/],
      [(r) => (r.assets[0]!.digest = `sha256:${'0'.repeat(64)}`), /wrong or missing digest/],
      [(r) => (r.assets[0]!.size += 1), /wrong size/],
      [(r) => r.assets.pop(), /missing release asset/],
      [(r) => r.assets.push({ id: 9, name: 'x', size: 1, digest: null }), /extra release asset/],
    ];
    for (const [change, problem] of cases) {
      const release = released();
      change(release);
      assertSome(await run({ api: fake(release) }), problem);
    }
    assertSome(await run({ api: fake(released(), false) }), /no published release/);
  });

  test('a new file gets the format check; a failed download is an error', async () => {
    const broken = async () => Buffer.from('nothing');
    assertSome(await run({ download: broken }), /does not match its size/);
    const failed = async () => {
      throw new Error('HTTP 500');
    };
    assertSome(await run({ download: failed }), /HTTP 500/);
    // The bytes match the store, but are not a FLAC file or a WebM file.
    const bad = Buffer.from('not audio');
    const other = { name: `${hash(bad)}.flac`, sha256: hash(bad), bytes: bad.length };
    const release = released();
    release.assets = [
      { id: 1, name: other.name, size: bad.length, digest: `sha256:${other.sha256}` },
    ];
    const m = manifest();
    m.stores.set(FILE, { file: FILE, store: { ...store, assets: [other] } });
    const errors = await run({ manifest: m, api: fake(release), download: async () => bad });
    assertSome(errors, /truncated file|not a FLAC file/);
  });

  test('the downloads run a few at a time, and the errors keep the order of the assets', async () => {
    const many = Array.from({ length: 40 }, (_, i) => {
      const id = sha(String(i));
      return { name: `${id}.flac`, sha256: id, bytes: 1 };
    });
    const release = released();
    release.assets = many.map((a, i) => ({
      id: i + 1,
      name: a.name,
      size: 1,
      digest: `sha256:${a.sha256}`,
    }));
    const m = manifest();
    m.stores.set(FILE, { file: FILE, store: { ...store, assets: many } });
    let running = 0;
    let most = 0;
    const slow = async () => {
      most = Math.max(most, ++running);
      await new Promise((done) => setImmediate(done));
      running--;
      return Buffer.from('x');
    };
    const errors = await run({ manifest: m, api: fake(release), download: slow });
    assert.equal(most, DOWNLOADS);
    assert.deepEqual(
      errors.map((e) => e.split(': ')[1]),
      many.map((a) => a.name),
    );
  });

  test('a changed live file gets no download; one that becomes live again does', async () => {
    const changed = (replacedBy: string | null) =>
      new Map([[FILE, JSON.stringify({ ...store, replaced_by: replacedBy, assets: [] })]]);
    const broken = async () => Buffer.from('nothing');
    assert.deepEqual(await run({ base: changed(null), download: broken }), []);
    assertSome(await run({ base: changed(TAG), download: broken }), /does not match its size/);
  });

  test('an unchanged or replaced file and taken-down files need no release', async () => {
    const none = fake(released(), false);
    const same = new Map([[FILE, `${JSON.stringify(store, null, 2)}\n`]]);
    assert.deepEqual(await run({ base: same, api: none }), []);
    const all = manifest(assets.map((a) => a.sha256));
    assert.deepEqual(await run({ manifest: all, api: none }), []);
    const replaced = manifest();
    replaced.stores.set(FILE, { file: FILE, store: { ...store, replaced_by: TAG } });
    assert.deepEqual(await run({ manifest: replaced, api: none }), []);
    // One listed file: the release need not hold it, and can still hold it.
    const one = manifest([assets[0]!.sha256]);
    const release = released();
    assert.deepEqual(await run({ manifest: one, api: fake(release) }), []);
    release.assets.shift();
    assert.deepEqual(await run({ manifest: one, api: fake(release) }), []);
  });
});

describe('the compare steps of an import', () => {
  const out = () => {
    const dir = tempFolder();
    mkdirSync(join(dir, 'files'));
    for (const [name, data] of content) writeFileSync(join(dir, 'files', name), data);
    return dir;
  };

  test('the draft: target, names, sizes and digests; a null digest is computed', async () => {
    const commit = 'c'.repeat(64);
    const plan = { tag: TAG, tool_commit: commit, language_id: 'te', replaces: null, assets };
    const release = { ...released(), draft: true, prerelease: true, immutable: false };
    release.assets[0]!.digest = null;
    assert.deepEqual(await compareDraft(out(), plan, 'o/r', fake(release)), []);
    release.prerelease = false;
    assertSome(await compareDraft(out(), plan, 'o/r', fake(release)), /not a pre-release/);
    release.prerelease = true;
    release.target_commitish = 'main';
    assertSome(await compareDraft(out(), plan, 'o/r', fake(release)), /target differs/);
    await assert.rejects(compareDraft(out(), plan, 'o/r', fake(release, false)), /one release/);
  });

  test('the published release: immutable, and its tag at a commit of main', async () => {
    const origin = tempFolder();
    git(origin, 'init', '-q', '-b', 'main', '--template=');
    git(origin, 'commit', '-q', '--allow-empty', '-m', 'x');
    const commit = git(origin, 'rev-parse', 'HEAD').toString().trim();
    const work = join(tempFolder(), 'work');
    git(origin, 'clone', '-q', '--template=', origin, work);
    const plan: ReleasePlan = {
      tag: TAG,
      tool_commit: commit,
      language_id: 'te',
      replaces: null,
      assets,
    };
    const check = () => checkPublished(work, plan, 'o/r', fake());
    assertSome(await check(), /tag does not point/);
    git(origin, 'tag', TAG);
    assert.deepEqual(await check(), []);
    git(origin, 'tag', '-d', TAG);
    git(origin, 'tag', '-a', '-m', 'x', TAG);
    assert.deepEqual(await check(), []);
    // The tool commit left main.
    git(origin, 'checkout', '-q', '--orphan', 'other');
    git(origin, 'commit', '-q', '--allow-empty', '-m', 'y');
    git(origin, 'branch', '-q', '-M', 'other', 'main');
    assertSome(await check(), /not on main/);
    assertSome(
      await checkPublished(work, plan, 'o/r', fake(released(), false)),
      /no published release/,
    );
  });

  test('the entries, stores files and takedown values of each ref', () => {
    const repo = tempFolder();
    git(repo, 'init', '-q', '-b', 'main', '--template=');
    const put = (path: string, value: unknown) => {
      mkdirSync(join(repo, path, '..'), { recursive: true });
      writeFileSync(join(repo, path), JSON.stringify(value));
    };
    const key = 'a'.repeat(64);
    put(`content/audio/te/entries/aa/${key}.json`, { id: key });
    put(`content/audio/te/stores/${TAG}.json`, { tag: TAG });
    put('content/audio/te/takedowns.json', { takedowns: [key] });
    put('content/audio/hi/takedowns.json', { takedowns: ['b'] });
    git(repo, 'add', '-A');
    git(repo, 'commit', '-q', '-m', 'x');
    const state = audioState(repo, ['HEAD'], 'te');
    assert.equal(state.entries.length, 1);
    assert.equal(state.stores.length, 1);
    assert.deepEqual([...state.takedowns], [key]);
  });
});

describe('the reads of GitHub', () => {
  test('a 404 is no release; another status is an error; a long body stops', async () => {
    const answer = (status: number, body = '{}') =>
      (async () => new Response(body, { status })) as typeof fetch;
    assert.equal(await httpApi(undefined, answer(404)).json('x'), undefined);
    assert.deepEqual(await httpApi('t', answer(200)).json('x'), {});
    await assert.rejects(httpApi(undefined, answer(500)).json('x'), /HTTP 500/);
    await assert.rejects(publicAsset('o/r', TAG, 'n', 3, answer(200, 'long body')), /larger/);
    await assert.rejects(publicAsset('o/r', TAG, 'n', 3, answer(404)), /HTTP 404/);
    assert.equal((await httpApi(undefined, answer(200, 'ab')).asset('x', 3)).length, 2);
  });
});

describe('the offline rules of the stores files', () => {
  const drop = (tree: Tree) => tree.delete('audio/te/stores/audio-te-20261220-1.json');

  test('each file of an entry is in a live stores file, or is taken down', () => {
    const tree = validTree();
    const clip = kannuClip(tree);
    assert.deepEqual(audioErrors(tree), []);
    drop(tree);
    assertSome(audioErrors(tree), /no live stores file of te lists .*\.flac \(rule 4\.8\.1\)/);
    tree.set('audio/te/takedowns.json', {
      language_id: 'te',
      takedowns: [masterOf(clip), renditionOf(clip)].sort(),
    });
    assert.ok(!audioErrors(tree).some((e) => e.includes('4.8.1')));
  });

  const listed = (tag: string, replacedBy: string | null, names: string[]): Json => ({
    tag,
    language_id: 'te',
    replaced_by: replacedBy,
    assets: names.sort().map((n) => ({ name: `${n}.flac`, sha256: n, bytes: 1 })),
  });
  const OLD = 'audio-te-20261201-1';
  const NEW = 'audio-te-20261202-1';
  const path = (tag: string) => `audio/te/stores/${tag}.json`;
  const [x, y] = [sha('x'), sha('y')];

  test('replaced_by names a live file that holds each SHA-256 of the old one', () => {
    const errors = (next?: Json) =>
      compare(
        (head) => {
          head.set(path(OLD), listed(OLD, NEW, [x, y]));
          if (next) head.set(path(NEW), next);
        },
        (base) => void base.set(path(OLD), listed(OLD, null, [x, y])),
      ).errorLines;
    assert.deepEqual(errors(listed(NEW, null, [x, y])), []);
    assertSome(errors(), /must name a live stores file/);
    assertSome(errors(listed(NEW, null, [x])), /lacks .*rule 4\.8\.8/);
  });

  test('a stores file of the base is not deleted, and a replaced one does not change', () => {
    const base = (tree: Tree) => {
      tree.set(path(OLD), listed(OLD, NEW, [x]));
      tree.set(path(NEW), listed(NEW, null, [x]));
    };
    const errors = (edit: (head: Tree) => void) => compare(edit, base).errorLines;
    assert.deepEqual(
      errors(() => {}),
      [],
    );
    for (const tag of [OLD, NEW])
      assertSome(
        errors((head) => void head.delete(path(tag))),
        /is deleted or is not valid/,
      );
    for (const changed of [listed(OLD, NEW, [x, y]), listed(OLD, null, [x])])
      assertSome(
        errors((head) => void head.set(path(OLD), changed)),
        /replaced stores file/,
      );
  });

  test('a new live stores file lists no taken-down file and at most 900 assets', () => {
    const takedowns = { language_id: 'te', takedowns: [x] };
    const errors = (names: string[]) =>
      compare((head) => {
        head.set('audio/te/takedowns.json', takedowns);
        head.set(path(NEW), listed(NEW, null, names));
      }).errorLines;
    assertSome(errors([x]), /must not list a taken-down file/);
    assertSome(errors(Array.from({ length: 901 }, (_, i) => sha(String(i)))), /at most 900/);
    assert.deepEqual(errors([y]), []);
  });
});
