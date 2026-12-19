/** The audio of a pack (ADR-0009 section 10, ADR-0017 sections 4 to 6). No test uses the network. */
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, test } from 'node:test';
import { sha256 } from '../src/audio/hash.ts';
import { loadManifest } from '../src/audio/manifest.ts';
import type { Manifest } from '../src/audio/manifest.ts';
import {
  clipsOf,
  fetchClips,
  formatAudioReport,
  PARLER_CREDIT,
  type PackClip,
} from '../src/pack/audio.ts';
import { buildPack, packClips, type PackAudio } from '../src/pack/build.ts';
import type { PackExample, PackLexeme } from '../src/pack/format.ts';
import { writePack } from '../src/pack/write.ts';
import type { Corpus } from '../src/records.ts';
import { Report } from '../src/report.ts';
import { validateContent } from '../src/validate.ts';
import { webm } from './audio-format-helpers.ts';
import { addClip, makeClip, review, sha, storeClip } from './audio-helpers.ts';
import { A, AKKA, AMMA, ANNA, course, MA, MMA, NA, NANNA, PATHS } from './course.ts';
import { rec, repoRoot, schemaDir, tempFolder, writeTree, type Tree } from './helpers.ts';

const WORDS = [AMMA, NANNA, ANNA, AKKA, A, MA, NA, MMA];

/**
 * The course with a clip for each of `words`, in the given status. `bytes` of each clip is the file
 * that its rendition names.
 */
function withClips(status: string, words: string[] = WORDS, loose: string[] = []) {
  const tree: Tree = course();
  const bytes = new Map<string, Buffer>();
  const keys = new Map<string, string>();
  // A loose clip has no record in the tree. A test gives its key to a record of the corpus.
  for (const id of [...words, ...loose]) {
    const record = words.includes(id) ? rec(tree, PATHS.word(id)) : undefined;
    const clip = makeClip(String(record?.script ?? id), {
      status,
      ttsText: (record?.tts_text as string | undefined) ?? null,
    });
    const file = Buffer.from(`rendition of ${id}`);
    bytes.set(sha(file.toString()), file);
    clip.entry.renditions = [
      { profile: 'webm-opus-32k-v1', sha256: sha(file.toString()), bytes: file.length },
    ];
    if (status === 'approved') clip.entry.reviews = [review(clip, 'b', 'b-001')];
    if (record) addClip(tree, clip, [PATHS.word(id)]);
    else {
      addClip(tree, clip);
      storeClip(tree, clip);
    }
    keys.set(id, clip.id);
  }
  const root = writeTree(tree);
  const report = new Report();
  const manifest = loadManifest(root, report);
  assert.deepEqual(report.errors, []);
  const { corpus, lessons } = validateContent({ root, schemaDir });
  return { corpus, lessons, manifest, keys, audio: { manifest, files: bytes } satisfies PackAudio };
}

const build = (corpus: Corpus, audio: PackAudio, mode: 'strict' | 'alpha' = 'strict') =>
  buildPack({ corpus, language: 'te', version: 1, mode, audio });

/** A strict build with the limits of a release check. */
const release = (corpus: Corpus, audio: PackAudio, allowAudioGap = false) =>
  buildPack({ corpus, language: 'te', version: 1, audio, shipLimits: true, allowAudioGap });

/** Put a `native-verified` example in a loaded corpus. */
function addExample(corpus: Corpus, id: string, audio: string[]): void {
  const example = {
    file: `te/examples/${id}.json`,
    rec: { ...corpus.lexemeById.get(AMMA)!.rec, type: 'example', id, audio, forms: undefined },
  } as never;
  corpus.examples.push(example);
  corpus.byId.set(id, example);
}

const lexemeOf = (pack: ReturnType<typeof build>['pack'], id: string) =>
  pack.items.find((item) => item.id === id) as PackLexeme;

describe('pack audio', () => {
  for (const mode of ['strict', 'alpha'] as const) {
    test(`an approved clip ships in a ${mode} pack, with its size, SHA-256 and labels`, () => {
      const { corpus, audio, keys } = withClips('approved');
      const built = build(corpus, audio, mode);
      const entry = audio.manifest.entries.get(keys.get(AMMA)!)!.entry;
      const rendition = entry.renditions[0]!;
      const path = `audio/${rendition.sha256}.webm`;
      assert.equal(lexemeOf(built.pack, AMMA).audio, path);
      assert.deepEqual(
        built.manifest.files.find((file) => file.path === path),
        {
          path,
          byteLength: rendition.bytes,
          sha256: rendition.sha256,
          synthetic: true,
          generator:
            'parler-tts:ai4bharat/indic-parler-tts@660bc53c64ae83150613264111708a0465211237:te-lalitha-v1',
        },
      );
      assert.equal(built.manifest.files.length, WORDS.length + 1);
      assert.deepEqual(built.audio.lesson, { total: 8, missing: 0 });
      assert.deepEqual(built.audio.states, { approved: 8 });

      const out = tempFolder();
      writePack(out, built);
      const folder = join(out, 'te-core', '1');
      assert.deepEqual(readFileSync(join(folder, path)), audio.files.get(rendition.sha256));
      assert.ok(readFileSync(join(folder, 'credits.txt'), 'utf8').startsWith(PARLER_CREDIT));
    });

    test(`a screened clip never goes to a lesson or dictionary item (${mode})`, () => {
      const { corpus, audio } = withClips('screened');
      const built = buildPack({
        corpus,
        language: 'te',
        version: 1,
        mode,
        audio,
        checkAudio: false,
      });
      assert.equal(packClips(corpus, 'te', audio.manifest).size, 0);
      assert.deepEqual(built.manifest.files, []);
      assert.ok(built.pack.items.every((item) => !('audio' in item)));
    });
  }

  test('an approved clip of a form and of an example reaches the item and the files', () => {
    const { corpus, audio, keys } = withClips('approved', WORDS, ['form', 'line']);
    const amma = corpus.lexemeById.get(AMMA)!.rec;
    amma.forms = [{ ...amma, id: 'te-amma-form', audio: [keys.get('form')!] } as never];
    addExample(corpus, 'te-ex-line', [keys.get('line')!]);
    const built = build(corpus, audio);
    const pathOf = (name: string) =>
      `audio/${audio.manifest.entries.get(keys.get(name)!)!.entry.renditions[0]!.sha256}.webm`;
    assert.equal(lexemeOf(built.pack, AMMA).forms![0]!.audio, pathOf('form'));
    const line = built.pack.items.find((item) => item.id === 'te-ex-line') as PackExample;
    assert.equal(line.audio, pathOf('line'));
    for (const path of [pathOf('form'), pathOf('line')]) {
      assert.ok(
        built.manifest.files.some((file) => file.path === path),
        path,
      );
    }
  });

  test('a screened clip leaves the lesson state draft, from the manifest, in the validator', () => {
    const { lessons } = withClips('screened', [AMMA]);
    const hello = lessons.find((lesson) => lesson.id === 'te-lesson-hello')!;
    assert.deepEqual(
      hello.clips.map((clip) => [clip.item, clip.status]),
      [[AMMA, 'screened']],
    );
  });

  test('reports the share of items with no audio, for lessons and the dictionary', () => {
    const { corpus, audio } = withClips('approved', [AMMA]);
    const built = build(corpus, audio, 'alpha');
    assert.equal(built.audio.lesson.total, 8);
    assert.equal(built.audio.lesson.missing, 7);
    // The akshara items are not dictionary entries.
    assert.deepEqual(built.audio.dictionary, { total: 4, missing: 3 });
    const text = formatAudioReport('te-core', built.audio);
    assert.match(text, /lesson items with no audio: 7 of 8 \(87\.5 %\)/);
    assert.match(text, /dictionary items with no audio: 3 of 4 \(75\.0 %\)/);
    assert.match(text, /clips by state: 1 approved; bad 0\.0 %, rejected 0\.0 %/);
  });

  test('the 5 % limit stops a release check only, unless the human allows the gap', () => {
    const words = WORDS.filter((id) => id !== ANNA);
    const { corpus, audio } = withClips('approved', words);
    // ANNA has no audio key, so its lesson stays. It is in no audio quiz.
    assert.deepEqual(build(corpus, audio).audio.lesson, { total: 8, missing: 1 });
    assert.throws(() => release(corpus, audio), /1 of 8 lesson items with no audio, above 5 %/);
    assert.deepEqual(release(corpus, audio, true).audio.lesson, { total: 8, missing: 1 });
  });

  test('a strict pack needs the clip of each audio quiz', () => {
    const { corpus, audio } = withClips(
      'approved',
      WORDS.filter((id) => id !== MA),
    );
    assert.throws(() => build(corpus, audio), /audio quiz without shipped clips: te-lesson-/);
  });

  test('a dialogue line with no audio stops a release check only, also with the gap', () => {
    const { corpus, audio } = withClips('approved');
    addExample(corpus, 'te-ex-line', []);
    const hello = corpus.lessons.find(({ rec: lesson }) => lesson.id === 'te-lesson-hello')!;
    hello.rec.steps.unshift({ kind: 'present', items: ['te-ex-line'], say_aloud: false });
    assert.equal(build(corpus, audio).audio.lesson.missing, 1);
    assert.throws(() => release(corpus, audio, true), /dialogue line with no audio: te-ex-line/);
  });

  test('an example that no present step lists is not a dialogue line', () => {
    const { corpus, audio } = withClips('approved');
    addExample(corpus, 'te-ex-line', []);
    const hello = corpus.lessons.find(({ rec: lesson }) => lesson.id === 'te-lesson-hello')!;
    hello.rec.new_items.push('te-ex-line');
    assert.throws(() => release(corpus, audio), /1 of 9 lesson items with no audio/);
    assert.doesNotThrow(() => release(corpus, audio, true));
  });

  test('the command applies the limits only with a release check', () => {
    const tree = course();
    // A strict pack keeps only the first lesson. It has no audio quiz, and the course has no clips.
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
    const cli = join(repoRoot, 'packages/content-tools/src/pack/cli.ts');
    const out = join(tempFolder(), 'packs');
    const run = (...args: string[]) =>
      spawnSync(process.execPath, [cli, '--root', root, '--out', out, ...args], {
        encoding: 'utf8',
      });
    assert.equal(run('--bump', '--register').status, 0);
    const plain = run();
    assert.equal(plain.status, 0, plain.stderr);
    assert.match(plain.stdout, /lesson items with no audio: [1-9]/);
    assert.match(run().stdout, /warning: a release check would stop: .*above 5 %/);
    const checked = run('--new-pack', 'te-core');
    assert.equal(checked.status, 1);
    assert.match(checked.stderr, /above 5 %/);
    const allowed = run('--new-pack', 'te-core', '--allow-audio-gap');
    assert.equal(allowed.status, 0, allowed.stderr);
  });

  test('stops on a taken-down file, a missing store and a missing approve record', () => {
    const edit = (change: (manifest: Manifest, key: string) => void) => {
      const { manifest, keys } = withClips('approved', [AMMA]);
      change(manifest, keys.get(AMMA)!);
      return () => clipsOf(manifest, 'te', [keys.get(AMMA)!]);
    };
    const entry = (manifest: Manifest, key: string) => manifest.entries.get(key)!.entry;
    assert.throws(
      edit((m, key) => m.takedowns.set('te', { file: 't', hashes: [entry(m, key).master.sha256] })),
      /taken down/,
    );
    assert.throws(
      edit((m) => m.stores.clear()),
      /no live stores file lists/,
    );
    assert.throws(
      edit((m, key) => (entry(m, key).reviews[0]!.rendition_sha256 = sha('other'))),
      /no approve record names/,
    );
  });

  test('stops on an approved clip of a language with no credit line', () => {
    const { manifest, keys } = withClips('approved', [AMMA]);
    for (const { store } of manifest.stores.values()) store.language_id = 'ta';
    assert.throws(
      () => clipsOf(manifest, 'ta', [keys.get(AMMA)!]),
      /no credit line for the language ta/,
    );
  });

  test('stops when a clip file is missing from the input', () => {
    const { corpus, manifest } = withClips('approved');
    assert.throws(
      () => build(corpus, { manifest, files: new Map() }),
      /no file for the clip audio\//,
    );
  });

  test('a download with a wrong size, SHA-256 or format stops the build', async () => {
    const good = webm('tone');
    const clip: PackClip = {
      path: 'audio/x.webm',
      sha256: sha(''),
      byteLength: good.length,
      tag: 'audio-te-20261220-1',
      name: 'x.webm',
      synthetic: true,
      generator: 'g',
    };
    const text = Buffer.alloc(good.length, 'x');
    const fetch = (bytes: Buffer, change: Partial<PackClip>) =>
      fetchClips([{ ...clip, ...change }], async () => bytes);
    await assert.rejects(fetch(good.subarray(1), {}), /wrong size/);
    await assert.rejects(fetch(good, {}), /wrong SHA-256/);
    await assert.rejects(fetch(text, { sha256: sha256(text) }), { name: 'FormatError' });
    const hash = sha256(good);
    assert.deepEqual((await fetch(good, { sha256: hash })).get(hash), good);
  });

  test('a download failure stops the other workers', async () => {
    const clips: PackClip[] = Array.from({ length: 40 }, (_, i) => ({
      path: `audio/${i}.webm`,
      sha256: sha(String(i)),
      byteLength: 1,
      tag: 'audio-te-20261220-1',
      name: `${i}.webm`,
      synthetic: true,
      generator: 'g',
    }));
    // One other download succeeds, so its worker would take a ninth clip.
    const good = webm('tone');
    clips[1] = { ...clips[1]!, sha256: sha256(good), byteLength: good.length };
    let calls = 0;
    await assert.rejects(
      fetchClips(clips, async () => {
        const call = ++calls;
        if (call === 1) throw new Error('offline');
        return call === 2 ? good : Buffer.alloc(0);
      }),
      /offline/,
    );
    await new Promise((resolve) => setImmediate(resolve));
    // Only the downloads that started before the failure ran.
    assert.equal(calls, 8);
  });

  test('the credit line is the approved line of the content notice', () => {
    const notice = readFileSync(join(repoRoot, 'content', 'NOTICE.md'), 'utf8');
    assert.ok(notice.includes(`> ${PARLER_CREDIT}\n`));
  });
});
