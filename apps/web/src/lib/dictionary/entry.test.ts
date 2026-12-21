import { describe, expect, it } from 'vitest';
import { aliasesIn, dictionary, entries, examplesIn, resolve, type Word } from './data';
import { entryView, facts, formKind, regions, unverified } from './entry';

const clip = { url: '/packs/te-core/1/a.mp3', synthetic: true };
const ROWS = [
  {
    type: 'lexeme',
    id: 'te-nooru',
    script: 'నూరు',
    romanization_casual: ['nooru', 'nuru'],
    romanization_iso15919: 'nūru',
    accepted_spellings: ['నూర్'],
    gloss_en: ['one hundred', 'hundred'],
    part_of_speech: 'numeral',
    register: 'neutral',
    regions: ['telangana', 'mars'],
    region_notes: 'Said everywhere.',
    verification: 'agent-checked',
    examples: ['te-ex-1', 'te-ex-1', 'te-ex-gone'],
    synonyms: ['te-vanda', 'te-nooru', 'te-letter', 'te-gone'],
    clip,
    forms: [
      {
        id: 'te-noota',
        kind: 'oblique',
        script: 'నూట',
        romanization_casual: ['noota'],
        romanization_iso15919: 'nūṭa',
        gloss_en: ['a hundred and'],
        register: 'formal',
      },
      {
        id: 'te-nootu',
        kind: 'odd',
        script: 'నూటు',
        romanization_casual: ['nootu'],
        romanization_iso15919: 'nūṭu',
        register: 'neutral',
        clip,
      },
    ],
  },
  {
    type: 'lexeme',
    id: 'te-vanda',
    script: 'వంద',
    romanization_casual: ['vanda'],
    romanization_iso15919: 'vanda',
    gloss_en: ['one hundred'],
    part_of_speech: 'numeral',
  },
  {
    type: 'lexeme',
    id: 'te-letter',
    script: 'అ',
    romanization_casual: ['a'],
    romanization_iso15919: 'a',
    part_of_speech: 'akshara',
  },
  {
    type: 'example',
    id: 'te-ex-1',
    script: 'నూరు రూపాయలు',
    romanization_casual: ['nooru roopaayalu'],
    romanization_iso15919: 'nūru rūpāyalu',
    translation_en: 'One hundred rupees',
    literal_en: 'hundred rupees',
    verification: 'agent-checked',
  },
  { type: 'alias', id: 'te-old', superseded_by: 'te-vanda' },
  { type: 'alias', id: 'te-lost', superseded_by: 'te-missing' },
];
const dict = () =>
  dictionary(entries(ROWS), { examples: examplesIn(ROWS), aliases: aliasesIn(ROWS) });
const nooru = () => dict().words.get('te-nooru') as Word;

describe('the entry model', () => {
  it('collects the pack rows, with no akshara in the words', () => {
    const d = dict();
    expect([...d.words.keys()]).toEqual(['te-nooru', 'te-vanda']);
    expect([...d.examples.keys()]).toEqual(['te-ex-1']);
    expect(d.aliases.get('te-old')).toBe('te-vanda');
  });

  it('opens a word, and sends an alias or a form ID to its lexeme', () => {
    const d = dict();
    expect(resolve(d, 'te-nooru').kind).toBe('word');
    expect(resolve(d, 'te-old')).toEqual({ kind: 'redirect', id: 'te-vanda' });
    expect(resolve(d, 'te-noota')).toEqual({ kind: 'redirect', id: 'te-nooru' });
  });

  it('sends an alias of a form ID to the lexeme of that form', () => {
    const d = dictionary(entries(ROWS), {
      aliases: [
        ['te-old-form', 'te-noota'],
        ['te-old-example', 'te-ex-1'],
      ],
      examples: examplesIn(ROWS),
    });
    expect(resolve(d, 'te-old-form')).toEqual({ kind: 'redirect', id: 'te-nooru' });
    expect(resolve(d, 'te-old-example').kind).toBe('missing');
  });

  it('says "missing" for an akshara, an unknown ID and an alias with no target', () => {
    const d = dict();
    for (const id of ['te-letter', 'te-gone', 'te-lost'])
      expect(resolve(d, id).kind).toBe('missing');
  });

  it('labels what it knows, and leaves out what it does not know', () => {
    expect(facts(nooru())).toBe('Number · Neutral');
    expect(facts({ ...nooru(), part_of_speech: 'akshara', register: 'odd' })).toBe('');
    expect(regions(nooru())).toBe('Telangana');
    expect(formKind('vocative')).toBe('Calling the person');
    expect(formKind('odd')).toBe('Form');
    expect(formKind(undefined)).toBe('Form');
  });

  it('builds the page: meanings, other spellings and the unverified state', () => {
    const view = entryView(dict(), nooru());
    expect(view.romanization).toBe('nooru');
    expect(view.meanings).toEqual(['one hundred', 'hundred']);
    expect(view.also).toEqual([
      { text: 'nuru', script: false },
      { text: 'నూర్', script: true },
    ]);
    expect(view.regionNotes).toBe('Said everywhere.');
    expect(view.iso).toBe('nūru');
    expect(view.hasClip).toBe(true);
    expect(unverified(nooru())).toBe(true);
    expect(unverified({ verification: 'native-verified' })).toBe(false);
  });

  it('keeps forms in stored order, with the register only if it differs', () => {
    const { forms } = entryView(dict(), nooru());
    expect(forms.map((f) => [f.kind, f.meaning, f.register, !!f.clip])).toEqual([
      ['Before a noun or an ending', 'a hundred and', 'Formal', false],
      ['Form', '', '', true],
    ]);
  });

  it('lists examples that the pack has once, and synonyms that are words', () => {
    const view = entryView(dict(), nooru());
    expect(view.examples).toEqual([
      {
        id: 'te-ex-1',
        script: 'నూరు రూపాయలు',
        romanization: 'nooru roopaayalu',
        translation: 'One hundred rupees',
        literal: 'hundred rupees',
        unverified: true,
      },
    ]);
    expect(view.synonyms).toEqual([
      { id: 'te-vanda', script: 'వంద', romanization: 'vanda', gloss: 'one hundred' },
    ]);
  });

  it('has no clip flag for a page with no clip', () => {
    const d = dict();
    expect(entryView(d, d.words.get('te-vanda')!).hasClip).toBe(false);
  });
});
