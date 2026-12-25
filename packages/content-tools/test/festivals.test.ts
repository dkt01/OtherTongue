/**
 * The festival record: each error and warning of the festival spec, sections 3, 4 and 7
 * (ADR-0008 Amendment 5). `festival-base.test.ts` has the rules against a base commit and the
 * festival report. `pack-festivals.test.ts` has the pack rows.
 */
import assert from 'node:assert/strict';
import { describe, test } from 'node:test';
import { dayNumber, localDate } from '../src/check-festivals.ts';
import { formatReady } from '../src/ready.ts';
import { AKKA, AMMA, NANNA, verified } from './course.ts';
import {
  addDecorate,
  expected,
  FEST,
  fixed,
  GREETING,
  HARVEST,
  HARVEST_NOTE,
  note,
  noteOnly,
  official,
  ORDER,
  QUIET,
  runFestivals,
  setState,
} from './festival-helpers.ts';
import { assertSome, language, rec } from './helpers.ts';
import type { Json, Tree } from './helpers.ts';

const harvest = (tree: Tree) => rec(tree, FEST.harvest);
const quiet = (tree: Tree) => rec(tree, FEST.quiet);

/** The errors after `edit` changed the `decorate` festival. */
const withHarvest = (edit: (festival: Json, tree: Tree) => void, today?: string) =>
  runFestivals((tree) => edit(harvest(tree), tree), today);

/** Exactly one error, and it matches. */
function assertOnly(errorLines: string[], pattern: RegExp): void {
  assert.equal(errorLines.length, 1, errorLines.join('\n'));
  assert.match(errorLines[0] ?? '', pattern);
}

describe('festival record: the valid tree', () => {
  test('a decorate festival and a note-only festival give no error and no warning', () => {
    const { errorLines, warningLines, summary } = runFestivals();
    assert.deepEqual(errorLines, []);
    assert.deepEqual(warningLines, []);
    assert.equal(summary.byType.festival, 2);
  });

  test('the summary counts a festival as an entry with a state', () => {
    const plain = runFestivals((tree) => {
      tree.delete(FEST.harvest);
      tree.delete(FEST.quiet);
    });
    const { summary } = runFestivals();
    assert.equal(summary.entries, plain.summary.entries + 2);
  });
});

describe('festival record: files, IDs and fields (spec section 3)', () => {
  test('a festival ID starts with the language code and "fest-"', () => {
    const { errorLines } = runFestivals((tree) => {
      addDecorate(tree, 'te-harvest', { skin: 'b', list_order: 2 });
    });
    assertOnly(errorLines, /te-harvest: id: a festival ID must start with "te-fest-"/);
  });

  test('a lexeme ID does not start with the festival prefix', () => {
    const { errorLines } = runFestivals((tree) => {
      const copy = { ...rec(tree, FEST.name), id: 'te-fest-word', script: 'అన్న అక్క' };
      tree.set('te/lexemes/te-fest-word.json', {
        ...copy,
        romanization_iso15919: 'anna akka',
        romanization_casual: ['anna akka'],
        part_of_speech: 'phrase',
        verification: verified(['script', 'meaning', 'register', 'romanization'], ['te-fest-word']),
      });
    });
    assertSome(errorLines, /te-fest-word: id: a lexeme ID must not start with "te-fest-"/);
  });

  test('a festival file is in the folder festivals', () => {
    const { errorLines } = runFestivals((tree) => {
      tree.set('te/notes/te-fest-harvest.json', harvest(tree));
      tree.delete(FEST.harvest);
    });
    assertSome(errorLines, /type: a file in notes\/ must have type "note"/);
  });

  test('the schema is closed: an unknown field and superseded_by are errors', () => {
    for (const field of ['superseded_by', 'second_name', 'audio']) {
      const { errorLines } = withHarvest((festival) => (festival[field] = 'te-fest-other'));
      assertOnly(errorLines, new RegExp(`${field}: unknown field`));
    }
  });

  test('each required field is required', () => {
    const required = [
      'revision',
      'name_en',
      'name',
      'kind',
      'summary_en',
      'when_en',
      'culture_note',
      'greetings',
      'dates',
      'verification',
    ];
    const { errorLines } = withHarvest((festival) => {
      for (const field of required) delete festival[field];
    });
    for (const field of required) {
      assertSome(errorLines, new RegExp(`${HARVEST}: ${field}: missing required field`));
    }
  });

  test('the English texts have a length limit', () => {
    const limits: [string, number][] = [
      ['name_en', 40],
      ['summary_en', 60],
      ['when_en', 40],
      ['notice_en', 200],
      ['look_en', 200],
    ];
    const withTexts = (text: (max: number) => string) =>
      withHarvest((festival) => {
        for (const [field, max] of limits) festival[field] = text(max);
      }).errorLines;
    assert.deepEqual(
      withTexts((max) => 'x'.repeat(max)),
      [],
    );
    const long = withTexts((max) => 'x'.repeat(max + 1));
    const empty = withTexts(() => '');
    assert.equal(long.length, limits.length, long.join('\n'));
    assert.equal(empty.length, limits.length, empty.join('\n'));
    for (const [field, max] of limits) {
      assertSome(long, new RegExp(`${field}: must NOT have more than ${max} characters`));
      assertSome(empty, new RegExp(`${field}: must NOT have fewer than 1 characters`));
    }
  });

  test('kind is decorate or note-only', () => {
    const { errorLines } = withHarvest((festival) => (festival.kind = 'fast'));
    assertSome(errorLines, /kind: value is not allowed; expected one of: decorate, note-only/);
  });

  test('a decorate festival needs skin, list_order, notice_en and look_en', () => {
    for (const field of ['skin', 'list_order', 'notice_en', 'look_en']) {
      const { errorLines } = withHarvest((festival) => delete festival[field]);
      assertOnly(errorLines, new RegExp(`${HARVEST}: ${field}: missing required field`));
    }
  });

  test('a note-only festival has no skin, list_order, notice_en or look_en', () => {
    const values: Json = { skin: 'quiet', list_order: 9, notice_en: 'A text.', look_en: 'A text.' };
    for (const [field, value] of Object.entries(values)) {
      const { errorLines } = runFestivals((tree) => (quiet(tree)[field] = value));
      assertOnly(errorLines, new RegExp(`${QUIET}: ${field}: the field is not allowed`));
    }
  });

  test('skin matches its pattern', () => {
    for (const skin of ['Harvest day', '', 'x'.repeat(33)]) {
      const { errorLines } = withHarvest((festival) => (festival.skin = skin));
      assertOnly(errorLines, /skin: value does not match the pattern \^\[a-z0-9-\]\{1,32\}\$/);
    }
  });

  test('list_order is an integer from 1 to 999', () => {
    for (const value of [1, 999]) {
      assert.deepEqual(withHarvest((festival) => (festival.list_order = value)).errorLines, []);
    }
    for (const value of [0, 1000, 1.5, '1']) {
      const { errorLines } = withHarvest((festival) => (festival.list_order = value));
      assertOnly(errorLines, /te-fest-harvest: list_order: /);
    }
  });

  test('2 festivals of one language cannot have the same skin, list_order or culture_note', () => {
    const second = (extra: Json) => (tree: Tree) => void addDecorate(tree, 'te-fest-second', extra);
    assert.deepEqual(runFestivals(second({ skin: 'second', list_order: 2 })).errorLines, []);
    // Amendment 5, row F9: a note is the culture note of one festival.
    assertOnly(
      runFestivals(second({ skin: 'second', list_order: 2, culture_note: HARVEST_NOTE }))
        .errorLines,
      /te-fest-second: culture_note: "te-note-fest-harvest" is also the culture_note of "te-fest-harvest"; 2 festivals of one language cannot have the same culture_note/,
    );
    assertOnly(
      runFestivals(second({ skin: 'harvest', list_order: 2 })).errorLines,
      /te-fest-second: skin: "harvest" is also the skin of "te-fest-harvest"/,
    );
    assertOnly(
      runFestivals(second({ skin: 'second', list_order: 1 })).errorLines,
      /te-fest-second: list_order: 1 is also the list_order of "te-fest-harvest"/,
    );
  });

  test('greetings holds 0 to 2 example IDs, each once', () => {
    assert.deepEqual(withHarvest((festival) => (festival.greetings = [])).errorLines, []);
    assertOnly(
      withHarvest((festival) => (festival.greetings = [GREETING, GREETING])).errorLines,
      /greetings: must NOT have duplicate items/,
    );
    assertSome(
      withHarvest((festival) => (festival.greetings = [GREETING, 'te-ex-b', 'te-ex-c'])).errorLines,
      /greetings: must NOT have more than 2 items/,
    );
  });

  test('a festival has one name: a list of names is an error', () => {
    const { errorLines } = withHarvest((festival) => (festival.name = [AMMA, NANNA]));
    assertSome(errorLines, /name: must be of type string/);
  });
});

describe('festival record: refs (spec section 3, rule 7)', () => {
  test('name is a lexeme of the language that is not superseded', () => {
    assertOnly(
      withHarvest((festival) => (festival.name = 'te-none')).errorLines,
      /name: "te-none" does not exist/,
    );
    assertOnly(
      withHarvest((festival) => (festival.name = GREETING)).errorLines,
      /name: "te-ex-greeting" is a example; this field needs a lexeme/,
    );
    const { errorLines } = runFestivals((tree) => {
      Object.assign(rec(tree, FEST.name), {
        forms: [
          {
            id: 'te-amma-plural',
            kind: 'plural',
            script: 'అమ్మలు',
            romanization_iso15919: 'ammalu',
            romanization_casual: ['ammalu'],
          },
        ],
        verification: verified(
          ['script', 'meaning', 'register', 'romanization', 'forms'],
          [AMMA, 'te-amma-plural'],
        ),
      });
      harvest(tree).name = 'te-amma-plural';
    });
    assertOnly(
      errorLines,
      /name: "te-amma-plural" is a form of "te-amma"; this field needs a lexeme/,
    );
  });

  test('a superseded name is an error', () => {
    const { errorLines } = runFestivals((tree) => {
      // NANNA is the name of the note-only festival, and no lesson of the course needs it here.
      tree.set('te/lexemes/te-old-name.json', {
        ...rec(tree, FEST.word),
        id: 'te-old-name',
        script: 'అక్కా',
        romanization_iso15919: 'akkā',
        romanization_casual: ['akkaa'],
        superseded_by: AKKA,
        verification: verified(['script', 'meaning', 'register', 'romanization'], ['te-old-name']),
      });
      quiet(tree).name = 'te-old-name';
    });
    assertSome(errorLines, /te-fest-quiet: name: "te-old-name" is superseded by "te-akka"/);
  });

  test('culture_note is a note, and each greeting is an example', () => {
    assertOnly(
      withHarvest((festival) => (festival.culture_note = AMMA)).errorLines,
      /culture_note: "te-amma" is a lexeme; this field needs a note/,
    );
    assertOnly(
      withHarvest((festival) => (festival.culture_note = 'te-note-none')).errorLines,
      /culture_note: "te-note-none" does not exist/,
    );
    assertOnly(
      withHarvest((festival) => (festival.greetings = [AMMA])).errorLines,
      /greetings\[0\]: "te-amma" is a lexeme; this field needs a example/,
    );
    assertOnly(
      withHarvest((festival) => (festival.greetings = [GREETING, 'te-ex-none'])).errorLines,
      /greetings\[1\]: "te-ex-none" does not exist/,
    );
  });

  test('a ref names a record of the language of the festival', () => {
    const { errorLines } = runFestivals((tree) => {
      tree.set('hi/language.json', {
        ...language,
        id: 'hi',
        language: 'hi',
        bcp47: 'hi-IN',
        name_en: 'Hindi',
        script_code: 'Deva',
      });
      tree.set('hi/notes/hi-note-day.json', {
        ...note('hi-note-day', 'It is a day.'),
        language: 'hi',
      });
      harvest(tree).culture_note = 'hi-note-day';
    });
    assertSome(errorLines, /culture_note: "hi-note-day" is a hi record; it must be te/);
  });
});

describe('festival record: English text (spec section 3, rules 5 and 6)', () => {
  const fields = ['name_en', 'summary_en', 'when_en', 'notice_en', 'look_en'];

  test('an English text has no Telugu character', () => {
    const { errorLines } = withHarvest((festival) => {
      for (const field of fields) festival[field] = 'A day అ';
    });
    assert.equal(errorLines.length, fields.length, errorLines.join('\n'));
    for (const field of fields) {
      assertSome(errorLines, new RegExp(`${field}: has Telugu characters`));
    }
  });

  test('an English text has no { and no }', () => {
    const { errorLines } = withHarvest((festival) => {
      for (const field of fields) festival[field] = field === 'when_en' ? 'A day}' : 'A {name} day';
    });
    assert.equal(errorLines.length, fields.length, errorLines.join('\n'));
    for (const field of fields) {
      assertSome(errorLines, new RegExp(`${field}: has a "\\{" or a "\\}"`));
    }
  });

  test('a Latin-letter Telugu word that no linked item has is a warning', () => {
    const { errorLines, warningLines } = withHarvest((festival) => {
      for (const field of fields) festival[field] = 'The anna day';
    });
    assert.deepEqual(errorLines, []);
    assert.equal(warningLines.length, fields.length, warningLines.join('\n'));
    for (const field of fields) {
      assertSome(warningLines, new RegExp(`${field}: "anna" looks like a Telugu word`));
    }
    // A word with an ISO 15919 mark, also if no lexeme has it.
    const marked = withHarvest((festival) => (festival.summary_en = 'The saṅkrānti day'));
    assertSome(marked.warningLines, /summary_en: "saṅkrānti" looks like a Telugu word/);
  });

  test('the name lexeme, the items of the note and the greetings are the linked items', () => {
    // amma: the name. akka: an item of the note. nanna: a word of the greeting.
    const { errorLines, warningLines } = withHarvest(
      (festival) => (festival.summary_en = 'Amma, akka and nanna'),
    );
    assert.deepEqual(errorLines, []);
    assert.deepEqual(warningLines, []);
  });

  test('notice_en and look_en do not have the word "Happy"', () => {
    const both = withHarvest((festival) => {
      festival.notice_en = 'Happy harvest day.';
      festival.look_en = 'It is a happy day.';
    }).errorLines;
    assert.equal(both.length, 2, both.join('\n'));
    assertSome(both, /notice_en: has the word "Happy"/);
    assertSome(both, /look_en: has the word "Happy"/);
    // Any case is the word. A word that only holds the letters is not the word.
    const one = withHarvest((festival) => {
      festival.notice_en = 'Unhappy days end.';
      festival.look_en = 'HAPPY day';
    }).errorLines;
    assertOnly(one, /look_en: has the word "Happy"/);
  });

  test('"Happy" is allowed in the other texts and in a greeting', () => {
    const { errorLines } = runFestivals((tree) => {
      harvest(tree).summary_en = 'A happy harvest festival';
      rec(tree, FEST.greeting).translation_en = 'Happy harvest day';
    });
    assert.deepEqual(errorLines, []);
  });
});

describe('festival record: the culture note (spec section 3, rule 3)', () => {
  const withText = (text: string) =>
    runFestivals((tree) => (rec(tree, FEST.harvestNote).text_en = text));

  test('a culture note has 1 to 3 paragraphs', () => {
    assert.deepEqual(withText('One.').errorLines, []);
    assert.deepEqual(withText('One.\nTwo.\nThree.').errorLines, []);
    assertOnly(
      withText('One.\nTwo.\nThree.\nFour.').errorLines,
      /te-note-fest-harvest: text_en: is the culture note of "te-fest-harvest" and has 4 paragraphs; a culture note has 1 to 3/,
    );
  });

  test('an empty paragraph is an error', () => {
    for (const text of ['One.\n\nTwo.', '\nOne.', 'One.\n', 'One.\n \nTwo.']) {
      assertOnly(
        withText(text).errorLines,
        /te-note-fest-harvest: text_en: is the culture note of "te-fest-harvest" and has an empty paragraph/,
      );
    }
  });

  test('the rule is only for the note of a festival', () => {
    const { errorLines } = runFestivals((tree) => {
      tree.set('te/notes/te-note-long.json', note('te-note-long', 'One.\nTwo.\nThree.\nFour.'));
    });
    assert.deepEqual(errorLines, []);
  });
});

describe('festival record: verification (spec section 3, rules 8 and 11)', () => {
  test('a native-verified festival needs coverage of the aspect festival', () => {
    const { errorLines } = withHarvest(
      (festival) => (festival.verification = verified(['drawing'])),
    );
    assertOnly(errorLines, /native-verified needs coverage of festival, and no evidence covers it/);
  });

  test('a native-verified decorate festival also needs coverage of the aspect drawing', () => {
    const { errorLines } = withHarvest(
      (festival) => (festival.verification = verified(['festival'])),
    );
    assertOnly(errorLines, /native-verified needs coverage of drawing, and no evidence covers it/);
  });

  test('a note-only festival needs no coverage of drawing', () => {
    const { errorLines } = runFestivals(
      (tree) => (quiet(tree).verification = verified(['festival'])),
    );
    assert.deepEqual(errorLines, []);
  });

  test('an unknown aspect is an error', () => {
    const { errorLines } = withHarvest(
      (festival) => (festival.verification = verified(['festival', 'drawing', 'dates'])),
    );
    assertSome(errorLines, /verification\.evidence\[0\]\.covers\[2\]: value is not allowed/);
  });

  test('a festival with full evidence is in the ready list, and its state does not change', () => {
    const { ready, errorLines } = withHarvest((festival) => setState(festival, 'agent-checked'));
    assert.deepEqual(errorLines, []);
    assert.deepEqual(
      ready.filter((item) => item.type === 'festival'),
      [{ id: HARVEST, type: 'festival', state: 'agent-checked' }],
    );
    assert.match(formatReady(ready), /te-fest-harvest \(festival, agent-checked\)/);
  });

  test('an open question keeps a festival out of the ready list', () => {
    const { ready, errorLines } = withHarvest((festival) => {
      setState(festival, 'agent-checked');
      festival.questions = ['pending-main-days'];
    });
    assert.deepEqual(errorLines, []);
    assert.deepEqual(
      ready.filter((item) => item.type === 'festival'),
      [],
    );
  });

  test('a festival ID is not in shipped-ids.json', () => {
    const { errorLines } = runFestivals((tree) => {
      tree.set('shipped-ids.json', [
        { id: HARVEST, first_pack: { packId: 'te-core', version: 1 } },
      ] as unknown as Json);
    });
    assertSome(
      errorLines,
      /shipped-ids\.json: te-fest-harvest: id: the file must not list a festival ID/,
    );
  });

  test('a tag and a source of a festival record must exist', () => {
    assertOnly(
      withHarvest((festival) => (festival.tags = ['none'])).errorLines,
      /tags\[0\]: tag "none" is not in tags\.json/,
    );
    assertOnly(
      withHarvest((festival) => (festival.sources = [{ source: 'te-src-none' }])).errorLines,
      /sources\[0\]\.source: "te-src-none" does not exist/,
    );
  });
});

describe('festival record: dates (spec section 4)', () => {
  const withDates = (dates: Json[], today?: string) =>
    withHarvest((festival) => (festival.dates = dates), today);

  test('a date has the form YYYY-MM-DD', () => {
    const bad = ['2027-1-14', '14-01-2027', '2027-01-14T00:00:00Z', '2027-13-01'];
    const { errorLines } = withDates(bad.map((date) => official(date, '2027-01-15')));
    assert.equal(errorLines.length, bad.length, errorLines.join('\n'));
    bad.forEach((_, i) =>
      assertSome(
        errorLines,
        new RegExp(`dates\\[${i}\\]\\.start: value does not match the pattern`),
      ),
    );
  });

  test('a date is a date of the calendar', () => {
    assertOnly(
      withDates([official('2027-02-29', '2027-03-01')]).errorLines,
      /dates\[0\]\.start: "2027-02-29" is not a calendar date/,
    );
    assertOnly(
      withDates([official('2027-04-30', '2027-04-31')]).errorLines,
      /dates\[0\]\.end: "2027-04-31" is not a calendar date/,
    );
    assert.deepEqual(withDates([official('2028-02-29')]).errorLines, []);
  });

  test('end is not before start', () => {
    assertOnly(
      withDates([official('2027-01-15', '2027-01-14')]).errorLines,
      /dates\[0\]\.end: "2027-01-14" is before the start "2027-01-15"/,
    );
  });

  test('a row has 3 days at most', () => {
    assert.deepEqual(withDates([official('2027-01-14', '2027-01-16')]).errorLines, []);
    assert.deepEqual(withDates([official('2027-12-31', '2028-01-02')]).errorLines, []);
    assertOnly(
      withDates([official('2027-01-14', '2027-01-17')]).errorLines,
      /dates\[0\]\.end: the row has 4 days; a row has 3 days at most/,
    );
  });

  test('certainty is fixed, official or expected', () => {
    const { errorLines } = withDates([{ ...official('2027-01-14'), certainty: 'computed' }]);
    assertSome(
      errorLines,
      /dates\[0\]\.certainty: value is not allowed; expected one of: fixed, official, expected/,
    );
  });

  test('a row needs start, end and certainty, and has no other field', () => {
    const fields = ['start', 'end', 'certainty'];
    const rows = fields.map((field) => {
      const row = official('2027-01-14');
      delete row[field];
      return row;
    });
    const { errorLines } = withDates([...rows, { ...official('2027-01-14'), year: 2027 }]);
    fields.forEach((field, i) =>
      assertSome(errorLines, new RegExp(`dates\\[${i}\\]\\.${field}: missing required field`)),
    );
    assertSome(errorLines, /dates\[3\]\.year: unknown field/);
  });

  test('an official row and an expected row need 1 or more sources', () => {
    for (const certainty of ['official', 'expected']) {
      const row = { start: '2027-01-14', end: '2027-01-14', certainty };
      assertOnly(withDates([row]).errorLines, /dates\[0\]\.sources: missing required field/);
      assertOnly(
        withDates([{ ...row, sources: [] }]).errorLines,
        /dates\[0\]\.sources: must NOT have fewer than 1 items/,
      );
    }
  });

  test('a fixed row needs no source, and can have one', () => {
    assert.deepEqual(withDates([fixed('2027-12-25')]).errorLines, []);
    assert.deepEqual(
      withDates([{ ...fixed('2027-12-25'), sources: [{ source: ORDER }] }]).errorLines,
      [],
    );
  });

  test('the source of a row exists, and it is not a parent source', () => {
    assertOnly(
      withDates([{ ...official('2027-01-14'), sources: [{ source: 'te-src-none' }] }]).errorLines,
      /dates\[0\]\.sources\[0\]\.source: "te-src-none" does not exist/,
    );
    assertOnly(
      withDates([{ ...official('2027-01-14'), sources: [{ source: AMMA }] }]).errorLines,
      /dates\[0\]\.sources\[0\]\.source: "te-amma" is a lexeme; this field needs a source/,
    );
    const { errorLines } = runFestivals((tree) => {
      tree.set('te/sources/te-src-page.json', {
        ...rec(tree, FEST.order),
        id: 'te-src-page',
        part_of: ORDER,
      });
    });
    assertOnly(
      errorLines,
      /dates\[0\]\.sources\[0\]\.source: "te-src-web" is a parent source; cite a child source/,
    );
  });

  test('a row holds no text of an order: a quote key is an error', () => {
    const row = { ...official('2027-01-14'), sources: [{ source: ORDER, quote: 'The text.' }] };
    assertOnly(
      withDates([row]).errorLines,
      /dates\[0\]\.sources\[0\]\.quote: no record has a "quote" key/,
    );
  });

  test('all fixed rows of a festival have the same month and day', () => {
    assert.deepEqual(
      withDates([fixed('2026-12-25'), fixed('2027-12-25'), fixed('2028-12-25')]).errorLines,
      [],
    );
    assertOnly(
      withDates([fixed('2026-12-25'), fixed('2027-12-24')]).errorLines,
      /dates\[1\]: a "fixed" row has the same month and day in each year; dates\[0\] has 12-25 to 12-25, and this row has 12-24 to 12-24/,
    );
    assertOnly(
      withDates([fixed('2026-12-25'), fixed('2027-12-25', '2027-12-26')]).errorLines,
      /dates\[1\]: a "fixed" row has the same month and day in each year/,
    );
    // A row with another certainty is not compared.
    assert.deepEqual(withDates([fixed('2026-12-25'), official('2027-12-24')]).errorLines, []);
  });

  test('the rows are in the order of start', () => {
    assertOnly(
      withDates([official('2028-01-14'), official('2027-01-14')]).errorLines,
      /dates\[1\]\.start: the rows are in the order of start, and this row starts before dates\[0\]/,
    );
  });

  test('the rows do not overlap', () => {
    assert.deepEqual(
      withDates([official('2027-01-14', '2027-01-15'), official('2027-01-16')]).errorLines,
      [],
    );
    assertOnly(
      withDates([official('2027-01-14', '2027-01-15'), official('2027-01-15', '2027-01-16')])
        .errorLines,
      /dates\[1\]\.start: the row overlaps dates\[0\], which ends on 2027-01-15/,
    );
    assertOnly(
      withDates([official('2027-01-14'), official('2027-01-14')]).errorLines,
      /dates\[1\]\.start: the row overlaps dates\[0\]/,
    );
    // A row inside an earlier row that is not the row before it.
    assertOnly(
      withDates([
        official('2027-01-14', '2027-01-16'),
        official('2027-01-15'),
        official('2027-01-16'),
      ]).errorLines.filter((line) => line.includes('dates[2]')),
      /dates\[2\]\.start: the row overlaps dates\[0\], which ends on 2027-01-16/,
    );
  });

  test('a festival can have no row, and 2 rows in one calendar year', () => {
    assert.deepEqual(withDates([]).errorLines, []);
    assert.deepEqual(
      withDates([expected('2027-01-05', '2027-01-07'), expected('2027-12-25', '2027-12-27')])
        .errorLines,
      [],
    );
  });

  test('2 decorate festivals on one day give no error and no warning', () => {
    const { errorLines, warningLines } = runFestivals((tree) => {
      addDecorate(tree, 'te-fest-second', {
        skin: 'second',
        list_order: 2,
        dates: [official('2027-01-15', '2027-01-17')],
      });
    });
    assert.deepEqual(errorLines, []);
    assert.deepEqual(warningLines, []);
  });
});

describe('festival record: when the dates end (spec section 4, rule 9)', () => {
  const rows2026 = [official('2026-01-14')];
  const warned = (dates: Json[], today: string, extra: Json = {}) => {
    const { errorLines, warningLines } = withHarvest(
      (festival) => Object.assign(festival, { dates, ...extra }),
      today,
    );
    assert.deepEqual(errorLines, []);
    return warningLines;
  };

  test('from 1 December, a festival with no row in the next year gives a warning', () => {
    for (const today of ['2026-12-01', '2026-12-31']) {
      const warnings = warned(rows2026, today);
      assert.equal(warnings.length, 1, warnings.join('\n'));
      assert.match(warnings[0] ?? '', /te-fest-harvest: dates: no row starts in 2027/);
    }
  });

  test('before 1 December, and in the new year, it gives no warning', () => {
    assert.deepEqual(warned(rows2026, '2026-11-30'), []);
    assert.deepEqual(warned(rows2026, '2026-01-01'), []);
  });

  test('a row that starts in the next year stops the warning', () => {
    assert.deepEqual(warned([...rows2026, official('2027-01-14')], '2026-12-01'), []);
    // A row that only ends in the next year does not start in it.
    const warnings = warned([official('2026-12-30', '2027-01-01')], '2026-12-01');
    assert.equal(warnings.length, 1);
  });

  test('a festival with no row, or with yearly false, gives no warning', () => {
    assert.deepEqual(warned([], '2026-12-01'), []);
    assert.deepEqual(warned(rows2026, '2026-12-01', { yearly: false }), []);
    assert.equal(warned(rows2026, '2026-12-01', { yearly: true }).length, 1);
  });

  test('yearly is a boolean', () => {
    const { errorLines } = withHarvest((festival) => (festival.yearly = 'no'));
    assertOnly(errorLines, /yearly: must be of type boolean/);
  });

  test('the day of the run is the local date of the machine', () => {
    assert.equal(localDate(new Date(2026, 11, 1, 23, 59)), '2026-12-01');
    assert.equal(localDate(new Date(2027, 0, 5, 0, 0)), '2027-01-05');
  });

  test('dayNumber gives a number only for a date of the calendar', () => {
    assert.equal(dayNumber('1970-01-02'), 1);
    assert.equal(dayNumber('2027-02-29'), null);
    assert.equal(dayNumber('2028-02-29')! - dayNumber('2028-02-28')!, 1);
  });
});

describe('festival record: the notice (spec section 7, rule 6)', () => {
  test('"today" in notice_en with an expected row is a warning', () => {
    for (const text of ['Today is the day of the moon.', 'The festival is today.']) {
      const { errorLines, warningLines } = withHarvest((festival) => {
        festival.dates = [expected('2027-03-09', '2027-03-11')];
        festival.notice_en = text;
      });
      assert.deepEqual(errorLines, []);
      assert.equal(warningLines.length, 1, warningLines.join('\n'));
      assert.match(warningLines[0] ?? '', /notice_en: has the word "today"/);
    }
  });

  test('"about now" with an expected row gives no warning', () => {
    const { warningLines } = withHarvest((festival) => {
      festival.dates = [expected('2027-03-09', '2027-03-11')];
      festival.notice_en = 'The festival is about now.';
    });
    assert.deepEqual(warningLines, []);
  });

  test('"today" with no expected row gives no warning', () => {
    const { warningLines } = withHarvest(
      (festival) => (festival.notice_en = 'Today is the harvest day.'),
    );
    assert.deepEqual(warningLines, []);
  });
});

describe('festival record: a note-only festival for a day of mourning', () => {
  test('it has no greeting, and it can have date rows', () => {
    const { errorLines, warningLines } = runFestivals((tree) => {
      tree.set(
        FEST.quiet,
        noteOnly(QUIET, { dates: [expected('2027-06-15', '2027-06-17')], yearly: true }),
      );
    });
    assert.deepEqual(errorLines, []);
    assert.deepEqual(warningLines, []);
  });
});
