import { aksharas, normalizeTelugu } from '@othertongue/lang-te/text';
import { describe, expect, it } from 'vitest';
import { dictionary, entries, hasLearnedWord, type Word } from './data';
import {
  entryPath,
  markStart,
  notePath,
  readSaved,
  row,
  save,
  statusText,
  visitAt,
  PAGE_SIZE,
} from './view';
import type { Hit } from './search';

const word = (id: string, script: string, roman: string, gloss: string[], extra = {}): Word => ({
  id,
  script,
  romanization_casual: [roman],
  romanization_iso15919: roman,
  gloss_en: gloss,
  part_of_speech: 'noun',
  verification: 'native-verified',
  ...extra,
});
const PACK_ROWS = [
  { ...word('te-amma', 'అమ్మ', 'amma', ['mother']), type: 'lexeme' },
  { ...word('te-a', 'అ', 'a', ['short a'], { part_of_speech: 'akshara' }), type: 'lexeme' },
  { type: 'lesson', id: 'te-lesson-1' },
];
const kannu = word('te-kannu', 'కన్ను', 'kannu', ['eye'], {
  verification: 'agent-checked',
  search_spellings: ['kanu'],
  forms: [
    {
      id: 'te-kallu-plural',
      kind: 'plural',
      script: 'కళ్ళు',
      romanization_casual: ['kallu'],
      romanization_iso15919: 'kaḷḷu',
    },
  ],
});
const hit = (matched: Hit['matched']): Hit => ({
  lexemeId: 'x',
  rank: 1,
  learned: false,
  matched,
});

describe('dictionary words', () => {
  it('leaves out akshara lexemes and other records', () => {
    expect(entries(PACK_ROWS).map((w) => w.id)).toEqual(['te-amma']);
  });

  it.each([
    ['Telugu', 'అమ్మ'],
    ['romanized', 'amma'],
    ['English', 'mother'],
  ])('finds a word for a %s query', async (_kind, query) => {
    const { search } = await dictionary(entries(PACK_ROWS)).searcher();
    const result = search(query);
    expect(result.kind === 'hits' && result.hits.map((h) => h.lexemeId)).toEqual(['te-amma']);
  });

  it('shows no akshara for a vowel letter (ADR-0010 section 4, rule 13)', async () => {
    const { search } = await dictionary(entries(PACK_ROWS)).searcher();
    const result = search('అ');
    expect(result.kind === 'hits' && result.hits.map((h) => h.lexemeId)).toEqual(['te-amma']);
  });
});

describe('result rows', () => {
  it('shows the main form and the "Unverified" state', () => {
    expect(row(kannu, hit({ field: 'script', text: 'కన్ను' }))).toEqual({
      id: 'te-kannu',
      script: 'కన్ను',
      romanization: 'kannu',
      gloss: 'eye',
      unverified: true,
    });
  });

  it('never shows a search spelling', () => {
    const shown = row(kannu, hit({ field: 'search_spellings', text: 'kanu' }));
    expect(JSON.stringify(shown)).not.toContain('"kanu"');
  });

  it('shows the matched form', () => {
    const shown = row(kannu, hit({ field: 'script', text: 'కళ్ళు', formId: 'te-kallu-plural' }));
    expect(shown.form).toEqual({ label: 'the plural', script: 'కళ్ళు', romanization: 'kallu' });
  });

  it('adds the matched meaning only when it is not the main one (H17)', () => {
    const tammudu = word('te-tammudu', 'తమ్ముడు', 'tammudu', ['younger brother', 'son']);
    expect(row(tammudu, hit({ field: 'gloss_en', text: 'son' })).meaning).toBe('son');
    expect(row(tammudu, hit({ field: 'gloss_en', text: 'younger brother' })).meaning).toBe(
      undefined,
    );
  });
});

describe('status text', () => {
  const hits = (count: number) => ({
    kind: 'hits' as const,
    otherCount: 0,
    hits: Array.from({ length: count }, () => hit({ field: 'script', text: 'x' })),
  });

  it('gives the count, and the shown count of a long list', () => {
    expect(statusText(hits(1), PAGE_SIZE)).toBe('1 word.');
    expect(statusText(hits(7), PAGE_SIZE)).toBe('7 words.');
    expect(statusText(hits(60), PAGE_SIZE)).toBe('60 words. 50 shown.');
    expect(statusText(hits(60), 100)).toBe('60 words. 60 shown.');
  });

  it('says why there is no result', () => {
    expect(statusText(hits(0), PAGE_SIZE)).toContain('No words found.');
    expect(statusText({ kind: 'empty' }, PAGE_SIZE)).toBe('');
    for (const kind of ['digits', 'mixed', 'other-script'] as const) {
      expect(statusText({ kind }, PAGE_SIZE)).not.toBe('');
    }
  });
});

describe('the learned-words filter', () => {
  const found = (hits: number, otherCount: number) => ({
    kind: 'hits' as const,
    otherCount,
    hits: Array.from({ length: hits }, () => hit({ field: 'script', text: 'x' })),
  });
  const on = { onlyLearned: true, hasLearned: true };

  it('gives the number of words that the filter removed', () => {
    expect(statusText(found(7, 11), PAGE_SIZE, on)).toBe(
      '7 words. 11 more words match that you have not learned.',
    );
    expect(statusText(found(1, 1), PAGE_SIZE, on)).toBe(
      '1 word. 1 more word matches that you have not learned.',
    );
    expect(statusText(found(0, 2), PAGE_SIZE, on)).toBe(
      'No learned words found. 2 words match that you have not learned.',
    );
  });

  it('says that no word is learned yet', () => {
    expect(statusText(found(0, 3), PAGE_SIZE, { onlyLearned: true, hasLearned: false })).toBe(
      'You have not learned words yet. 3 words match.',
    );
  });

  it('says "no words found" when the filter removed nothing, and with the filter off', () => {
    expect(statusText(found(0, 0), PAGE_SIZE, on)).toContain('No words found.');
    expect(statusText(found(0, 0), PAGE_SIZE, { onlyLearned: true, hasLearned: false })).toContain(
      'No words found.',
    );
    // With the filter off, the count of removed words is not shown.
    expect(statusText(found(2, 5), PAGE_SIZE, { onlyLearned: false, hasLearned: true })).toBe(
      '2 words.',
    );
  });

  it('marks a learned row', () => {
    expect(row(kannu, { ...hit({ field: 'script', text: 'కన్ను' }), learned: true }).learned).toBe(
      true,
    );
    expect(row(kannu, hit({ field: 'script', text: 'కన్ను' }))).not.toHaveProperty('learned');
  });

  it('filters by the learned IDs, with a form card counting for its lexeme', async () => {
    const { search } = await dictionary([kannu, ...entries(PACK_ROWS)]).searcher();
    const learnedIds = new Set(['te-kallu-plural']);
    const ids = (onlyLearned: boolean) => {
      const result = search('kannu', { onlyLearned, learnedIds });
      return result.kind === 'hits' && [result.hits.map((h) => h.lexemeId), result.otherCount];
    };
    expect(ids(true)).toEqual([['te-kannu'], 0]);
    const none = search('amma', { onlyLearned: true, learnedIds });
    expect(none.kind === 'hits' && [none.hits.length, none.otherCount]).toEqual([0, 1]);
    expect(hasLearnedWord(new Map([[kannu.id, kannu]]), new Set(['te-kallu-plural']))).toBe(true);
    expect(hasLearnedWord(new Map([[kannu.id, kannu]]), new Set(['te-unknown']))).toBe(false);
  });

  it('never lists an akshara, with the filter on or off, also with a card for it', async () => {
    const words = entries(PACK_ROWS);
    expect(hasLearnedWord(new Map(words.map((w) => [w.id, w])), new Set(['te-a']))).toBe(false);
    const { search } = await dictionary(words).searcher();
    for (const onlyLearned of [true, false]) {
      const result = search('short a', { onlyLearned, learnedIds: new Set(['te-a']) });
      expect(result.kind === 'hits' && result.hits).toEqual([]);
      const vowel = search('అ', { onlyLearned, learnedIds: new Set(['te-a', 'te-amma']) });
      expect(vowel.kind === 'hits' && vowel.hits.map((h) => h.lexemeId)).toEqual(['te-amma']);
      expect(vowel.kind === 'hits' && vowel.otherCount).toBe(0);
    }
  });
});

describe('marked aksharas', () => {
  const mark = (script: string, query: string) =>
    markStart(script, query, normalizeTelugu, aksharas);

  it('marks whole aksharas only', () => {
    expect(mark('తమ్ముడు', 'తమ్ము')).toEqual(['తమ్ము', 'డు']);
    expect(mark('తమ్ముడు', 'తమ్')).toEqual(['తమ్ము', 'డు']);
    expect(mark('కాలు', 'క')).toEqual(['కా', 'లు']);
  });

  it('marks nothing for another start or a Latin query', () => {
    expect(mark('కాలు', 'లు')).toBeNull();
    expect(mark('కాలు', 'kaa')).toBeNull();
    expect(mark('కాలు', '')).toBeNull();
  });
});

describe('history and paths', () => {
  it('keeps the query in history.state, with the other marks', () => {
    history.replaceState({ otFromResults: true }, '');
    save({ query: 'amma', shown: 100, opened: 'te-amma' });
    expect(history.state.otFromResults).toBe(true);
    expect(readSaved(history.state)).toEqual({ query: 'amma', shown: 100, opened: 'te-amma' });
    expect(location.search).toBe('');
  });

  it('starts empty with no saved state', () => {
    expect(readSaved(null)).toEqual({ query: '', shown: PAGE_SIZE });
  });

  const entryId = (path: string) => visitAt(path, 'load').entryId;
  const cultureId = (path: string) => visitAt(path, 'load').culture;

  it('reads the word of an entry path', () => {
    expect(entryId(entryPath('te-amma'))).toBe('te-amma');
    expect(entryId('/dictionary/te-amma/')).toBe('te-amma');
    expect(entryId('/dictionary')).toBeNull();
    expect(entryId('/dictionary/category/numbers')).toBeNull();
    expect(entryId('/dictionary/TE-amma')).toBeNull();
  });

  // docs/specs/festivals.md section 8, rule 1: the fixed path comes before the path of a word.
  it('reads the view "Culture notes" before the path of a word', () => {
    expect(cultureId('/dictionary/culture')).toBe('');
    expect(cultureId('/dictionary/culture/')).toBe('');
    expect(cultureId(notePath('sankranti'))).toBe('sankranti');
    expect(cultureId(`${notePath('sankranti')}/`)).toBe('sankranti');
    expect(notePath('sankranti')).toBe('/dictionary/culture/sankranti');
    expect(entryId('/dictionary/culture')).toBeNull();
    expect(entryId(notePath('sankranti'))).toBeNull();
    // A word ID that starts with the name of the view, or has it, is a word.
    for (const word of ['cultures', 'te-culture', 'culture-1']) {
      expect(cultureId(`/dictionary/${word}`)).toBeUndefined();
      expect(entryId(`/dictionary/${word}`)).toBe(word);
    }
    // A path with more parts, or with a character that no ID has, is not a note.
    for (const other of ['/dictionary', '/dictionary/culture/a/b', '/dictionary/culture/A']) {
      expect(cultureId(other)).toBeUndefined();
      expect(entryId(other)).toBeNull();
    }
  });

  it('says what a path shows', () => {
    expect(visitAt('/dictionary', 'load')).toEqual({
      entryId: null,
      culture: undefined,
      how: 'load',
    });
    expect(visitAt('/dictionary/te-amma', 'open')).toEqual({
      entryId: 'te-amma',
      culture: undefined,
      how: 'open',
    });
    expect(visitAt('/dictionary/culture', 'link')).toEqual({
      entryId: null,
      culture: '',
      how: 'link',
    });
    expect(visitAt('/dictionary/culture/ugadi', 'history')).toEqual({
      entryId: null,
      culture: 'ugadi',
      how: 'history',
    });
  });
});
