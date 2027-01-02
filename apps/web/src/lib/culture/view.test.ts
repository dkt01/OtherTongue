import { describe, expect, it } from 'vitest';
import { aliasesIn, dictionary, entries, examplesIn } from '../dictionary/data';
import * as entry from '../dictionary/entry';
import { cultureOf } from './data';
import {
  aboutOther,
  AUDIO_FAILED,
  backLabel,
  DECORATIONS_OFF,
  LIST_INTRO,
  listRows,
  NAME_UNVERIFIED,
  NO_AUDIO,
  NOTE_UNVERIFIED,
  noteView,
  ofDayId,
  otherLook,
  unverified,
  type Device,
} from './view';

describe('the texts that a culture note shares with a dictionary entry', () => {
  it('has the same audio texts', () => {
    expect(NO_AUDIO).toBe(entry.NO_AUDIO);
    expect(AUDIO_FAILED).toBe(entry.AUDIO_FAILED);
  });

  it('has the same rule for an item that no native speaker checked', () => {
    const items = [
      { verification: 'agent-checked' },
      { verification: 'native-verified' },
      { verification: 'a-later-state' },
      { verification: '' },
      {},
    ];
    expect(items.map(unverified)).toEqual(items.map(entry.unverified));
    expect(items.map(unverified)).toEqual([true, false, false, false, false]);
  });
});

const clip = { url: '/packs/te-core/1/a.mp3', synthetic: true };
const lexeme = (id: string, script: string, roman: string, gloss: string, extra = {}) => ({
  type: 'lexeme',
  id,
  script,
  romanization_casual: [roman, `${roman}-2`],
  romanization_iso15919: roman,
  gloss_en: [gloss, 'another meaning'],
  part_of_speech: 'noun',
  verification: 'native-verified',
  ...extra,
});
const example = (id: string, script: string, roman: string, english: string, extra = {}) => ({
  type: 'example',
  id,
  script,
  romanization_casual: [roman],
  romanization_iso15919: roman,
  translation_en: english,
  verification: 'native-verified',
  ...extra,
});
const festival = (id: string, nameEn: string, extra = {}) => ({
  type: 'festival',
  id,
  name_en: nameEn,
  name: `te-name-${id}`,
  decoration: false,
  state: 'native-verified',
  summary_en: `About ${nameEn}.`,
  when_en: 'In spring',
  culture_note: `te-note-${id}`,
  greetings: [],
  dates: [],
  ...extra,
});
const note = (id: string, text: string, items: string[] = []) => ({
  type: 'note',
  id: `te-note-${id}`,
  text_en: text,
  items,
});

function build(rows: object[]) {
  return dictionary(entries(rows), {
    examples: examplesIn(rows),
    aliases: aliasesIn(rows),
    rows,
  });
}

const HARVEST = [
  lexeme('te-name-harvest', 'పంట పండుగ', 'panta panduga', 'harvest festival'),
  lexeme('te-kite', 'గాలిపటం', 'gaalipatam', 'kite', { verification: 'agent-checked' }),
  lexeme('te-letter', 'అ', 'a', 'short a', { part_of_speech: 'akshara' }),
  example('te-ex-wish', 'పండుగ శుభాకాంక్షలు', 'panduga shubhaakaankshalu', 'Festival wishes', {
    clip,
  }),
  example('te-ex-plain', 'శుభం', 'shubham', 'Good things', { verification: 'agent-checked' }),
  festival('harvest', 'Harvest Days', {
    skin: 'harvest',
    decoration: true,
    look_en: 'The app shows a kite.',
    greetings: ['te-ex-wish', 'te-ex-gone', 'te-ex-plain', 'te-ex-wish'],
  }),
  note('harvest', 'First paragraph.\n\nSecond paragraph.\n', [
    'te-kite',
    'te-gone',
    'te-letter',
    'te-kite',
    'te-name-harvest',
  ]),
];
const device = (skins: string[], decorations = true): Device => ({
  hasSkin: (skin) => !!skin && skins.includes(skin),
  decorations,
});

describe('the festivals of a pack', () => {
  it('has each festival with its note, and no festival without a note', () => {
    const rows = [...HARVEST, festival('lost', 'Lost Day'), note('alone', 'No festival.')];
    const culture = cultureOf(build(rows));
    expect([...culture.festivals.keys()]).toEqual(['harvest']);
    expect(culture.notes.get('harvest')?.id).toBe('te-note-harvest');
  });

  it('builds once for one dictionary', () => {
    const d = build(HARVEST);
    expect(cultureOf(d)).toBe(cultureOf(d));
  });
});

describe('the list of culture notes', () => {
  const dates = (start: string, end: string, certainty = 'fixed') => ({
    dates: [{ start, end, certainty }],
  });
  const rows = [
    festival('zeta', 'zeta Day'),
    festival('later', 'Later Day', dates('2027-09-01', '2027-09-02')),
    festival('on-b', 'Beta Day', dates('2027-03-10', '2027-03-12', 'expected')),
    festival('alpha', 'Alpha Day', dates('2026-01-01', '2026-01-01')),
    festival('soon', 'Soon Day', {
      dates: [
        { start: '2027-01-01', end: '2027-01-01', certainty: 'fixed' },
        { start: '2027-04-01', end: '2027-04-01', certainty: 'official' },
        { start: '2028-04-01', end: '2028-04-01', certainty: 'official' },
      ],
    }),
    festival('on-a', 'Alpha Feast', dates('2027-03-11', '2027-03-11')),
    festival('odd', 'Odd Day', dates('2027-03-11', '2027-03-20', 'a-later-kind')),
  ].flatMap((row) => [row, note(row.id, 'Text.')]);
  const ids = (ofDay?: string) => listRows(build(rows), '2027-03-11', ofDay).map((row) => row.id);

  it('has the festivals that are on, then the later ones by start, then the others by name', () => {
    expect(ids()).toEqual(['on-a', 'on-b', 'soon', 'later', 'alpha', 'odd', 'zeta']);
  });

  it('has the festival of the day first, when a caller gives it', () => {
    expect(ids('on-b')).toEqual(['on-b', 'on-a', 'soon', 'later', 'alpha', 'odd', 'zeta']);
    // A festival that is not on does not move.
    expect(ids('zeta')).toEqual(ids());
  });

  it('tags a festival that is on: "Today", or "About now" for an expected row', () => {
    const tags = Object.fromEntries(
      listRows(build(rows), '2027-03-11').map((row) => [row.id, row.tag]),
    );
    expect(tags).toEqual({
      'on-a': 'Today',
      'on-b': 'About now',
      soon: '',
      later: '',
      alpha: '',
      odd: '',
      zeta: '',
    });
  });

  it('gives the lines of a row, with the name from the lexeme', () => {
    expect(listRows(build(HARVEST), '2027-03-11')).toEqual([
      {
        id: 'harvest',
        nameEn: 'Harvest Days',
        script: 'పంట పండుగ',
        romanization: 'panta panduga',
        summary: 'About Harvest Days.',
        when: 'In spring',
        tag: '',
        unverified: false,
      },
    ]);
  });

  it('marks a row whose note or name has no check, and shows a row with no name lexeme', () => {
    const draft = [
      festival('draft', 'Draft Day', { state: 'agent-checked' }),
      note('draft', 'Text.'),
      festival('name', 'Name Day'),
      note('name', 'Text.'),
      lexeme('te-name-name', 'పేరు', 'peru', 'name', { verification: 'agent-checked' }),
    ];
    const [first, second] = listRows(build(draft), '2027-03-11');
    expect(first).toMatchObject({ id: 'draft', script: '', romanization: '', unverified: true });
    expect(second).toMatchObject({ id: 'name', script: 'పేరు', unverified: true });
  });

  it('is empty with no festival', () => {
    expect(listRows(build([lexeme('te-a', 'అమ్మ', 'amma', 'mother')]), '2027-03-11')).toEqual([]);
  });

  it('names the language in the text above the list', () => {
    expect(LIST_INTRO).toContain('Telugu families');
  });
});

describe('the page of a culture note', () => {
  const DAY = '2027-03-11';
  const view = (skins: string[], decorations = true, rows = HARVEST) =>
    noteView(build(rows), 'harvest', device(skins, decorations), DAY)!;

  it('has the name, the paragraphs, the greetings and the words that the pack has', () => {
    const page = view(['harvest']);
    expect(page).toMatchObject({
      id: 'harvest',
      nameEn: 'Harvest Days',
      script: 'పంట పండుగ',
      romanization: 'panta panduga',
      when: 'In spring',
      unverified: '',
      paragraphs: ['First paragraph.', 'Second paragraph.'],
      hasClip: true,
    });
    // Each greeting once, in order. An example that the pack does not have is absent.
    expect(page.greetings).toEqual([
      {
        id: 'te-ex-wish',
        script: 'పండుగ శుభాకాంక్షలు',
        romanization: 'panduga shubhaakaankshalu',
        translation: 'Festival wishes',
        unverified: false,
        clip,
      },
      {
        id: 'te-ex-plain',
        script: 'శుభం',
        romanization: 'shubham',
        translation: 'Good things',
        unverified: true,
      },
    ]);
    // Each word once, in order. No akshara and no word that the pack does not have.
    expect(page.words).toEqual([
      {
        id: 'te-kite',
        script: 'గాలిపటం',
        romanization: 'gaalipatam',
        gloss: 'kite',
        unverified: true,
      },
      {
        id: 'te-name-harvest',
        script: 'పంట పండుగ',
        romanization: 'panta panduga',
        gloss: 'harvest festival',
        unverified: false,
      },
    ]);
  });

  it('says why the app looks different, and has the drawing, with the skin and the setting on', () => {
    const page = view(['harvest']);
    expect(page.why).toEqual({ text: 'The app shows a kite.', off: false });
    expect(page.drawing).toBe('harvest');
  });

  it('has the fixed text and no drawing with the setting off', () => {
    const page = view(['harvest'], false);
    expect(page.why).toEqual({ text: DECORATIONS_OFF, off: true });
    expect(page.drawing).toBeNull();
  });

  it('has no such part and no drawing with a skin that the app does not have', () => {
    for (const decorations of [true, false]) {
      const page = view(['another'], decorations);
      expect(page.why).toBeNull();
      expect(page.drawing).toBeNull();
    }
  });

  it('has no such part for a festival that the pack does not decorate', () => {
    const rows = HARVEST.map((row) =>
      row.type === 'festival' ? { ...row, decoration: false } : row,
    );
    expect(view(['harvest'], true, rows).why).toBeNull();
    expect(view(['harvest'], true, rows).drawing).toBeNull();
  });

  it('has no greeting and no clip for a festival with none', () => {
    const rows = HARVEST.map((row) => (row.type === 'festival' ? { ...row, greetings: [] } : row));
    const page = view([], true, rows);
    expect(page.greetings).toEqual([]);
    expect(page.hasClip).toBe(false);
  });

  it('says which part has no check', () => {
    const draft = HARVEST.map((row) =>
      row.type === 'festival' ? { ...row, state: 'agent-checked' } : row,
    );
    expect(view([], true, draft).unverified).toBe(NOTE_UNVERIFIED);
    const name = HARVEST.map((row) =>
      row.id === 'te-name-harvest' ? { ...row, verification: 'agent-checked' } : row,
    );
    expect(view([], true, name).unverified).toBe(NAME_UNVERIFIED);
  });

  it('gives null for an ID that the read layer does not return', () => {
    const d = build([...HARVEST, festival('lost', 'Lost Day')]);
    expect(noteView(d, 'lost', device([]), DAY)).toBeNull();
    expect(noteView(d, 'te-kite', device([]), DAY)).toBeNull();
    expect(noteView(d, 'unknown', device([]), DAY)).toBeNull();
  });
});

// Spec section 6, rule 4, and section 8, rules 2 and 4: 2 festivals on one day.
describe('a day with 2 festivals', () => {
  const on = (start: string, end: string) => ({ dates: [{ start, end, certainty: 'fixed' }] });
  const skin = (name: string, order: number) => ({
    skin: name,
    decoration: true,
    list_order: order,
    look_en: `The look of ${name}.`,
  });
  // "Long Days" has a row of 3 days, and "Short Day" has a row of 1 day in it.
  const rows = [
    festival('long', 'Long Days', { ...skin('long', 1), ...on('2027-03-10', '2027-03-12') }),
    note('long', 'Text.'),
    festival('short', 'Short Day', { ...skin('short', 2), ...on('2027-03-11', '2027-03-11') }),
    note('short', 'Text.'),
    festival('plain', 'A Plain Day', on('2027-03-11', '2027-03-11')),
    note('plain', 'Text.'),
  ];
  const BOTH = device(['long', 'short']);
  const why = (id: string, day: string, with_ = BOTH, list = rows) =>
    noteView(build(list), id, with_, day)!.why;

  it('gives the festival of the day: the shorter row, then the lower list order', () => {
    expect(ofDayId(build(rows), '2027-03-10', BOTH)).toBe('long');
    expect(ofDayId(build(rows), '2027-03-11', BOTH)).toBe('short');
    expect(ofDayId(build(rows), '2027-03-13', BOTH)).toBeUndefined();
    const same = rows.map((row) =>
      row.id === 'long' ? { ...row, ...on('2027-03-11', '2027-03-11') } : row,
    );
    expect(ofDayId(build(same), '2027-03-11', BOTH)).toBe('long');
    // A festival with no skin in the app, and the setting off.
    expect(ofDayId(build(rows), '2027-03-11', device(['long']))).toBe('long');
    expect(ofDayId(build(rows), '2027-03-11', device(['long', 'short'], false))).toBeUndefined();
  });

  it('has the festival of the day first in the list, then the other festivals that are on', () => {
    const d = build(rows);
    const ids = (day: string) => listRows(d, day, ofDayId(d, day, BOTH)).map((row) => row.id);
    // By name: "A Plain Day", "Long Days", "Short Day". The festival of the day goes first.
    expect(ids('2027-03-11')).toEqual(['short', 'plain', 'long']);
    expect(ids('2027-03-10')).toEqual(['long', 'plain', 'short']);
  });

  it('names the festival of the day in the note of the other festival that is on', () => {
    expect(why('long', '2027-03-11')).toEqual({
      text: 'The app shows the festival look of Short Day now.',
      off: false,
      other: { id: 'short', nameEn: 'Short Day' },
    });
    expect(otherLook('Short Day')).toBe('The app shows the festival look of Short Day now.');
    expect(aboutOther('Short Day')).toBe('About Short Day');
  });

  it('has the text of the record in the note of the festival of the day', () => {
    expect(why('short', '2027-03-11')).toEqual({ text: 'The look of short.', off: false });
    expect(why('long', '2027-03-10')).toEqual({ text: 'The look of long.', off: false });
  });

  it('has the text of the record on a day when the festival is not on', () => {
    // "Long Days" is the festival of the day, and "Short Day" is not on.
    expect(why('short', '2027-03-10')).toEqual({ text: 'The look of short.', off: false });
    expect(why('long', '2027-03-20')).toEqual({ text: 'The look of long.', off: false });
  });

  it('has only the text "off" with the setting off', () => {
    expect(why('long', '2027-03-11', device(['long', 'short'], false))).toEqual({
      text: DECORATIONS_OFF,
      off: true,
    });
  });

  it('has no such part in the note of a festival with no decoration', () => {
    expect(why('plain', '2027-03-11')).toBeNull();
  });

  it('keeps the drawing of its own festival in each case', () => {
    expect(noteView(build(rows), 'long', BOTH, '2027-03-11')!.drawing).toBe('long');
  });
});

describe('the way back of a note', () => {
  it('names the page that opened the note', () => {
    expect(backLabel('list')).toBe('Back to culture notes');
    expect(backLabel('word')).toBe('Back');
    expect(backLabel('note')).toBe('Back');
    expect(backLabel('learn')).toBe('Back to Learn');
    expect(backLabel('script')).toBe('Back to Script');
    for (const none of [undefined, null, true, 'unknown', 'constructor', 'toString'])
      expect(backLabel(none)).toBe('Back to culture notes');
  });
});
