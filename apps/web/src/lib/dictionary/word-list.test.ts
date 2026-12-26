import { describe, expect, it } from 'vitest';
import { wordList, type Listed } from './word-list';

const word = (id: string, romanization: string, more: Partial<Listed> = {}): Listed => ({
  id,
  script: 'పదం',
  romanization_casual: [romanization],
  part_of_speech: 'noun',
  ...more,
});
const list = (words: Listed[], learned: string[] = [], onlyLearned = false) =>
  wordList(words, new Set(learned), onlyLearned);
/** `letter: id id` for each group. */
const shape = (result: ReturnType<typeof list>) =>
  result.groups.map((g) => `${g.letter}: ${g.words.map((w) => w.word.id).join(' ')}`);

describe('word list', () => {
  it('orders phrases word by word, and a hyphen counts as a space', () => {
    const words = [
      word('naaluka', 'naaluka'),
      word('vaddu', 'naaku vaddu'),
      word('peru', 'naa peru'),
    ];
    expect(shape(list(words))).toEqual(['N: peru vaddu naaluka']);
    expect(shape(list([word('b', 'naab'), word('a', 'naa-zz')]))).toEqual(['N: a b']);
  });

  it('ignores a mark, an apostrophe and a digit at the start, and puts "Other" last', () => {
    const words = [
      word('number', '30'),
      word('rupees', '30 rojulu'),
      word('amma', "'amma"),
      word('dabbu', 'ḍabbu'),
      word('zebra', 'Zebra'),
    ];
    expect(shape(list(words))).toEqual([
      'A: amma',
      'D: dabbu',
      'R: rupees',
      'Z: zebra',
      'Other: number',
    ]);
  });

  it('puts equal romanizations together, in the order of the ID', () => {
    const words = [word('b', 'paalu'), word('c', 'paata'), word('a', 'Pālu'), word('B', 'palu')];
    expect(shape(list(words))).toEqual(['P: b c B a']);
    expect(shape(list([word('b', 'kalu'), word('x', 'kaluva'), word('a', 'kalu')]))).toEqual([
      'K: a b x',
    ]);
  });

  it('takes the main display form only', () => {
    const words = [
      { ...word('eight', 'yenimidhi'), romanization_casual: ['yenimidhi', 'enimidi'] },
    ];
    expect(shape(list(words))).toEqual(['Y: eight']);
  });

  it('gives the same list for each order of the input', () => {
    const words = [word('b', 'amma'), word('a', 'amma'), word('c', '30'), word('d', 'bava')];
    expect(list([...words].reverse())).toEqual(list(words));
  });

  it('has no digit entry and no akshara, also with a card for them', () => {
    const words = [
      word('te-digit-1', 'okati', { script: '౧' }),
      word('te-ten', 'padhi', { script: '10' }),
      word('te-okati', 'okati', { script: 'ఒకటి' }),
      word('mixed', 'padakondu', { script: '౧౧వ' }),
      word('te-akshara-a', 'a', { part_of_speech: 'akshara', script: 'అ' }),
    ];
    for (const onlyLearned of [false, true]) {
      const result = list(
        words,
        words.map((w) => w.id),
        onlyLearned,
      );
      expect(shape(result)).toEqual(['O: te-okati', 'P: mixed']);
      expect(result.count).toBe(2);
      expect(result.learnedDigit).toBe(true);
    }
    expect(list(words, ['te-okati']).learnedDigit).toBe(false);
  });

  it('has only learned words with the filter on, and a form card counts for its lexeme', () => {
    const words = [
      word('te-kallu', 'kannu', { forms: [{ id: 'te-kallu-plural' }] }),
      word('te-amma', 'amma'),
    ];
    const result = list(words, ['te-kallu-plural', 'not-in-the-pack'], true);
    expect(shape(result)).toEqual(['K: te-kallu']);
    expect(result.count).toBe(1);
    expect(result.groups[0]!.words[0]!.learned).toBe(true);
  });

  it('has each entry with the filter off, and says which are learned', () => {
    const words = [word('b', 'bava'), word('a', 'amma')];
    const result = list(words, ['b']);
    expect(result.groups.flatMap((g) => g.words.map((w) => [w.word.id, w.learned]))).toEqual([
      ['a', false],
      ['b', true],
    ]);
  });

  it('gives no group and no count for no word', () => {
    expect(list([word('a', 'amma')], [], true)).toEqual({
      groups: [],
      count: 0,
      learnedDigit: false,
    });
  });
});
