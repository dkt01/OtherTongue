import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { existsSync, mkdirSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, test } from 'node:test';
import * as appLimits from '../../../apps/web/src/lib/packs/limits.ts';
import { buildPack, idsOf, NOT_SHIPPED, PackError, SHIPPED } from '../src/pack/build.ts';
import type { BuiltPack } from '../src/pack/build.ts';
import {
  MAX_ASSET_BYTES,
  MAX_MANIFEST_BYTES,
  MAX_PACK_BYTES,
  MAX_PACK_FILES,
  MIN_APP_VERSION,
  PACK_ATTRIBUTION,
  type PackLexeme,
} from '../src/pack/format.ts';
import { readLock } from '../src/pack/lock.ts';
import { recordOverrides } from '../src/pack/release.ts';
import { writePack } from '../src/pack/write.ts';
import type { Corpus } from '../src/records.ts';
import { validateContent } from '../src/validate.ts';
import {
  FILES,
  rec,
  repoRoot,
  schemaDir,
  reusedTree,
  tempFolder,
  validTree,
  writeTree,
  type Json,
  type Tree,
} from './helpers.ts';

const agentChecked = {
  state: 'agent-checked',
  reviewer: 'linguist',
  promoted_by: null,
  evidence: [],
  reopened: [],
};

/** The item and form IDs of the fixture pack, in pack order. */
const EXPECTED_IDS = [
  'te-bava',
  'te-ex-nenu-annam-tinnanu',
  'te-kannu',
  'te-kannu-plural',
  'te-kannu-oblique',
  'te-kin-bava-w-eb',
  'te-tinu',
  'te-tinu-past-1sg',
  'te-tinu-past-3sg-m',
  'te-tinu-nonpast-1sg',
  'te-tinu-prog-1sg',
  'te-tinu-neg-1sg',
  'te-tinu-proh-sg',
  'te-tinu-imp-sg',
  'te-tinu-imp-pl',
  'te-tinu-infinitive',
  'te-tinu-conj-participle',
  'te-tinu-verbal-noun',
  'te-tinu-purposive',
];

/** The corpus of a valid fixture tree. */
function corpusOf(edit: (tree: Tree) => void = () => {}): Corpus {
  const tree = validTree();
  edit(tree);
  const { errors, corpus } = validateContent({ root: reusedTree(tree), schemaDir });
  assert.deepEqual(errors, []);
  return corpus;
}

/** Every verification record of the fixtures becomes `agent-checked`, so that it ships. */
function promote(corpus: Corpus): Corpus {
  for (const { rec: r } of [...corpus.lexemes, ...corpus.examples, ...corpus.kinRules]) {
    r.verification = { ...r.verification, state: 'agent-checked' };
  }
  return corpus;
}

const build = (corpus: Corpus, version = 1): BuiltPack =>
  buildPack({ corpus, language: 'te', version });

/** The item as a lexeme: the one record type with forms and links. */
const item = (built: BuiltPack, id: string): PackLexeme | undefined =>
  built.pack.items.find((i) => i.id === id) as PackLexeme | undefined;

const leftOut = (built: BuiltPack, id: string): string | undefined =>
  built.leftOut.find((l) => l.id === id)?.reason;

const hash = (b: Uint8Array): string => createHash('sha256').update(b).digest('hex');

describe('pack build', () => {
  test('the manifest has the ADR-0002 fields and matches the written file', () => {
    const built = build(promote(corpusOf()), 7);
    const out = tempFolder();
    writePack(out, built);
    const manifest = JSON.parse(readFileSync(join(out, 'te-core', 'manifest.json'), 'utf8'));
    const bytes = readFileSync(join(out, 'te-core', '7', 'pack.json'));
    assert.deepEqual(Object.keys(manifest), [
      'mode',
      'lessonIds',
      'leftOutOverride',
      'packId',
      'version',
      'byteLength',
      'sha256',
      'itemCount',
      'schemaVersion',
      'minAppVersion',
      'files',
    ]);
    assert.equal(manifest.packId, 'te-core');
    assert.equal(manifest.version, 7);
    assert.equal(manifest.byteLength, bytes.byteLength);
    assert.equal(manifest.sha256, hash(bytes));
    const pack = JSON.parse(bytes.toString('utf8'));
    assert.ok(manifest.itemCount > 0);
    assert.equal(manifest.itemCount, pack.items.length);
    assert.deepEqual(manifest.files, []);
  });

  test('two builds of the same input give the same bytes, in any record order', () => {
    const first = build(promote(corpusOf()));
    const other = promote(corpusOf());
    other.lexemes.reverse();
    other.examples.reverse();
    other.kinRules.reverse();
    const second = build(other);
    assert.ok(first.packBytes.equals(second.packBytes));
    assert.ok(first.manifestBytes.equals(second.manifestBytes));
  });

  test('item and form IDs come from the source and match the ID pattern', () => {
    const built = build(promote(corpusOf()));
    const ids = built.pack.items.flatMap(idsOf);
    for (const id of ids) assert.match(id, /^[a-z0-9-]{1,64}$/);
    // A fixed list: a change of how the build makes IDs must fail here.
    assert.deepEqual(ids, EXPECTED_IDS);
  });

  test('refuses an ID that does not match the pattern', () => {
    const corpus = promote(corpusOf());
    (corpus.lexemes[0] as Corpus['lexemes'][number]).rec.id = 'Not_An_ID';
    assert.throws(() => build(corpus), PackError);
  });

  test('Telugu text is byte-exact, with joiners, conjuncts and text that is not NFC', () => {
    const script = 'క్ష\u200c న్\u200d కళ్ళు \u0c15\u0c46\u0c56';
    // NFC would join U+0C46 U+0C56 into U+0C48, so a build that normalizes fails here.
    assert.notEqual(script.normalize('NFC'), script);
    const corpus = promote(corpusOf());
    const kannu = corpus.lexemeById.get('te-kannu');
    assert.ok(kannu);
    kannu.rec.script = script;
    const built = build(corpus);
    assert.ok(built.packBytes.includes(Buffer.from(script, 'utf8')));
    assert.equal(item(built, 'te-kannu')?.script, script);
  });

  test('items keep their verification state, and drafts do not ship', () => {
    const corpus = corpusOf((tree) => {
      rec(tree, FILES.bava).verification = agentChecked;
      rec(tree, FILES.bava).sources = [{ source: 'te-src-seed-relationships' }];
    });
    const built = build(corpus);
    assert.equal(item(built, 'te-bava')?.verification, 'agent-checked');
    for (const { rec: r } of corpus.lexemes) {
      if (r.verification.state === 'draft') {
        assert.equal(item(built, r.id), undefined);
        assert.equal(leftOut(built, r.id), 'draft');
      } else {
        assert.equal(item(built, r.id)?.verification, r.verification.state);
      }
    }
  });

  test('internal fields do not ship', () => {
    const corpus = promote(corpusOf());
    for (const { rec: r } of corpus.lexemes) r.questions = ['pending-secret'];
    const text = build(corpus).packBytes.toString('utf8');
    for (const field of ['questions', 'note', 'sources', 'evidence', 'reviewer', 'revision']) {
      assert.ok(!text.includes(`"${field}":`), field);
    }
    assert.ok(!text.includes('pending-secret'));
  });

  test('every schema field is either shipped or listed as not shipped', () => {
    const read = (name: string): Json => JSON.parse(readFileSync(join(schemaDir, name), 'utf8'));
    const form = ((read('common.json').$defs as Json).form as Json).properties as Json;
    const schemas: [keyof typeof SHIPPED, Json][] = [
      ['lexeme', read('lexeme.json').properties as Json],
      ['example', read('example.json').properties as Json],
      ['kin-rule', read('kin-rule.json').properties as Json],
      ['form', form],
      ['track', read('track.json').properties as Json],
      ['unit', read('unit.json').properties as Json],
      ['lesson', read('lesson.json').properties as Json],
      ['note', read('note.json').properties as Json],
    ];
    for (const [type, properties] of schemas) {
      const shipped: readonly string[] = SHIPPED[type];
      const dropped: readonly string[] = NOT_SHIPPED;
      for (const field of Object.keys(properties)) {
        assert.ok(shipped.includes(field) || dropped.includes(field), `${type}.${field}`);
      }
      for (const field of shipped) assert.ok(field in properties, `${type}.${field} is unknown`);
    }
  });

  test('links to items that do not ship are removed, and a kin rule waits for its terms', () => {
    const corpus = promote(corpusOf());
    for (const { rec: r } of corpus.examples) r.verification.state = 'draft';
    const rule = corpus.kinRules[0];
    assert.ok(rule);
    const term = rule.rec.terms[0];
    assert.ok(term);
    assert.ok(item(build(corpus), rule.rec.id));
    const bava = corpus.lexemeById.get(term.id);
    assert.ok(bava);
    bava.rec.verification.state = 'draft';
    const built = build(corpus);
    assert.equal(item(built, rule.rec.id), undefined);
    assert.equal(leftOut(built, rule.rec.id), 'kin-term-not-shipped');
    for (const i of built.pack.items) {
      assert.deepEqual((i as PackLexeme).examples ?? [], []);
    }
  });

  test('a synonym link stays only if the other word ships', () => {
    const corpus = promote(corpusOf());
    const bava = corpus.lexemeById.get('te-bava');
    const kannu = corpus.lexemeById.get('te-kannu');
    assert.ok(bava && kannu);
    kannu.rec.synonyms = ['te-bava'];
    assert.deepEqual(item(build(corpus), 'te-kannu')?.synonyms, ['te-bava']);
    bava.rec.verification.state = 'draft';
    assert.deepEqual(item(build(corpus), 'te-kannu')?.synonyms, []);
  });

  test('a superseded item or form ships as an alias stub', () => {
    const corpus = promote(corpusOf());
    const bava = corpus.lexemeById.get('te-bava');
    const kannu = corpus.lexemeById.get('te-kannu');
    assert.ok(bava && kannu?.rec.forms?.[0]);
    bava.rec.superseded_by = 'te-kannu';
    const form = kannu.rec.forms[0];
    form.superseded_by = 'te-kannu';
    const built = build(corpus);
    assert.deepEqual(item(built, 'te-bava'), {
      id: 'te-bava',
      type: 'alias',
      superseded_by: 'te-kannu',
    });
    assert.deepEqual(item(built, form.id), {
      id: form.id,
      type: 'alias',
      superseded_by: 'te-kannu',
    });
    assert.ok(!item(built, 'te-kannu')?.forms?.some((f) => f.id === form.id));

    kannu.rec.verification.state = 'draft';
    const without = build(corpus);
    assert.equal(item(without, 'te-bava'), undefined);
    assert.equal(leftOut(without, 'te-bava'), 'alias-target-not-shipped');
  });

  test('the content hash ignores the version and follows what ships', () => {
    const hashOf = (corpus: Corpus, version = 1) => build(corpus, version).contentSha256;
    const base = hashOf(promote(corpusOf()));
    assert.equal(hashOf(promote(corpusOf()), 9), base);
    const notShipped = promote(corpusOf());
    for (const { rec: r } of notShipped.lexemes) r.questions = ['pending-x'];
    assert.equal(hashOf(notShipped), base);
    const changed = promote(corpusOf());
    (changed.lexemes[0] as Corpus['lexemes'][number]).rec.romanization_casual = ['other'];
    assert.notEqual(hashOf(changed), base);
    const withFile = buildPack({
      corpus: promote(corpusOf()),
      language: 'te',
      version: 1,
      assets: [{ path: 'a', bytes: Buffer.from('x') }],
    });
    assert.notEqual(withFile.contentSha256, base);
  });

  test('a pack of 2 MiB or more fails, and one byte less passes', () => {
    const corpus = promote(corpusOf());
    const kannu = corpus.lexemeById.get('te-kannu');
    assert.ok(kannu);
    kannu.rec.script = '';
    const room = MAX_PACK_BYTES - build(corpus).packBytes.byteLength;
    kannu.rec.script = 'a'.repeat(room - 1);
    assert.equal(build(corpus).packBytes.byteLength, MAX_PACK_BYTES - 1);
    kannu.rec.script = 'a'.repeat(room);
    assert.throws(() => build(corpus), /below/);
  });

  const withAssets = (assets: { path: string; bytes: Uint8Array }[]) =>
    buildPack({ corpus: corpusOf(), language: 'te', version: 1, assets });
  const emptyFiles = (count: number, name = (i: number) => `a/${i}`) =>
    Array.from({ length: count }, (_, i) => ({ path: name(i), bytes: new Uint8Array() }));

  test('has the same limits as the app', () => {
    assert.deepEqual(
      [MAX_MANIFEST_BYTES, MAX_PACK_FILES, MAX_ASSET_BYTES],
      [appLimits.MANIFEST_LIMIT, appLimits.FILES_LIMIT, appLimits.ASSETS_LIMIT],
    );
  });

  test('a pack with too many files fails, and the limit itself passes', () => {
    assert.equal(withAssets(emptyFiles(MAX_PACK_FILES)).manifest.files.length, MAX_PACK_FILES);
    assert.throws(() => withAssets(emptyFiles(MAX_PACK_FILES + 1)), /at most 4096/);
  });

  test('files of more than 64 MiB in total fail, and 64 MiB passes', () => {
    const half = Buffer.alloc(MAX_ASSET_BYTES / 2);
    const two = [
      { path: 'a', bytes: half },
      { path: 'b', bytes: half },
    ];
    assert.equal(withAssets(two).manifest.files.length, 2);
    assert.throws(
      () => withAssets([...two, { path: 'c', bytes: Buffer.from('x') }]),
      (e: unknown) => e instanceof PackError && /are 67108865 bytes/.test(e.message),
    );
  });

  test('a manifest of more than 2 MiB fails, also after a release override', () => {
    // 4,000 long paths: each file is inside the other limits.
    const long = (i: number) => `a/${'x'.repeat(500)}${i}`;
    assert.throws(() => withAssets(emptyFiles(4000, long)), /manifest .* at most 2097152/);
    const built = withAssets([]);
    assert.throws(
      () => recordOverrides([built], [`te-${'x'.repeat(MAX_MANIFEST_BYTES)}`]),
      /manifest .* at most 2097152/,
    );
  });

  test('refuses a version that is not a positive integer', () => {
    for (const v of [0, -1, 1.5, Number.NaN]) {
      assert.throws(() => build(corpusOf(), v), PackError);
    }
  });

  test('lists each extra file with its size and hash, sorted by path', () => {
    const font = Buffer.from('font');
    const clip = Buffer.from('clip');
    const built = buildPack({
      corpus: corpusOf(),
      language: 'te',
      version: 3,
      assets: [
        { path: 'fonts/a.woff2', bytes: font },
        { path: 'audio/a.opus', bytes: clip },
      ],
    });
    assert.deepEqual(built.manifest.files, [
      { path: 'audio/a.opus', byteLength: 4, sha256: hash(clip) },
      { path: 'fonts/a.woff2', byteLength: 4, sha256: hash(font) },
    ]);
    const out = tempFolder();
    writePack(out, built);
    assert.ok(readFileSync(join(out, 'te-core', '3', 'audio', 'a.opus')).equals(clip));
  });

  test('refuses a file path that leaves the folder or repeats', () => {
    const bytes = Buffer.from('x');
    for (const paths of [['../x'], ['/x'], ['a/../x'], ['pack.json'], ['a', 'a']]) {
      assert.throws(
        () =>
          buildPack({
            corpus: corpusOf(),
            language: 'te',
            version: 1,
            assets: paths.map((path) => ({ path, bytes })),
          }),
        PackError,
        paths.join(),
      );
    }
  });

  test('the attribution is the credit text of content/NOTICE.md', () => {
    const notice = readFileSync(join(repoRoot, 'content', 'NOTICE.md'), 'utf8');
    assert.ok(notice.includes(`> ${PACK_ATTRIBUTION}`));
  });

  test('the web app is new enough for minAppVersion', () => {
    const web = JSON.parse(readFileSync(join(repoRoot, 'apps/web/package.json'), 'utf8'));
    const order = new Intl.Collator('en', { numeric: true });
    assert.ok(order.compare(MIN_APP_VERSION, web.version) <= 0);
  });
});

describe('pack command', () => {
  const run = (...args: string[]) =>
    spawnSync(
      process.execPath,
      [join(repoRoot, 'packages/content-tools/src/pack/cli.ts'), ...args],
      {
        encoding: 'utf8',
      },
    );

  /** A fixture tree with an item that ships, so that the pack is not empty. */
  const setup = () => {
    const tree = validTree();
    rec(tree, FILES.bava).verification = agentChecked;
    rec(tree, FILES.bava).sources = [{ source: 'te-src-seed-relationships' }];
    const root = writeTree(tree);
    const out = join(tempFolder(), 'packs');
    const args = ['--root', root, '--out', out];
    const register = spawnSync(
      process.execPath,
      [join(repoRoot, 'packages/content-tools/src/pack/cli.ts'), ...args, '--bump', '--register'],
      { encoding: 'utf8' },
    );
    assert.equal(register.status, 0, register.stderr);
    // Keep the list but start the version tests with no version lock.
    writeFileSync(join(root, 'pack-version.json'), '{}');
    const manifest = () => JSON.parse(readFileSync(join(out, 'te-core', 'manifest.json'), 'utf8'));
    return { root, out, args, manifest };
  };

  /** Change a shipped field of te-bava. */
  const changeContent = (root: string): void => {
    const path = join(root, FILES.bava);
    const bava = JSON.parse(readFileSync(path, 'utf8')) as Json;
    bava.gloss_en = ['changed'];
    writeFileSync(path, JSON.stringify(bava));
  };

  test('--bump records version 1, and later builds give the same bytes', () => {
    const { root, out, args, manifest } = setup();
    const bump = run(...args, '--bump');
    assert.equal(bump.status, 0, bump.stderr);
    assert.equal(readLock(root)['te-core']?.version, 1);
    const read = () => [
      readFileSync(join(out, 'te-core', 'manifest.json'), 'utf8'),
      readFileSync(join(out, 'te-core', '1', 'pack.json'), 'utf8'),
    ];
    const files = read();
    assert.ok(manifest().itemCount > 0);
    const second = run(...args);
    assert.equal(second.status, 0, second.stderr);
    assert.deepEqual(read(), files);
    // Nothing changed, so a second bump keeps the number.
    assert.equal(run(...args, '--bump').status, 0);
    assert.equal(readLock(root)['te-core']?.version, 1);
  });

  test('refuses to build when a shipped ID is missing, including with --bump', () => {
    const { root, out, args } = setup();
    writeFileSync(join(root, 'shipped-ids.json'), '[]');
    const result = run(...args, '--bump');
    assert.equal(result.status, 1);
    assert.match(result.stderr, /shipped-ids.json does not list/);
    assert.ok(!existsSync(out));
    assert.deepEqual(readLock(root), {});
  });

  test('a missing shipped ID gives a hint, and a warning with --dev', () => {
    const { root, args } = setup();
    assert.equal(run(...args, '--bump').status, 0);
    writeFileSync(join(root, 'shipped-ids.json'), '[]');
    const strict = run(...args);
    assert.equal(strict.status, 1);
    assert.match(strict.stderr, /shipped-ids.json does not list.*--bump --register/s);
    const dev = run(...args, '--dev');
    assert.equal(dev.status, 0);
    assert.match(dev.stderr, /warning: shipped-ids.json does not list.*--bump --register/s);
  });

  /** The IDs that ship in the `setup` fixture. */
  const SHIPPED_BY_SETUP = [
    'te-bava',
    'te-kannu',
    'te-kannu-oblique',
    'te-kannu-plural',
    'te-kin-bava-w-eb',
  ];

  describe('--register', () => {
    const shippedOf = (root: string) =>
      JSON.parse(readFileSync(join(root, 'shipped-ids.json'), 'utf8')) as {
        id: string;
        first_pack: { packId: string; version: number };
      }[];

    test('is refused without --bump', () => {
      const { args, out } = setup();
      const result = run(...args, '--register');
      assert.equal(result.status, 2);
      assert.match(result.stderr, /Bad arguments/);
      assert.ok(!existsSync(out));
    });

    test('lists new IDs with the bumped version, and writes no pack', () => {
      const { root, out, args } = setup();
      writeFileSync(join(root, 'shipped-ids.json'), '[]');
      const result = run(...args, '--bump', '--register');
      assert.equal(result.status, 0, result.stderr);
      assert.equal(readLock(root)['te-core']?.version, 1);
      const shipped = shippedOf(root);
      assert.deepEqual(shipped.map((e) => e.id).sort(), SHIPPED_BY_SETUP);
      for (const e of shipped) assert.deepEqual(e.first_pack, { packId: 'te-core', version: 1 });
      assert.ok(!existsSync(out));
    });

    test('leaves an ID that is already listed as it is', () => {
      const { root, args } = setup();
      const old = { id: 'te-bava', first_pack: { packId: 'te-core', version: 7 } };
      writeFileSync(join(root, 'shipped-ids.json'), JSON.stringify([old]));
      assert.equal(run(...args, '--bump', '--register').status, 0);
      const shipped = shippedOf(root);
      assert.deepEqual(
        shipped.find((e) => e.id === 'te-bava'),
        old,
      );
      assert.equal(shipped.length, SHIPPED_BY_SETUP.length);
    });
  });

  test('changed contents fail without a new number, and --bump gives the next one', () => {
    const { root, out, args, manifest } = setup();
    assert.equal(run(...args, '--bump').status, 0);
    changeContent(root);
    const stale = run(...args);
    assert.equal(stale.status, 1);
    assert.match(stale.stderr, /changed since version 1.*--bump/);
    assert.equal(manifest().version, 1);
    const bump = run(...args, '--bump');
    assert.equal(bump.status, 0, bump.stderr);
    assert.equal(readLock(root)['te-core']?.version, 2);
    assert.equal(manifest().version, 2);
    // The old version folder is gone.
    assert.deepEqual(readdirSync(join(out, 'te-core')).sort(), ['2', 'manifest.json']);
    assert.equal(run(...args).status, 0);
  });

  test('a build with no entry fails and writes nothing', () => {
    const { out, args } = setup();
    const result = run(...args);
    assert.equal(result.status, 1);
    assert.match(result.stderr, /no entry for pack "te-core"/);
    assert.ok(!existsSync(out));
  });

  test('a bad version file fails', () => {
    const sha256 = 'a'.repeat(64);
    for (const text of [
      '{',
      '[]',
      JSON.stringify({ 'te-core': { version: 1.5, sha256 } }),
      JSON.stringify({ 'te-core': { version: 2 ** 53, sha256 } }),
      JSON.stringify({ 'te-core': { version: 1, sha256: 'x' } }),
      JSON.stringify({ 'te-core': { version: 1, sha256, alphaSha256: 'x' } }),
    ]) {
      const { root, args } = setup();
      writeFileSync(join(root, 'pack-version.json'), text);
      const result = run(...args);
      assert.equal(result.status, 1, text);
      assert.match(result.stderr, /pack-version\.json/);
    }
  });

  test('--dev warns and still gives exit code 0', () => {
    const { root, args, manifest } = setup();
    assert.equal(run(...args, '--bump').status, 0);
    changeContent(root);
    const stale = run(...args, '--dev');
    assert.equal(stale.status, 0);
    assert.match(stale.stderr, /warning: .*changed since version 1/);
    assert.equal(readLock(root)['te-core']?.version, 1);
    writeFileSync(join(root, FILES.bava), '{');
    const broken = run(...args, '--dev');
    assert.equal(broken.status, 0);
    assert.match(broken.stderr, /No pack built/);
    assert.equal(manifest().version, 1);
  });

  test('removes the folder of a pack that no longer exists', () => {
    const { out, args } = setup();
    mkdirSync(join(out, 'zz-core'), { recursive: true });
    mkdirSync(join(out, 'keep-me'), { recursive: true });
    assert.equal(run(...args, '--bump').status, 0);
    assert.deepEqual(readdirSync(out).sort(), ['keep-me', 'te-core']);
  });

  test('writes nothing for content with errors', () => {
    const { root, out, args } = setup();
    writeFileSync(join(root, FILES.bava), '{');
    const result = run(...args, '--bump');
    assert.equal(result.status, 1);
    assert.match(result.stderr, /No pack built/);
    assert.ok(!existsSync(out));
    assert.deepEqual(readLock(root), {});
  });

  test('fails when the content folder has no language', () => {
    const result = run('--root', tempFolder(), '--out', tempFolder());
    assert.equal(result.status, 1);
    assert.match(result.stderr, /no language/);
  });

  test('mode selection defaults to strict and rejects an unknown mode', () => {
    const { args, manifest } = setup();
    assert.equal(run(...args, '--bump').status, 0);
    assert.equal(manifest().mode, 'strict');
    const bad = run(...args, '--mode', 'beta');
    assert.equal(bad.status, 2);
    assert.match(bad.stderr, /unknown --mode 'beta': use strict or alpha/);
    const alpha = run(...args, '--mode', 'alpha');
    assert.equal(alpha.status, 0, alpha.stderr);
    assert.equal(manifest().mode, 'alpha');
  });

  test('release checks each prior language manifest and records only its override', () => {
    const tree = validTree();
    tree.set('hi/language.json', {
      schema_version: 1,
      type: 'language',
      id: 'hi',
      language: 'hi',
      bcp47: 'hi-IN',
      name_en: 'Hindi',
      script_code: 'Deva',
      canonical_romanization: 'iso15919',
    });
    const root = writeTree(tree);
    const out = join(tempFolder(), 'packs');
    const args = ['--root', root, '--out', out];
    const register = run(...args, '--bump', '--register');
    assert.equal(register.status, 0, register.stderr);
    assert.equal(run(...args).status, 0);
    const prior = (lang: string) => {
      const data = JSON.parse(readFileSync(join(out, `${lang}-core`, 'manifest.json'), 'utf8'));
      data.lessonIds = [`${lang}-lesson-missing`];
      const path = join(tempFolder(), `${lang}-previous.json`);
      writeFileSync(path, JSON.stringify(data));
      return path;
    };
    const te = prior('te');
    const hi = prior('hi');
    // One manifest of two: the other language would go unchecked.
    const partial = run(
      ...args,
      '--previous-manifest',
      te,
      '--override-lesson',
      'te-lesson-missing',
    );
    assert.equal(partial.status, 1);
    assert.match(partial.stderr, /no previous manifest for: hi-core/);
    const added = run(
      ...args,
      '--previous-manifest',
      te,
      '--new-pack',
      'hi-core',
      '--override-lesson',
      'te-lesson-missing',
    );
    assert.equal(added.status, 0, added.stderr);
    const releaseArgs = [...args, '--previous-manifest', te, '--previous-manifest', hi];
    const missing = run(...releaseArgs, '--override-lesson', 'hi-lesson-missing');
    assert.equal(missing.status, 1);
    assert.match(missing.stderr, /te-lesson-missing/);
    const approved = run(
      ...releaseArgs,
      '--override-lesson',
      'te-lesson-missing',
      '--override-lesson',
      'hi-lesson-missing',
    );
    assert.equal(approved.status, 0, approved.stderr);
    for (const lang of ['te', 'hi']) {
      const manifest = JSON.parse(readFileSync(join(out, `${lang}-core`, 'manifest.json'), 'utf8'));
      assert.deepEqual(manifest.leftOutOverride, [`${lang}-lesson-missing`]);
    }
    assert.equal(run(...args).status, 0);
  });

  test('a prior release prevents changing modes at the same version', () => {
    const { root, out, args } = setup();
    assert.equal(run(...args, '--bump').status, 0);
    const previous = join(tempFolder(), 'previous.json');
    writeFileSync(previous, readFileSync(join(out, 'te-core', 'manifest.json')));
    const same = run(...args, '--previous-manifest', previous);
    assert.equal(same.status, 0, same.stderr);
    const other = run(...args, '--mode', 'alpha', '--previous-manifest', previous);
    assert.equal(other.status, 1);
    assert.match(other.stderr, /version higher/);
    const advance = run(
      ...args,
      '--mode',
      'alpha',
      '--bump',
      '--advance',
      '--previous-manifest',
      previous,
    );
    assert.equal(advance.status, 0, advance.stderr);
    assert.equal(readLock(root)['te-core']?.version, 2);
  });

  test('exit code 2 for a bad argument', () => {
    for (const args of [
      ['--nope'],
      ['--out'],
      ['--version', '1'],
      ['--bump', '--dev'],
      ['--new-pack'],
      ['--mode', 'alpha', '--after-g3'],
      ['--mode', 'alpha', '--override-lesson', 'te-lesson-hello'],
    ]) {
      assert.equal(run(...args).status, 2, args.join(' '));
    }
  });

  test('the committed version file matches the committed content', () => {
    const result = run('--out', tempFolder());
    assert.equal(result.status, 0, result.stderr);
  });
});
