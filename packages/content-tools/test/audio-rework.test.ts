import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { test } from 'node:test';
import { audioId } from '../src/audio/key.ts';
import { gatherFiles, neededFiles, selectEntries, storeAssets } from '../src/audio/rework.ts';
import type { ReworkProfile } from '../src/audio/rework.ts';
import { repoRoot, tempFolder } from './helpers.ts';

const profile = JSON.parse(
  readFileSync(join(repoRoot, 'tools/tts/profiles/te.json'), 'utf8'),
) as ReworkProfile;
const sha = (text: string) => createHash('sha256').update(text).digest('hex');
const file = (value: unknown) => JSON.stringify(value, null, 2) + '\n';

const preset = profile.default_preset;
function entry(text: string, extra: object = {}) {
  const recipe = {
    ...(profile as unknown as { recipe: object }).recipe,
    language_id: 'te',
    text,
    tts_text: null as string | null,
    voice: { preset, ...profile.presets[preset] },
    seed: 0,
  };
  return {
    id: audioId(recipe),
    recipe,
    master: { sha256: sha(`m${text}`) },
    renditions: [{ profile: profile.encoding.profile, sha256: sha(`r${text}`) }],
    status: 'generated',
    screening: null,
    ...extra,
  };
}
type TestEntry = ReturnType<typeof entry>;

/** A content folder with one holder of the key of `held` and one request for `requested`. */
function content(held: TestEntry, requested: TestEntry): string {
  const root = tempFolder();
  mkdirSync(join(root, 'te/lexemes'), { recursive: true });
  mkdirSync(join(root, 'audio/te'), { recursive: true });
  writeFileSync(
    join(root, 'te/lexemes/x.json'),
    file({ id: 'x', language: 'te', script: held.recipe.text, audio: [held.id] }),
  );
  writeFileSync(
    join(root, 'audio/te/requests.json'),
    file({
      language_id: 'te',
      requests: [{ text: requested.recipe.text, tts_text: null, seed: 0, preset }],
    }),
  );
  return root;
}

const texts = (...entries: TestEntry[]) => new Map(entries.map((e) => [e.id, file(e)]));
const ids = (items: { id: string }[]) => items.map((i) => i.id).sort();

test('screen-only takes the unscreened entries that a holder or a request names', () => {
  const held = entry('అమ్మ');
  const requested = entry('నాన్న');
  const unheld = entry('అక్క');
  const done = entry('అన్న', { status: 'screened', screening: {} });
  const root = content(held, requested);
  const { items, skipped } = selectEntries(
    root,
    'te',
    profile,
    'screen-only',
    texts(held, requested, unheld, done),
  );
  assert.deepEqual(ids(items), ids([held, requested]));
  assert.deepEqual(skipped, [unheld.id]);
  assert.deepEqual(
    neededFiles(items, profile, 'screen-only').sort(),
    [held, requested]
      .flatMap((e) => [`${e.master.sha256}.flac`, `${e.renditions[0]!.sha256}.webm`])
      .sort(),
  );
});

test('add-rendition takes the entries with no rendition of the current profile', () => {
  const old = { renditions: [{ profile: 'old-v0', sha256: sha('o') }], status: 'approved' };
  const held = entry('అమ్మ', old);
  const current = entry('నాన్న');
  const root = content(held, current);
  const { items } = selectEntries(root, 'te', profile, 'add-rendition', texts(held, current));
  assert.deepEqual(ids(items), [held.id]);
  assert.deepEqual(neededFiles(items, profile, 'add-rendition'), [`${held.master.sha256}.flac`]);
  assert.throws(
    () => selectEntries(root, 'te', profile, 'add-rendition', texts(current)),
    /Nothing to do/,
  );
});

test('an entry with a wrong key, form, hash or text is refused', () => {
  const good = entry('అమ్మ');
  const root = content(good, good);
  const refused = (text: string, message: RegExp) =>
    assert.throws(
      () => selectEntries(root, 'te', profile, 'screen-only', new Map([[good.id, text]])),
      message,
    );
  refused(JSON.stringify(good), /canonical/);
  refused(file({ ...good, recipe: { ...good.recipe, seed: 1 } }), /hash of its recipe/);
  refused(file({ ...good, master: { sha256: '../../x' } }), /no valid files/);
  refused(file({ ...good, renditions: [] }), /no valid files/);
  const other = entry('amma');
  assert.throws(
    () => selectEntries(root, 'te', profile, 'screen-only', texts(other)),
    /Refused text/,
  );
});

test('only live stores files name the release of an asset', () => {
  const name = `${sha('a')}.flac`;
  const store = (tag: string, replaced_by: string | null, ...names: string[]) =>
    file({ tag, replaced_by, assets: names.map((n) => ({ name: n })) });
  assert.deepEqual(
    [
      ...storeAssets([
        store('audio-te-20260101-1', 'audio-te-20260102-1', `${sha('b')}.flac`),
        store('audio-te-20260102-1', null, name, '../x'),
      ]),
    ],
    [[name, 'audio-te-20260102-1']],
  );
  assert.throws(() => storeAssets([store('audio-te/../x', null, name)]), /bad tag/);
});

test('each file comes from the folder or the release, and is checked by its SHA-256', async () => {
  const from = tempFolder();
  const to = tempFolder();
  mkdirSync(join(from, 'files'));
  const [local, output, remote] = ['one', 'two', 'three'].map((t) => `${sha(t)}.flac`);
  writeFileSync(join(from, local!), 'one');
  writeFileSync(join(from, 'files', output!), 'two');
  const urls: string[] = [];
  const get = (status: number, body: string) =>
    (async (url: string) => {
      urls.push(url);
      return new Response(body, { status });
    }) as unknown as typeof fetch;
  const sources = { from, repo: 'o/r', assets: new Map([[remote!, 'audio-te-20260102-1']]) };

  await gatherFiles([local!, output!, remote!], { ...sources, fetch: get(200, 'three') }, to);
  assert.deepEqual(urls, [
    `https://github.com/o/r/releases/download/audio-te-20260102-1/${remote}`,
  ]);
  for (const [name, text] of [
    [local, 'one'],
    [output, 'two'],
    [remote, 'three'],
  ])
    assert.equal(readFileSync(join(to, name!), 'utf8'), text);

  const gather = (name: string, status = 200) =>
    gatherFiles([name], { ...sources, fetch: get(status, 'changed') }, to);
  await assert.rejects(gather(remote!), /does not have its SHA-256/);
  await assert.rejects(gather(remote!, 404), /HTTP 404/);
  await assert.rejects(gather(`${sha('four')}.flac`), /No live stores file/);
  writeFileSync(join(from, local!), 'changed');
  await assert.rejects(gather(local!), /does not have its SHA-256/);
});
