import { describe, expect, it } from 'vitest';
import * as lang from '@othertongue/lang-te/text';
import { buildIndex, search, serializeIndex, type Lexeme } from './search';

const row = (overrides: Partial<Lexeme> = {}): Lexeme => ({
  id: 'brother',
  script: 'తమ్ముడు',
  romanization_casual: ['tammudu'],
  romanization_iso15919: 'tammuḍu',
  search_spellings: ['thammudoo', 'తమ్ముఁడు'],
  gloss_en: ['younger brother', 'brother of a person'],
  part_of_speech: 'noun',
  ...overrides,
});
const rows = [
  row(),
  row({ id: 'letter', part_of_speech: 'akshara', gloss_en: ['letter'] }),
  row({
    id: 'number',
    script: 'మూడు',
    romanization_casual: ['mudu'],
    romanization_iso15919: 'mūḍu',
    search_spellings: [],
    gloss_en: ['three'],
  }),
];
const index = buildIndex(rows, lang);
const hits = (q: string) => {
  const result = search(index, q, lang);
  return result.kind === 'hits' ? result.hits : [];
};

describe('dictionary search', () => {
  it('prefers a whole English word over an earlier prefix within a gloss', () => {
    const entries = buildIndex([row({ gloss_en: ['brotherhood and brother'] })], lang);
    expect(search(entries, 'brother', lang)).toMatchObject({
      kind: 'hits',
      hits: [{ rank: 2, matched: { field: 'gloss_en' } }],
    });
  });
  it('matches script, romanization, search spellings and English', () => {
    for (const q of ['తమ్ముడు', 'tammudu', 'thammudoo', 'తమ్ముఁడు', 'younger brother'])
      expect(hits(q)[0]?.lexemeId).toBe('brother');
    expect(hits('thamudu')[0]?.rank).toBe(4);
    expect(hits('younger')[0]?.rank).toBe(2);
    expect(hits('letter')).toEqual([]);
  });
  it('rejects digit queries before other script checks', () => {
    for (const q of ['30', '౩౦', 'three 3', '३'])
      expect(search(index, q, lang)).toEqual({ kind: 'digits' });
    expect(hits('three')[0]?.lexemeId).toBe('number');
    expect(search(index, 'क', lang).kind).toBe('other-script');
    expect(search(index, 'తa', lang).kind).toBe('mixed');
    expect(search(index, ' ', lang).kind).toBe('empty');
  });
  it('searches from the first letter, with no difference of case', () => {
    expect(hits('t').map((h) => [h.lexemeId, h.rank])).toEqual([
      ['number', 3],
      ['brother', 3],
    ]);
    expect(search(index, 'T', lang)).toEqual(search(index, 't', lang));
    expect(hits('త')[0]?.lexemeId).toBe('brother');
  });

  it('gives the empty state for a query with no letter', () => {
    for (const q of ['-', "'", '()', '~', '\u0c3e', ''])
      expect(search(index, q, lang)).toEqual({ kind: 'empty' });
  });

  it('counts the other matches of one letter with only learned words', () => {
    const result = search(index, 't', lang, {
      onlyLearned: true,
      learnedIds: new Set(['brother']),
    });
    expect(result).toMatchObject({ otherCount: 1, hits: [{ lexemeId: 'brother' }] });
  });

  it('matches forms and survives serialization', () => {
    const withForm = buildIndex(
      [
        row({
          forms: [
            {
              id: 'plural',
              script: 'తమ్ముళ్లు',
              romanization_casual: ['tammullu'],
              romanization_iso15919: 'tammuḷḷu',
              gloss_en: ['brothers'],
            },
          ],
        }),
      ],
      lang,
    );
    const restored = JSON.parse(JSON.stringify(serializeIndex(withForm))) as typeof withForm;
    expect(search(restored, 'brothers', lang)).toEqual(search(withForm, 'brothers', lang));
    const result = search(restored, 'brothers', lang);
    expect(result.kind === 'hits' && result.hits[0]?.matched.formId).toBe('plural');
  });

  it('maps form learning to its lexeme and counts filtered matches', () => {
    const entries = buildIndex(
      [
        row({
          id: 'first',
          gloss_en: ['brother'],
          forms: [
            {
              id: 'form',
              script: 'అన్న',
              romanization_casual: ['anna'],
              romanization_iso15919: 'anna',
            },
          ],
        }),
        row({ id: 'second', gloss_en: ['brother'] }),
      ],
      lang,
    );
    const result = search(entries, 'brother', lang, {
      onlyLearned: true,
      learnedIds: new Set(['form']),
    });
    expect(result.kind).toBe('hits');
    if (result.kind === 'hits') {
      expect(result.otherCount).toBe(1);
      expect(result.hits.map((hit) => [hit.lexemeId, hit.learned])).toEqual([['first', true]]);
    }
  });

  it('ranks exact, whole English words, prefix, and loose matches', () => {
    const entries = buildIndex(
      [
        row({
          id: 'exact',
          romanization_casual: ['kala'],
          romanization_iso15919: 'kala',
          gloss_en: ['x'],
        }),
        row({
          id: 'loose',
          romanization_casual: ['khalla'],
          romanization_iso15919: 'khalla',
          gloss_en: ['x'],
        }),
        row({
          id: 'english',
          romanization_casual: ['zzz'],
          romanization_iso15919: 'zzz',
          gloss_en: ['the kala word'],
        }),
        row({
          id: 'prefix',
          romanization_casual: ['kalamu'],
          romanization_iso15919: 'kalamu',
          gloss_en: ['x'],
        }),
      ],
      lang,
    );
    const result = search(entries, 'kala', lang);
    expect(result.kind === 'hits' && result.hits.map((h) => [h.lexemeId, h.rank])).toEqual([
      ['exact', 1],
      ['english', 2],
      ['prefix', 3],
      ['loose', 4],
    ]);
  });
});
