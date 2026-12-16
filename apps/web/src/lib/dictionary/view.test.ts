import { aksharas, normalizeTelugu } from '@othertongue/lang-te/text';
import { describe, expect, it } from 'vitest';
import { dictionary, entries, type Word } from './data';
import { entryId, entryPath, markStart, readSaved, row, save, statusText, PAGE_SIZE } from './view';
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
    for (const kind of ['digits', 'short', 'mixed', 'other-script'] as const) {
      expect(statusText({ kind }, PAGE_SIZE)).not.toBe('');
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

  it('reads the word of an entry path', () => {
    expect(entryId(entryPath('te-amma'))).toBe('te-amma');
    expect(entryId('/dictionary')).toBeNull();
    expect(entryId('/dictionary/category/numbers')).toBeNull();
  });
});
