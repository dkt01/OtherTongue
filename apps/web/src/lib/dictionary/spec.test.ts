import { describe, expect, it } from 'vitest';
import * as lang from '@othertongue/lang-te/text';
import fixtures from './spec-fixtures.json';
import { buildIndex, search, type Lexeme } from './search';

// Copies of content/te lexemes, projected to the fields used by pack search.
const rows = fixtures as Lexeme[];
const index = buildIndex(rows, lang);
const hits = (query: string) => {
  const result = search(index, query, lang);
  expect(result.kind).toBe('hits');
  return result.kind === 'hits' ? result.hits : [];
};
const find = (query: string, id: string) => hits(query).find((hit) => hit.lexemeId === id);

describe('dictionary specification cases', () => {
  it.each([
    ['muppai', 'te-mupai', 1],
    ['mupai', 'te-mupai', 1],
    ['thirty', 'te-mupai', 1],
    ['ముపై', 'te-mupai', 1],
    ['amma.', 'te-amma', 1],
    ['tammudu', 'te-thammudu', 1],
    ['thamudu', 'te-thammudu', 4],
    ['tham', 'te-thammudu', 3],
    ['wanda', 'te-vanda', 4],
    ['తమ్ముడు', 'te-thammudu', 1],
    ['తమ్ము', 'te-thammudu', 3],
    ['కళ్ళు', 'te-kallu', 1],
    ['carman', 'te-carman', 1],
    ['mudu', 'te-moodu', 1],
  ])('%s finds %s at rank %i', (query, id, rank) => {
    expect(find(query, id)?.rank).toBe(rank);
  });

  it('orders exact English and loose results by the specified keys', () => {
    expect(
      hits('hundred')
        .slice(0, 2)
        .map((h) => [h.lexemeId, h.rank]),
    ).toEqual([
      ['te-nooru', 1],
      ['te-vanda', 1],
    ]);
    expect(
      hits('son')
        .filter((h) => ['te-koduku', 'te-thammudu'].includes(h.lexemeId))
        .map((h) => [h.lexemeId, h.rank]),
    ).toEqual([
      ['te-koduku', 1],
      ['te-thammudu', 2],
    ]);
    expect(
      hits('older brother')
        .slice(0, 2)
        .map((h) => [h.lexemeId, h.rank]),
    ).toEqual([
      ['te-anna', 1],
      ['te-annayya', 1],
    ]);
    expect(
      hits('brother older')
        .slice(0, 2)
        .map((h) => [h.lexemeId, h.rank]),
    ).toEqual([
      ['te-anna', 2],
      ['te-annayya', 2],
    ]);
    expect(
      hits('kalu')
        .slice(0, 2)
        .map((h) => [h.lexemeId, h.rank]),
    ).toEqual([
      ['te-kaalu', 1],
      ['te-kallu', 4],
    ]);
    expect(find('kalu', 'te-kallu')?.matched.formId).toBe('te-kallu-plural');
    expect(find('midu', 'te-moodu')).toBeUndefined();
  });

  it('preserves the field, form, gloss, apostrophe handling and deterministic order', () => {
    expect(find('mupai', 'te-mupai')?.matched.field).toBe('search_spellings');
    expect(find('ముపై', 'te-mupai')?.matched.field).toBe('search_spellings');
    expect(find('కళ్ళు', 'te-kallu')?.matched.formId).toBe('te-kallu-plural');
    expect(find('son', 'te-thammudu')?.matched).toMatchObject({ field: 'gloss_en' });
    expect(hits('mother’s brother')).toEqual(hits("mother's brother"));
    expect(find('mother’s brother', 'te-mamayya')?.rank).toBe(2);
    const reversed = buildIndex([...rows].reverse(), lang);
    for (const query of ['older brother', 'kalu', 'tham'])
      expect(search(reversed, query, lang)).toEqual(search(index, query, lang));
  });

  it('rejects digits, other scripts and mixed scripts', () => {
    for (const query of ['30', '౩౦', 'thirty 30'])
      expect(search(index, query, lang).kind).toBe('digits');
    expect(search(index, 'अम्मा', lang).kind).toBe('other-script');
    expect(search(index, 'ammaఅ', lang).kind).toBe('mixed');
    expect(search(index, 'k', lang).kind).toBe('hits');
    expect(search(index, 'A', lang)).toEqual(search(index, 'a', lang));
  });

  it('accepts a learned form and excludes akshara rows', () => {
    const withLetter = buildIndex(
      [...rows, { ...rows[0]!, id: 'letter', part_of_speech: 'akshara', gloss_en: ['letter'] }],
      lang,
    );
    expect(search(withLetter, 'letter', lang)).toMatchObject({ kind: 'hits', hits: [] });
    const result = search(withLetter, 'కళ్ళు', lang, {
      onlyLearned: true,
      learnedIds: new Set(['te-kallu-plural']),
    });
    expect(
      result.kind === 'hits' && result.hits.find((h) => h.lexemeId === 'te-kallu')?.learned,
    ).toBe(true);
  });

  it('shows words that start with a vowel letter, and no akshara', () => {
    const withLetter = buildIndex(
      [...rows, { ...rows[0]!, id: 'letter-a', part_of_speech: 'akshara', script: 'అ' }],
      lang,
    );
    const result = search(withLetter, 'అ', lang);
    const ids = result.kind === 'hits' ? result.hits.map((hit) => hit.lexemeId) : [];
    expect(ids).toContain('te-amma');
    expect(ids).not.toContain('letter-a');
  });

  it('uses a supplied script classifier for a different language', () => {
    const other = {
      ...lang,
      hasNativeScript: (s: string) => /[\u0900-\u097f]/u.test(s),
      normalizeTelugu: (s: string) => s.normalize('NFC').trim(),
    };
    const otherIndex = buildIndex(
      [{ ...rows[0]!, id: 'other', script: 'अम्मा', search_spellings: ['अममा'], forms: [] }],
      other,
    );
    expect(search(otherIndex, 'अममा', other)).toMatchObject({
      kind: 'hits',
      hits: [{ lexemeId: 'other', rank: 1, matched: { field: 'search_spellings' } }],
    });
    expect(search(otherIndex, 'अమ్మఅ', other).kind).toBe('other-script');
    expect(search(otherIndex, 'अamma', other).kind).toBe('mixed');
  });

  it('gives a loose prefix rank 5 when no normalized prefix matches', () => {
    const loose = buildIndex(
      [
        {
          ...rows[0]!,
          id: 'loose-prefix',
          romanization_casual: ['thammudu'],
          romanization_iso15919: 'thammudu',
          gloss_en: [],
          forms: [],
        },
      ],
      lang,
    );
    expect(search(loose, 'thamud', lang)).toMatchObject({
      kind: 'hits',
      hits: [{ lexemeId: 'loose-prefix', rank: 5 }],
    });
  });
});
