import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { resolveSource } from '../src/resolve-source.ts';
import { validateContent } from '../src/validate.ts';
import { language, reusedTree, schemaDir, validTree } from './helpers.ts';
import type { Json } from './helpers.ts';

const parent = {
  schema_version: 1,
  type: 'source',
  id: 'te-src-test-work',
  language: 'te',
  source_type: 'website',
  title: 'Example Work',
  url: 'https://example.org/',
  accessed: '2026-12-01',
  author: 'Example Press',
  licence: 'CC-BY-4.0',
  byline: 'Example Contributor',
};

const child = {
  schema_version: 1,
  type: 'source',
  id: 'te-src-test-page',
  language: 'te',
  source_type: 'news',
  title: 'Example Page',
  url: 'https://example.org/page',
  accessed: '2026-12-02',
  part_of: parent.id,
};

const LEXEME_FILE = 'te/lexemes/te-kannu.json';
const CITATION_FIELD = 'sources[0].source';

function check(childFields: Json = {}, parentFields: Json = {}, citedId = child.id) {
  const tree = validTree();
  tree.set(`te/sources/${parent.id}.json`, { ...parent, ...parentFields });
  tree.set(`te/sources/${child.id}.json`, { ...child, ...childFields });
  tree.set('en/language.json', {
    ...language,
    id: 'en',
    language: 'en',
    bcp47: 'en',
    name_en: 'English',
    script_code: 'Latn',
  });
  tree.set('en/sources/en-src-test-work.json', {
    ...parent,
    id: 'en-src-test-work',
    language: 'en',
  });
  const lexeme = tree.get(LEXEME_FILE) as Json;
  lexeme.sources = [{ source: citedId }];
  return validateContent({ root: reusedTree(tree), schemaDir });
}

describe('source parents (ADR-0008 Amendment 4)', () => {
  it('accepts a same-language top-level parent and a byline on a news source (V1, V2, V5)', () => {
    assert.deepEqual(check({ byline: 'Example Writer' }).errors, []);
  });

  it('rejects missing, wrong-type and cross-language parents (V1)', () => {
    for (const [id, problem] of [
      ['te-src-absent', /does not exist/],
      ['te-kannu', /needs a source/],
      ['en-src-test-work', /must be te/],
    ] as const) {
      const { errors } = check({ part_of: id });
      assert.equal(errors.length, 1);
      assert.equal(errors[0]?.field, 'part_of');
      assert.match(errors[0]?.problem ?? '', problem);
    }
  });

  it('rejects chains, cycles and self-links (V2)', () => {
    for (const [childFields, parentFields] of [
      [{}, { part_of: 'te-src-seed-body-parts' }],
      [{}, { part_of: child.id }],
      [{ part_of: child.id }, {}],
    ]) {
      const { errors } = check(childFields, parentFields);
      const error = errors.find((e) => e.id === child.id && e.field === 'part_of');
      assert.match(error?.problem ?? '', /must not have part_of/);
    }
  });

  it('accepts citations to children and standalone sources (V3)', () => {
    assert.deepEqual(check().errors, []);
    assert.deepEqual(check({}, {}, 'te-src-seed-body-parts').errors, []);
  });

  it('rejects a citation to a source with children (V3)', () => {
    const { errors } = check({}, {}, parent.id);
    assert.equal(errors.length, 1);
    assert.equal(errors[0]?.file, LEXEME_FILE);
    assert.equal(errors[0]?.field, CITATION_FIELD);
    assert.match(errors[0]?.problem ?? '', /cite a child source/);
  });

  it('does not check the citations of a superseded lexeme (V3, frozen record)', () => {
    const tree = validTree();
    tree.set(`te/sources/${parent.id}.json`, parent);
    tree.set(`te/sources/${child.id}.json`, child);
    const lexeme = tree.get(LEXEME_FILE) as Json;
    lexeme.sources = [{ source: parent.id }];
    const citationErrors = () =>
      validateContent({ root: reusedTree(tree), schemaDir }).errors.filter(
        (e) => e.file === LEXEME_FILE && e.field === CITATION_FIELD,
      );
    assert.equal(citationErrors().length, 1);
    lexeme.superseded_by = 'te-bava';
    assert.deepEqual(citationErrors(), []);
  });

  it('only warns when both licences are specified and differ (V4)', () => {
    const licenceWarnings = (result: ReturnType<typeof check>) =>
      result.warnings.filter((w) => w.field === 'licence');
    assert.deepEqual(licenceWarnings(check()), []);
    assert.deepEqual(licenceWarnings(check({ licence: parent.licence })), []);
    assert.deepEqual(
      licenceWarnings(check({ licence: 'public-domain' }, { licence: undefined })),
      [],
    );
    const overridden = check({ licence: 'public-domain' });
    assert.deepEqual(overridden.errors, []);
    assert.deepEqual(
      licenceWarnings(overridden).map((w) => w.id),
      [child.id],
    );
  });

  it('rejects bylines on native-speaker, social and forum sources (V5)', () => {
    for (const source_type of ['native-speaker', 'social', 'forum']) {
      const { errors } = check(
        { source_type, url: null, byline: 'Example Writer' },
        { author: undefined },
      );
      assert.deepEqual(
        errors.map((e) => [e.id, e.field]),
        [[child.id, 'byline']],
      );
    }
  });

  it('checks the author after inheritance on native-speaker and social sources (V6)', () => {
    for (const source_type of ['native-speaker', 'social']) {
      const childFields = { source_type, url: null };
      assert.deepEqual(check(childFields, { author: undefined }).errors, []);
      const { errors } = check(childFields);
      assert.deepEqual(
        errors.map((e) => [e.id, e.field]),
        [[child.id, 'author']],
      );
      assert.ok(errors[0]?.problem.includes(`parent source "${parent.id}"`));
    }
  });
});

describe('resolveSource', () => {
  it('inherits only author and licence and leaves the stored child intact', () => {
    const sources = new Map([[parent.id, parent]]);
    assert.deepEqual(resolveSource(child, sources), {
      record: { ...child, author: parent.author, licence: parent.licence },
      parent,
    });
    assert.equal('author' in child, false);
    assert.equal('licence' in child, false);
  });

  it('keeps explicit child values and returns standalone sources as they are', () => {
    const sources = new Map([[parent.id, parent]]);
    const own = {
      ...child,
      author: 'Example Journal',
      licence: 'public-domain',
      byline: 'A. Writer',
    };
    assert.deepEqual(resolveSource(own, sources), { record: own, parent });
    assert.equal(resolveSource(parent, sources).record, parent);
  });

  it('does not inherit from a cross-language parent', () => {
    const sources = new Map([[parent.id, { ...parent, language: 'en' }]]);
    const result = resolveSource(child, sources);
    assert.equal(result.parent, undefined);
    assert.equal(result.record, child);
  });

  it('does not inherit from a parent that has part_of', () => {
    const sources = new Map([[parent.id, { ...parent, part_of: 'te-src-test-root' }]]);
    const result = resolveSource(child, sources);
    assert.equal(result.parent, undefined);
    assert.equal(result.record, child);
  });
});
