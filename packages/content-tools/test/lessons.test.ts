import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, test } from 'node:test';
import { AKSHARA_KINDS } from '@othertongue/lang-te/akshara';
import { formatLessonStates } from '../src/lesson-states.ts';
import type { ClipStatus, LessonState } from '../src/lesson-states.ts';
import { validateContent } from '../src/validate.ts';
import {
  A,
  AKKA,
  akshara,
  AMMA,
  ANNA,
  course,
  lesson,
  lexeme,
  MA,
  MMA,
  NA,
  NANNA,
  PATHS,
  present,
  quiz,
  recognition,
} from './course.ts';
import { lines, rec, repoRoot, reusedTree, runTree, schemaDir } from './helpers.ts';
import type { Json, Tree } from './helpers.ts';
import { giveClip } from './audio-helpers.ts';

type Edit = (t: Tree) => void;

const run = (edit: Edit = () => {}) => {
  const tree = course();
  edit(tree);
  return runTree(tree);
};

const steps = (t: Tree, file: string): Json[] => rec(t, file).steps as Json[];
const quizAt = (t: Tree, file: string, i: number): Json => (steps(t, file)[i] as Json).quiz as Json;
const add = (t: Tree, record: Json): void => {
  t.set(PATHS.word(record.id as string), record);
};
/** Add a script item that the letters lesson shows, and a step that quizzes it. */
const teach =
  (record: Json, step?: Json): Edit =>
  (t) => {
    add(t, record);
    steps(t, PATHS.letters).splice(1, 0, present(record.id as string), ...(step ? [step] : []));
  };

test('the base course has no error and no warning', () => {
  const r = run();
  assert.deepEqual(lines(r.errors), []);
  assert.deepEqual(lines(r.warnings), []);
});

interface Case {
  name: string;
  level: 'error' | 'warning';
  /** The edit that must give the message. */
  fail: Edit;
  match: RegExp;
  /** A near edit that is allowed. Default: the base course. */
  pass?: Edit;
}

const sign = akshara('te-akshara-sign-aa', 'కా', 'vowel-sign', 'kā');
const anusvara = akshara('te-akshara-sign-mz', 'అం', 'anusvara', 'aṁ');
const visarga = akshara('te-akshara-sign-hx', 'అః', 'visarga', 'aḥ');
const rare = akshara('te-akshara-gha', 'ఘ', 'consonant', 'gha');
const virama = akshara('te-akshara-sign-virama', 'క్', 'virama', 'k');

const typing = (fields: Json): Json => quiz({ type: 'typing', prompt: 'audio', ...fields });

/** Add a typing step on the decodable word అమ్మ. An `undefined` field removes it. */
const typingStep =
  (fields: Json = {}): Edit =>
  (t) => {
    const step = typing({ target: AMMA, ...fields });
    steps(t, PATHS.doubled).push(JSON.parse(JSON.stringify(step)) as Json);
  };

/** A new word of the doubled lesson, with one step that asks for it. */
const newWord =
  (step: Json): Edit =>
  (t) => {
    add(t, lexeme('te-aavu', 'ఆవు', 'āvu', 'aavu', 'cow'));
    (rec(t, PATHS.doubled).new_items as string[]).push('te-aavu');
    steps(t, PATHS.doubled).push(present('te-aavu'), step);
  };

const exampleRecord = (t: Tree): void => {
  t.set('te/examples/te-ex-one.json', {
    schema_version: 1,
    type: 'example',
    id: 'te-ex-one',
    language: 'te',
    script: 'అమ్మ.',
    romanization_iso15919: 'amma.',
    romanization_casual: ['amma'],
    translation_en: 'Mother.',
    register: 'neutral',
    verification: {
      state: 'draft',
      reviewer: null,
      promoted_by: null,
      evidence: [],
      reopened: [],
    },
    revision: 1,
  });
};

const choiceStep = (target: string, type = 'recognition'): Json =>
  type === 'listening'
    ? quiz({ type, target, answer: 'script', choices: [A, MA] })
    : recognition(target, [A, MA], 'script', 'audio');

const CASES: Case[] = [
  // Schema: lesson, unit, track and note fields, quiz type fields and font names.
  {
    name: 'a lesson has no field outside the schema, such as draft',
    level: 'error',
    fail: (t) => (rec(t, PATHS.hello).draft = false),
    match: /te-lesson-hello: draft: unknown field/,
  },
  {
    name: 'a strand is speech or script',
    level: 'error',
    fail: (t) => (rec(t, PATHS.hello).strand = 'talk'),
    match: /strand: value is not allowed/,
  },
  {
    name: 'a unit lists one or more lessons',
    level: 'error',
    fail: (t) => (rec(t, PATHS.unit1).lessons = []),
    match: /lessons: must NOT have fewer than 1 items/,
  },
  {
    name: 'a quiz type outside v1 is rejected',
    level: 'error',
    fail: (t) => (quizAt(t, PATHS.hello, 1).type = 'order'),
    match: /steps\[1\]\.quiz\.type: value is not allowed/,
  },
  {
    name: 'a quiz type has its own fields only',
    level: 'error',
    fail: (t) => (quizAt(t, PATHS.hello, 3).allowRomanized = true),
    match: /steps\[3\]\.quiz\.allowRomanized: unknown field/,
  },
  {
    name: 'a quiz type needs its fields',
    level: 'error',
    fail: (t) => delete quizAt(t, PATHS.hello, 1).choices,
    match: /steps\[1\]\.quiz\.choices: missing required field/,
  },
  {
    name: 'recognition has 2 or 3 choices',
    level: 'error',
    fail: (t) => (quizAt(t, PATHS.hello, 1).choices = [NANNA]),
    match: /choices: must NOT have fewer than 2 items/,
  },
  {
    name: 'a recall step has no script prompt',
    level: 'error',
    pass: (t) => (quizAt(t, PATHS.hello, 3).prompt = 'audio'),
    fail: (t) => (quizAt(t, PATHS.hello, 3).prompt = 'script'),
    match: /steps\[3\]\.quiz\.prompt: value is not allowed; expected one of: gloss, audio/,
  },
  {
    name: 'a present step has a romanization value of the list',
    level: 'error',
    pass: (t) => ((steps(t, PATHS.letters)[0] as Json).romanization = 'fade'),
    fail: (t) => ((steps(t, PATHS.letters)[0] as Json).romanization = 'dim'),
    match: /romanization: value is not allowed/,
  },
  {
    name: 'a font ID is in the closed list',
    level: 'error',
    pass: (t) =>
      ((steps(t, PATHS.hello)[0] as Json).fonts = [
        'ntr',
        'timmana',
        'suravaram',
        'lakki-reddy',
        'chathura',
      ]),
    fail: (t) => ((steps(t, PATHS.hello)[0] as Json).fonts = ['mandali']),
    match: /fonts\[0\]: value is not allowed/,
  },
  {
    name: 'only an akshara has akshara_kind',
    level: 'error',
    fail: (t) => (rec(t, PATHS.word(AMMA)).akshara_kind = 'vowel'),
    match: /akshara_kind: only a lexeme with part_of_speech "akshara"/,
  },
  {
    name: 'an akshara needs akshara_kind',
    level: 'error',
    fail: (t) => delete rec(t, PATHS.word(MA)).akshara_kind,
    match: /te-akshara-ma: akshara_kind: missing required field/,
  },
  // Schema limits.
  {
    name: 'a lesson has one or more steps',
    level: 'error',
    fail: (t) => (rec(t, PATHS.hello).steps = []),
    match: /steps: must NOT have fewer than 1 items/,
  },
  {
    name: 'a present step has at most 5 items',
    level: 'error',
    fail: (t) => ((steps(t, PATHS.hello)[0] as Json).items = [AMMA, NANNA, ANNA, AKKA, A, MA]),
    match: /steps\[0\]\.items: must NOT have more than 5 items/,
  },
  {
    name: 'matching has 2 to 5 pairs',
    level: 'error',
    fail: (t) => (quizAt(t, PATHS.more, 3).pairs = [AMMA]),
    match: /pairs: must NOT have fewer than 2 items/,
  },
  {
    name: 'a list of refs names each ref once',
    level: 'error',
    fail: (t) => (quizAt(t, PATHS.hello, 1).choices = [NANNA, NANNA]),
    match: /choices: must NOT have duplicate items/,
  },
  {
    name: 'a title has at most 80 characters',
    level: 'error',
    pass: (t) => (rec(t, PATHS.hello).title_en = 'x'.repeat(80)),
    fail: (t) => (rec(t, PATHS.hello).title_en = 'x'.repeat(81)),
    match: /title_en: must NOT have more than 80 characters/,
  },
  {
    name: 'note text has at most 1000 characters',
    level: 'error',
    fail: (t) => (rec(t, PATHS.note).text_en = 'x '.repeat(501)),
    match: /text_en: must NOT have more than 1000 characters/,
  },
  // Other languages, superseded notes and shipped IDs.
  {
    name: 'a ref has the language of the lesson',
    level: 'error',
    fail: (t) => {
      otherLanguage(t);
      steps(t, PATHS.hello).push(present('ta-word'));
    },
    match: /"ta-word" is a ta item; it must be te/,
  },
  {
    name: 'a note step has the language of the lesson',
    level: 'error',
    fail: (t) => {
      otherLanguage(t);
      (steps(t, PATHS.more)[1] as Json).note = 'ta-note-one';
    },
    match: /"ta-note-one" is a ta note/,
  },
  {
    name: 'a unit lists lessons of its language',
    level: 'error',
    fail: (t) => {
      otherLanguage(t);
      (rec(t, PATHS.unit1).lessons as string[]).push('ta-lesson-one');
    },
    match: /"ta-lesson-one" is a ta record/,
  },
  {
    name: 'a note step does not name a superseded note',
    level: 'error',
    fail: (t) => {
      const record = rec(t, PATHS.note);
      t.set('te/notes/te-note-new.json', { ...record, id: 'te-note-new' });
      record.superseded_by = 'te-note-new';
    },
    match: /"te-note-sister" is superseded/,
  },
  {
    name: 'shipped-ids.json is JSON',
    level: 'error',
    pass: (t) => t.set('shipped-ids.json', '[]'),
    fail: (t) => t.set('shipped-ids.json', '['),
    match: /shipped-ids\.json: shipped-ids\.json: \(file\): invalid JSON/,
  },
  // IDs and membership.
  {
    name: 'a lesson ID starts with te-lesson-',
    level: 'error',
    fail: (t) => {
      const record = { ...rec(t, PATHS.hello), id: 'te-hello' };
      t.delete(PATHS.hello);
      t.set('te/lessons/te-hello.json', record);
      (rec(t, PATHS.unit1).lessons as string[])[0] = 'te-hello';
    },
    match: /a lesson ID must start with "te-lesson-"/,
  },
  {
    name: 'a lexeme ID does not start with a course prefix',
    level: 'error',
    fail: (t) => add(t, lexeme('te-unit-x', 'ఆవు', 'āvu', 'aavu', 'cow')),
    match: /a lexeme ID must not start with "te-unit-"/,
  },
  {
    name: 'a lesson is listed in one unit only',
    level: 'error',
    fail: (t) => (rec(t, PATHS.unit2).lessons as string[]).push('te-lesson-hello'),
    match: /"te-lesson-hello" is listed twice; te-unit-one has it too/,
  },
  {
    name: 'a lesson that no unit lists is retired or an error',
    level: 'error',
    pass: (t) => {
      t.set(
        'te/lessons/te-lesson-old.json',
        lesson('te-lesson-old', 'speech', [], [present(AMMA)]),
      );
      t.set(
        'shipped-ids.json',
        JSON.stringify([{ id: 'te-lesson-old', first_pack: { packId: 'te-core', version: 1 } }]),
      );
    },
    fail: (t) => {
      t.set(
        'te/lessons/te-lesson-old.json',
        lesson('te-lesson-old', 'speech', [], [present(AMMA)]),
      );
    },
    match: /te-lesson-old: id: no unit lists this lesson, and it is not retired/,
  },
  {
    name: 'a unit is listed in a track',
    level: 'error',
    fail: (t) => (rec(t, PATHS.track).units = ['te-unit-one']),
    match: /te-unit-two: id: no track lists this unit/,
  },
  {
    name: 'a unit lists lessons that exist',
    level: 'error',
    fail: (t) => (rec(t, PATHS.unit2).lessons as string[]).push('te-lesson-none'),
    match: /lessons\[2\]: "te-lesson-none" does not exist/,
  },
  {
    name: 'a track lists units, not other records',
    level: 'error',
    fail: (t) => (rec(t, PATHS.track).units as string[]).push(AMMA),
    match: /units\[2\]: "te-amma" is not a unit/,
  },
  {
    name: 'a lesson file has no Telugu text',
    level: 'error',
    fail: (t) => (rec(t, PATHS.hello).title_en = 'Say అమ్మ'),
    match: /a track, unit or lesson file must have no Telugu text/,
  },
  // References.
  {
    name: 'a ref exists',
    level: 'error',
    fail: (t) => (quizAt(t, PATHS.hello, 1).choices = [NANNA, 'te-none']),
    match: /"te-none" does not exist/,
  },
  {
    name: 'a ref names a lexeme, a form or an example',
    level: 'error',
    fail: (t) => (steps(t, PATHS.hello)[0] = present(AMMA, NANNA, ANNA, 'te-src-web')),
    match: /"te-src-web" is a source; a ref names a lexeme, a form or an example/,
  },
  {
    name: 'a ref does not name a superseded item',
    level: 'error',
    fail: (t) => {
      add(t, lexeme('te-old', 'ఆవు', 'āvu', 'aavu', 'cow', { superseded_by: AMMA }));
      (steps(t, PATHS.hello)[0] as Json).items = [AMMA, NANNA, ANNA, 'te-old'];
    },
    match: /"te-old" is superseded; refer to the new item/,
  },
  {
    name: 'a note step names a note',
    level: 'error',
    fail: (t) => ((steps(t, PATHS.more)[1] as Json).note = AMMA),
    match: /steps\[1\]\.note: "te-amma" is not a note/,
  },
  // Notes.
  {
    name: 'a note item resolves',
    level: 'error',
    fail: (t) => (rec(t, PATHS.note).items = [AKKA, 'te-none']),
    match: /te-note-sister: items\[1\]: "te-none" does not exist/,
  },
  {
    name: 'note text has no Telugu',
    level: 'error',
    fail: (t) => (rec(t, PATHS.note).text_en = 'Say అక్క.'),
    match: /text_en: has Telugu characters/,
  },
  {
    name: 'note text has no placeholder',
    level: 'error',
    fail: (t) => (rec(t, PATHS.note).text_en = 'Say {1}.'),
    match: /text_en: has a placeholder/,
  },
  {
    name: 'a native-verified note has evidence for the aspect note',
    level: 'error',
    fail: (t) =>
      ((((rec(t, PATHS.note).verification as Json).evidence as Json[])[0] as Json).covers = [
        'text',
      ]),
    match: /native-verified needs coverage of note/,
  },
  {
    name: 'a Telugu word in Latin letters is linked to a note item',
    level: 'warning',
    pass: (t) => (rec(t, PATHS.note).text_en = 'Call her akka.'),
    fail: (t) => (rec(t, PATHS.note).text_en = 'Do not say amma here.'),
    match: /"amma" looks like a Telugu word that items do not have/,
  },
  {
    name: 'a word with ISO marks is linked to a note item',
    level: 'warning',
    pass: (t) => (rec(t, PATHS.note).text_en = 'A café is not a Telugu word.'),
    fail: (t) => (rec(t, PATHS.note).text_en = 'The word peddakkā is longer.'),
    match: /"peddakkā" looks like a Telugu word/,
  },
  {
    name: 'a note item is met before the note step',
    level: 'warning',
    pass: (t) => (rec(t, PATHS.note).items = [AKKA, AMMA]),
    fail: (t) => steps(t, PATHS.more).unshift({ kind: 'note', note: 'te-note-sister' }),
    match: /steps\[0\]\.note: "te-akka" is not met before/,
  },
  // Script items.
  {
    name: 'an akshara script fits its kind',
    level: 'error',
    pass: (t) => add(t, akshara('te-akshara-sqra', 'శ్ర', 'conjunct', 'śra')),
    fail: (t) => add(t, akshara('te-akshara-sqra', 'శ్ర', 'syllable', 'śra')),
    match: /script does not hold what akshara_kind says/,
  },
  {
    name: 'an akshara ID that does not match the script',
    level: 'error',
    pass: teach(sign),
    fail: (t) => add(t, akshara('te-akshara-taa', 'టా', 'syllable', 'ṭā')),
    match: /the ID of this script item must be "te-akshara-txaa"/,
  },
  {
    name: 'two akshara items are not the same unit',
    level: 'error',
    fail: (t) => add(t, akshara('te-akshara-ma2', 'మ', 'consonant', 'ma')),
    match: /is the same script item \("te-akshara-ma"\)/,
  },
  {
    name: 'an akshara whose ISO form needs a colon',
    level: 'error',
    pass: (t) => add(t, akshara('te-akshara-kha', 'ఖ', 'consonant', 'kha')),
    fail: (t) => add(t, akshara('te-akshara-kha', 'క్హ', 'conjunct', 'kha')),
    match: /needs a colon/,
  },
  {
    name: 'an akshara with a mark that has no fold',
    level: 'error',
    fail: (t) => add(t, akshara('te-akshara-rra', 'ఱ', 'consonant', 'ṟa')),
    match: /a mark that an ID cannot hold/,
  },
  {
    name: 'an akshara has no joiner',
    level: 'error',
    fail: (t) => (rec(t, PATHS.word(MMA)).script = 'మ్\u200dమ'),
    match: /a script item must not have U\+200C or U\+200D/,
  },
  {
    name: 'a syllable and a vowel sign do not have the same script',
    level: 'error',
    pass: (t) => {
      add(t, sign);
      add(t, akshara('te-akshara-maa', 'మా', 'syllable', 'mā'));
    },
    fail: (t) => {
      add(t, sign);
      add(t, akshara('te-akshara-kaa', 'కా', 'syllable', 'kā'));
    },
    match: /the syllable "te-akshara-kaa" has the same script/,
  },
  {
    name: 'the tts_text of an akshara starts with the unit',
    level: 'error',
    pass: (t) => {
      rec(t, PATHS.word(A)).tts_text = 'అ. అమ్మ';
      rec(t, PATHS.word(MA)).tts_text = 'మ';
      rec(t, PATHS.word(MMA)).tts_text = 'అమ్మ అమ్మ';
    },
    fail: (t) => (rec(t, PATHS.word(A)).tts_text = 'నా, అమ్మ'),
    match: /te-akshara-a: tts_text: must be "అ"/,
  },
  {
    name: 'the tts_text of an akshara is not another akshara with the same first letter',
    level: 'error',
    pass: (t) => add(t, akshara('te-akshara-ka', 'క', 'consonant', 'ka')),
    fail: (t) =>
      add(t, { ...akshara('te-akshara-ka', 'క', 'consonant', 'ka'), tts_text: 'కా, అమ్మ' }),
    match: /te-akshara-ka: tts_text: must be "క"/,
  },
  {
    name: 'the tts_text of an akshara is not the word alone',
    level: 'error',
    fail: (t) => (rec(t, PATHS.word(A)).tts_text = 'అమ్మ'),
    match: /te-akshara-a: tts_text: must be "అ"/,
  },
  {
    name: 'a doubled item has అ before the unit in its tts_text',
    level: 'error',
    fail: (t) => (rec(t, PATHS.word(MMA)).tts_text = 'మ్మ, అమ్మ'),
    match: /te-akshara-mma: tts_text: must be "అమ్మ"/,
  },
  {
    name: 'a script item has clip text',
    level: 'warning',
    pass: teach(visarga, choiceStep('te-akshara-sign-hx')),
    fail: (t) => delete rec(t, PATHS.word(A)).tts_text,
    match: /tts_text: a script item needs the clip text/,
  },
  {
    name: 'a script item has no forms',
    level: 'error',
    fail: (t) =>
      (rec(t, PATHS.word(MA)).forms = [
        {
          id: 'te-akshara-ma-pl',
          kind: 'plural',
          script: 'మలు',
          romanization_iso15919: 'malu',
          romanization_casual: ['malu'],
        },
      ]),
    match: /te-akshara-ma: forms: a script item has no forms/,
  },
  ...(
    [
      ['ఌ', 'vowel', 'lw'],
      ['ౡ', 'vowel', 'lww'],
      ['కౢ', 'vowel-sign', 'sign-lw'],
      ['కౣ', 'vowel-sign', 'sign-lww'],
    ] as const
  ).map(([script, kind, id]): Case => ({
    name: `v1 has no script item ${script}`,
    level: 'error',
    fail: (t) => add(t, akshara(`te-akshara-${id}`, script, kind, 'a')),
    match: /script does not hold what akshara_kind says/,
  })),
  {
    name: 'two values that differ only by a joiner look equal',
    level: 'error',
    fail: (t) => (rec(t, PATHS.word(AKKA)).script = 'అమ్\u200cమ'),
    match: /"te-amma" and "te-akka" have the same script value/,
  },
  {
    name: 'a title has no Telugu word in Latin letters',
    level: 'warning',
    pass: (t) => (rec(t, PATHS.hello).title_en = 'Mother and father'),
    fail: (t) => (rec(t, PATHS.hello).title_en = 'Say amma'),
    match: /te-lesson-hello: title_en: "amma" looks like a Telugu word/,
  },
  // Quiz rules.
  {
    name: 'prompt and answer are different facets',
    level: 'error',
    fail: (t) => (quizAt(t, PATHS.hello, 1).answer = 'script'),
    match: /prompt and answer must be different facets/,
  },
  {
    name: 'a listening answer is not audio',
    level: 'error',
    fail: (t) => (quizAt(t, PATHS.letters, 2).answer = 'audio'),
    match: /the answer must be another facet/,
  },
  {
    name: 'matching sides are different facets',
    level: 'error',
    fail: (t) => (quizAt(t, PATHS.more, 3).right = 'script'),
    match: /left and right must be different facets/,
  },
  {
    name: 'a recall target is not an example',
    level: 'error',
    fail: (t) => {
      exampleRecord(t);
      steps(t, PATHS.hello).push(
        present('te-ex-one'),
        quiz({ type: 'recall', target: 'te-ex-one', prompt: 'gloss' }),
      );
    },
    match: /a recall target is a lexeme or a form, never an example/,
  },
  {
    name: 'a choice is not the target',
    level: 'error',
    fail: (t) => (quizAt(t, PATHS.hello, 1).choices = [AMMA, NANNA]),
    match: /a choice must not be the target/,
  },
  {
    name: 'the values on the screen are different',
    level: 'error',
    fail: (t) => (rec(t, PATHS.word(NANNA)).gloss_en = ['Mother']),
    match: /"te-amma" and "te-nanna" have the same gloss value/,
  },
  {
    name: 'the values of each matching side are different',
    level: 'error',
    fail: (t) => (rec(t, PATHS.word(AKKA)).gloss_en = ['mother']),
    match: /quiz\.pairs: "te-amma" and "te-akka" have the same gloss value/,
  },
  {
    name: 'a tracing target is a script item',
    level: 'error',
    fail: (t) => (quizAt(t, PATHS.letters, 4).target = AMMA),
    match: /a tracing target is a script item/,
  },
  {
    name: 'a vowel sign allows tracing; an anusvara does not',
    level: 'error',
    pass: teach(sign, quiz({ type: 'tracing', target: 'te-akshara-sign-aa' })),
    fail: teach(anusvara, quiz({ type: 'tracing', target: 'te-akshara-sign-mz' })),
    match: /akshara_kind "anusvara"; it allows recognition, listening, matching, not tracing/,
  },
  {
    name: 'a visarga is recognition only',
    level: 'error',
    pass: teach(visarga, choiceStep('te-akshara-sign-hx')),
    fail: teach(visarga, choiceStep('te-akshara-sign-hx', 'listening')),
    match: /akshara_kind "visarga"; it allows recognition, not listening/,
  },
  {
    name: 'a rare letter is recognition only',
    level: 'error',
    pass: teach(rare, choiceStep('te-akshara-gha')),
    fail: teach(rare, choiceStep('te-akshara-gha', 'listening')),
    match: /is a rare letter; it allows recognition, not listening/,
  },
  {
    name: 'a virama item is in no quiz step',
    level: 'error',
    pass: teach(virama),
    fail: teach(virama, choiceStep('te-akshara-sign-virama')),
    match: /akshara_kind "virama"; it allows no quiz step/,
  },
  {
    name: 'a doubled item is not a choice',
    level: 'error',
    fail: (t) => (quizAt(t, PATHS.doubled, 1).choices = [A, MMA]),
    match: /akshara_kind "doubled"; it allows no quiz step/,
  },
  {
    name: 'a conjunct item is not a quiz target',
    level: 'error',
    fail: teach(akshara('te-akshara-sta', 'స్త', 'conjunct', 'sta'), choiceStep('te-akshara-sta')),
    match: /akshara_kind "conjunct"; it allows no quiz step/,
  },
  {
    name: 'an akshara has no gloss facet',
    level: 'error',
    fail: (t) => (quizAt(t, PATHS.letters, 1).prompt = 'gloss'),
    match: /"te-akshara-a" is a script item; it has no gloss facet/,
  },
  {
    name: 'an akshara has no romanization facet, also as a choice',
    level: 'error',
    fail: (t) => (quizAt(t, PATHS.letters, 1).answer = 'romanization'),
    match: /"te-akshara-ma" is a script item; it has no romanization facet/,
  },
  {
    name: 'an akshara has no recall',
    level: 'error',
    fail: (t) => steps(t, PATHS.letters).push(quiz({ type: 'recall', target: A, prompt: 'audio' })),
    match: /it allows recognition, listening, matching, tracing, not recall/,
  },
  {
    name: 'an akshara is not in accepts',
    level: 'error',
    pass: (t) => (quizAt(t, PATHS.hello, 3).accepts = [NANNA]),
    fail: (t) => (quizAt(t, PATHS.hello, 3).accepts = [A]),
    match: /"te-akshara-a" is akshara_kind "vowel".*not recall/,
  },
  // Met items, the strands and decodable words.
  {
    name: 'a new item is shown by the lesson',
    level: 'error',
    fail: (t) => (rec(t, PATHS.more).new_items = [AKKA, ANNA]),
    match: /new_items\[1\]: no present step of this lesson shows "te-anna"/,
  },
  {
    name: 'a new item is shown before its first quiz',
    level: 'error',
    fail: (t) => {
      const list = steps(t, PATHS.hello);
      list.push(list.shift() as Json);
    },
    match: /new item "te-amma" needs a present step of this lesson before this quiz/,
  },
  {
    name: 'a quiz uses only items met earlier',
    level: 'error',
    fail: (t) => (quizAt(t, PATHS.hello, 1).choices = [NANNA, AKKA]),
    match: /"te-akka" is not met earlier in the speech strand/,
  },
  {
    name: 'a script lesson does not use a speech item that is not decodable',
    level: 'error',
    fail: (t) => (quizAt(t, PATHS.doubled, 1).target = ANNA),
    match: /"te-anna" is not met earlier in the script strand/,
  },
  {
    name: 'a speech lesson cannot quiz a decodable word',
    level: 'error',
    fail: (t) => {
      add(t, lexeme('te-mama', 'మమ', 'mama', 'mama', 'a word'));
      quizAt(t, PATHS.more, 2).choices = [AMMA, 'te-mama'];
    },
    match: /"te-mama" is not met earlier in the speech strand/,
  },
  {
    name: 'a decodable word has no gloss facet',
    level: 'error',
    // Passing on script, audio and romanization, with decodable words as choices.
    pass: (t) => {
      add(t, lexeme('te-mama', 'మమ', 'mama', 'mama', 'one word'));
      add(t, lexeme('te-mana', 'మన', 'mana', 'mana', 'two word'));
      const choices = ['te-mama', 'te-mana'];
      steps(t, PATHS.doubled).push(
        recognition(AMMA, choices, 'script', 'romanization'),
        recognition(AMMA, choices, 'audio', 'script'),
      );
    },
    fail: (t) => {
      const q = quizAt(t, PATHS.doubled, 1);
      q.answer = 'gloss';
      q.choices = [NANNA, ANNA];
    },
    match: /"te-amma" is only decodable/,
  },
  {
    name: 'a decodable word has no recall',
    level: 'error',
    pass: (t) =>
      steps(t, PATHS.doubled).push(
        quiz({ type: 'listening', target: AMMA, answer: 'script', choices: [A, MA] }),
      ),
    fail: (t) =>
      steps(t, PATHS.doubled).push(quiz({ type: 'recall', target: AMMA, prompt: 'audio' })),
    match: /"te-amma" is only decodable/,
  },
  {
    name: 'a decodable word can be a matching pair',
    level: 'error',
    pass: (t) => (quizAt(t, PATHS.doubled, 2).pairs = [A, NA, AMMA]),
    fail: (t) => (quizAt(t, PATHS.doubled, 2).pairs = [A, NA, ANNA]),
    match: /"te-anna" is not met earlier/,
  },
  {
    name: 'an item is new in one lesson only',
    level: 'error',
    fail: (t) => (rec(t, PATHS.more).new_items = [AKKA, AMMA]),
    match: /"te-amma" is already new in "te-lesson-hello"/,
  },
  // Typing steps (ADR-0010 section 5, rule 14).
  {
    name: 'a typing step has a target, a prompt and optional accepts only',
    level: 'error',
    pass: typingStep({ prompt: 'audio' }),
    fail: typingStep({ keys: [] }),
    match: /quiz\.keys: unknown field/,
  },
  {
    name: 'a typing step needs a prompt',
    level: 'error',
    pass: typingStep(),
    fail: typingStep({ prompt: undefined }),
    match: /quiz\.prompt: missing required field/,
  },
  ...['script', 'romanization'].map((prompt): Case => ({
    name: `a typing step has no ${prompt} prompt`,
    level: 'error',
    pass: typingStep(),
    fail: typingStep({ prompt }),
    match: /quiz\.prompt: value is not allowed/,
  })),
  {
    name: 'a typing step is in a script lesson',
    level: 'error',
    pass: typingStep(),
    fail: (t) => steps(t, PATHS.hello).push(typing({ target: AMMA })),
    match: /te-lesson-hello: steps\[4\]\.quiz\.type: a typing step is in a script lesson only/,
  },
  {
    name: 'a typing target is not an example',
    level: 'error',
    pass: typingStep(),
    fail: (t) => {
      exampleRecord(t);
      steps(t, PATHS.doubled).push(present('te-ex-one'), typing({ target: 'te-ex-one' }));
    },
    match: /a typing target is a lexeme or a form, never an example/,
  },
  {
    name: 'a typing accepts entry is not an example',
    level: 'error',
    pass: typingStep(),
    fail: (t) => {
      exampleRecord(t);
      typingStep({ accepts: ['te-ex-one'] })(t);
      steps(t, PATHS.doubled).splice(1, 0, present('te-ex-one'));
    },
    match: /a typing accepts entry is a lexeme or a form, never an example/,
  },
  {
    name: 'a typing target is not an akshara',
    level: 'error',
    pass: typingStep(),
    fail: typingStep({ target: A }),
    match: /"te-akshara-a" is akshara_kind "vowel".*not typing/,
  },
  {
    name: 'a typing accepts entry is not an akshara',
    level: 'error',
    pass: typingStep(),
    fail: typingStep({ accepts: [A] }),
    match: /"te-akshara-a" is akshara_kind "vowel".*not typing/,
  },
  {
    name: 'a typing target that is not met is decodable',
    level: 'error',
    pass: typingStep({ prompt: 'audio' }),
    fail: typingStep({ target: ANNA, prompt: 'audio' }),
    match: /"te-anna" is not met earlier in the script strand/,
  },
  {
    name: 'a decodable typing target has no gloss prompt',
    level: 'error',
    // A present step makes the word met, so the gloss prompt is allowed.
    pass: (t) => {
      steps(t, PATHS.doubled).push(present(AMMA), typing({ target: AMMA, prompt: 'gloss' }));
    },
    fail: typingStep({ prompt: 'gloss' }),
    match: /"te-amma" is only decodable/,
  },
  {
    name: 'a typing accepts entry is met; a decodable word is not enough',
    level: 'error',
    // మన is decodable (మ and న) and no step of the fail case shows it.
    pass: (t) => {
      add(t, lexeme('te-mana', 'మన', 'mana', 'mana', 'our'));
      steps(t, PATHS.doubled).push(
        present('te-mana'),
        typing({ target: AMMA, accepts: ['te-mana'] }),
      );
    },
    fail: (t) => {
      add(t, lexeme('te-mana', 'మన', 'mana', 'mana', 'our'));
      typingStep({ accepts: ['te-mana'] })(t);
    },
    match: /"te-mana" is only decodable/,
  },
  {
    name: 'a typing accepts entry that is not decodable is met',
    level: 'error',
    pass: (t) => {
      steps(t, PATHS.doubled).push(present(ANNA), typing({ target: AMMA, accepts: [ANNA] }));
    },
    fail: typingStep({ accepts: [ANNA] }),
    match: /"te-anna" is not met earlier in the script strand/,
  },
  // Warnings of the lessons.
  {
    name: 'a typing step is not a scored quiz step',
    level: 'warning',
    pass: newWord(quiz({ type: 'recall', target: 'te-aavu', prompt: 'gloss' })),
    fail: newWord(typing({ target: 'te-aavu' })),
    match: /no scored quiz step of this lesson asks for "te-aavu"/,
  },
  {
    name: 'a typing target is a quiz target for a doubled item',
    level: 'warning',
    pass: (t) => {
      steps(t, PATHS.doubled).splice(1, 1, typing({ target: AMMA, prompt: 'audio' }));
    },
    fail: (t) => steps(t, PATHS.doubled).splice(1, 1),
    match: /no quiz target of this lesson contains "te-akshara-mma"/,
  },
  {
    name: 'a later lesson has at most 3 new items',
    level: 'warning',
    pass: (t) => extraWords(t, 2),
    fail: (t) => extraWords(t, 3),
    match: /te-lesson-more: new_items: 4 new items; the budget of this lesson is 3/,
  },
  {
    name: 'the first lesson of the track has at most 5 new items',
    level: 'warning',
    pass: (t) => extraWords(t, 2, PATHS.hello),
    fail: (t) => extraWords(t, 3, PATHS.hello),
    match: /te-lesson-hello: new_items: 6 new items; the budget of this lesson is 5/,
  },
  {
    name: 'a new item has a scored quiz step',
    level: 'warning',
    fail: (t) => steps(t, PATHS.hello).pop(),
    match: /no scored quiz step of this lesson asks for "te-anna"/,
  },
  {
    name: 'a doubled item is in a quiz target of its lesson',
    level: 'warning',
    fail: (t) => steps(t, PATHS.doubled).splice(1, 1),
    match: /no quiz target of this lesson contains "te-akshara-mma"/,
  },
  {
    name: 'romanization does not fade in a speech lesson',
    level: 'warning',
    pass: (t) => ((steps(t, PATHS.letters)[0] as Json).romanization = 'hide'),
    fail: (t) => ((steps(t, PATHS.hello)[0] as Json).romanization = 'fade'),
    match: /steps\[0\]\.romanization: "fade" in a speech lesson/,
  },
  {
    name: 'a matching pair has a step that a due review can copy',
    level: 'warning',
    fail: (t) => (quizAt(t, PATHS.doubled, 2).pairs = [A, MA]),
    match: /no recognition, listening or recall step asks "te-akshara-ma" from script to audio/,
  },
  {
    name: 'two lexemes of a track do not share a main gloss',
    level: 'warning',
    fail: (t) => (rec(t, PATHS.word(AKKA)).gloss_en = ['older brother']),
    match: /"te-anna" has the same main gloss in this track/,
  },
  {
    name: 'a word step from script to romanization is weak with letter names',
    level: 'warning',
    fail: (t) =>
      steps(t, PATHS.hello).push(recognition(AMMA, [NANNA, ANNA], 'script', 'romanization')),
    pass: (t) => steps(t, PATHS.hello).push(recognition(AMMA, [NANNA, ANNA], 'script', 'gloss')),
    match: /tests little with letter names/,
  },
];

/** A second language with one word, one note and one lesson. */
function otherLanguage(t: Tree): void {
  const ta = (type: string, id: string): Json => ({
    schema_version: 1,
    type,
    id,
    language: 'ta',
  });
  t.set('ta/language.json', { ...ta('language', 'ta'), ...otherLanguageFields });
  const word = lexeme('ta-word', 'ஆ', 'ā', 'aa', 'a word');
  t.set('ta/lexemes/ta-word.json', { ...word, language: 'ta' });
  const note = { ...rec(t, PATHS.note), id: 'ta-note-one', language: 'ta', items: ['ta-word'] };
  t.set('ta/notes/ta-note-one.json', note);
  const record = lesson('ta-lesson-one', 'speech', [], [present('ta-word')]);
  t.set('ta/lessons/ta-lesson-one.json', { ...record, language: 'ta' });
}

const otherLanguageFields = {
  bcp47: 'ta-IN',
  name_en: 'Tamil',
  script_code: 'Taml',
  canonical_romanization: 'iso15919',
};

/** `n` more new words in a lesson, each shown and quizzed. */
function extraWords(t: Tree, n: number, file = PATHS.more): void {
  const ids: string[] = [];
  const words = [
    ['te-aavu', 'ఆవు', 'āvu', 'aavu', 'cow'],
    ['te-illu', 'ఇల్లు', 'illu', 'illu', 'house'],
    ['te-uppu', 'ఉప్పు', 'uppu', 'uppu', 'salt'],
  ] as const;
  for (const [id, script, iso, casual, gloss] of words.slice(0, n)) {
    add(t, lexeme(id, script, iso, casual, gloss));
    ids.push(id);
  }
  (rec(t, file).new_items as string[]).push(...ids);
  steps(t, file).push(
    present(...ids),
    ...ids.map((id) => quiz({ type: 'recall', target: id, prompt: 'gloss' })),
  );
}

describe('each lesson check has a passing and a failing fixture', () => {
  for (const c of CASES) {
    test(`${c.level}: ${c.name}`, () => {
      const good = run(c.pass);
      assert.deepEqual(
        lines([...good.errors, ...good.warnings]).filter((l) => c.match.test(l)),
        [],
        'the passing fixture gives the message',
      );
      if (c.level === 'error') assert.deepEqual(lines(good.errors), [], 'the passing fixture');

      const bad = run(c.fail);
      const list = lines(c.level === 'error' ? bad.errors : bad.warnings);
      assert.ok(
        list.some((l) => c.match.test(l)),
        `no ${c.level} matches ${c.match}: ${lines([...bad.errors, ...bad.warnings]).join('\n')}`,
      );
      if (c.level === 'warning') assert.deepEqual(lines(bad.errors), [], 'a warning does not fail');
    });
  }
});

test('the akshara kinds of lang-te and of the schema are equal', () => {
  const common = JSON.parse(readFileSync(join(schemaDir, 'common.json'), 'utf8')) as {
    $defs: { aksharaKind: { enum: string[] } };
  };
  assert.deepEqual(common.$defs.aksharaKind.enum, [...AKSHARA_KINDS]);
});

test('the lesson example of the spec passes, with only the warnings that the spec names', () => {
  const spec = readFileSync(join(repoRoot, 'docs', 'specs', 'lessons.md'), 'utf8');
  const block = /```json\r?\n(\{\r?\n[\s\S]*?)\r?\n```/.exec(spec)?.[1];
  const example = JSON.parse(block ?? '') as Json;
  const r = run((t) => {
    t.delete(PATHS.hello);
    t.set(`te/lessons/${String(example.id)}.json`, example);
    (rec(t, PATHS.unit1).lessons as string[])[0] = String(example.id);
    t.set('te/notes/te-note-family-address.json', {
      ...rec(t, PATHS.note),
      id: 'te-note-family-address',
      text_en: 'A note about address.',
      items: [AMMA],
    });
  });
  assert.deepEqual(lines(r.errors), []);
  assert.equal(r.warnings.length, 2);
  for (const w of lines(r.warnings)) assert.match(w, /a due review cannot copy this pair/);
});

// Alpha mode and strict mode (lesson spec, "Alpha mode", test cases 1 to 8).

describe('akshara that differ only in vowel length (lesson spec, section 3)', () => {
  const AA = 'te-akshara-aa';
  const KI = 'te-akshara-ki';
  const KII = 'te-akshara-kii';
  const ERROR = /differ only in vowel length/;

  /** The letters lesson shows these items too, and ends with `step`. */
  const withStep =
    (items: Json[], step: Json): Edit =>
    (t) => {
      for (const item of items) add(t, item);
      steps(t, PATHS.letters).push(present(...items.map((i) => i.id as string)), step);
    };
  const aa = akshara(AA, 'ఆ', 'vowel', 'ā');
  const ki = akshara(KI, 'కి', 'syllable', 'ki');
  const kii = akshara(KII, 'కీ', 'syllable', 'kī');
  const listenAa = quiz({ type: 'listening', target: AA, answer: 'script', choices: [A, MA] });

  const errorsOf = (edit: Edit, clipStatus?: ClipStatus): string[] => {
    const tree = course();
    edit(tree);
    const result = validateContent({ root: reusedTree(tree), schemaDir, clipStatus });
    return lines(result.errors).filter((line) => ERROR.test(line));
  };

  const failing: [string, Edit][] = [
    ['a listening step with a short and a long letter', withStep([aa], listenAa)],
    [
      'a recognition step that plays the prompt',
      withStep([ki, kii], recognition(KI, [KII, MA], 'audio', 'script')),
    ],
    [
      'a recognition step that plays the choices',
      withStep([ki, kii], recognition(KI, [KII, MA], 'script', 'audio')),
    ],
    [
      'two choices that differ, with another target',
      withStep([ki, kii], recognition(MA, [KI, KII], 'script', 'audio')),
    ],
    [
      'a matching step with audio',
      withStep(
        [ki, kii],
        quiz({ type: 'matching', pairs: [KI, KII], left: 'audio', right: 'script' }),
      ),
    ],
    [
      'a consonant and the sign aa on it',
      withStep(
        [akshara('te-akshara-ka', 'క', 'consonant', 'ka'), sign],
        quiz({
          type: 'listening',
          target: 'te-akshara-ka',
          answer: 'script',
          choices: ['te-akshara-sign-aa', MA],
        }),
      ),
    ],
    [
      'a matching step with audio on the right',
      withStep(
        [ki, kii],
        quiz({ type: 'matching', pairs: [KI, KII], left: 'script', right: 'audio' }),
      ),
    ],
  ];
  for (const [name, edit] of failing) {
    test(`fails: ${name}`, () => assert.equal(errorsOf(edit).length, 1));
  }

  test('the error names the step and both items', () => {
    const [line] = errorsOf(withStep([aa], listenAa));
    assert.match(
      line ?? '',
      /te-lesson-letters: steps\[\d+\]\.quiz: "te-akshara-aa" and "te-akshara-a"/,
    );
  });

  test('passes: akshara that differ in more than vowel length', () => {
    const kuu = akshara('te-akshara-kuu', 'కూ', 'syllable', 'kū');
    assert.deepEqual(
      errorsOf(withStep([ki, kuu], recognition(KI, ['te-akshara-kuu', MA], 'script', 'audio'))),
      [],
    );
  });

  test('passes: the two are in different steps', () => {
    assert.deepEqual(
      errorsOf(withStep([ki, kii], recognition(KI, [MA, NA], 'script', 'audio'))),
      [],
    );
  });

  // An akshara has no other facet than script and audio in a quiz, so these steps give another
  // error. The vowel length check must add none.
  const silent: [string, Json][] = [
    ['a recognition step', recognition(KI, [KII, MA], 'script', 'romanization')],
    [
      'a matching step',
      quiz({ type: 'matching', pairs: [KI, KII], left: 'script', right: 'gloss' }),
    ],
  ];
  for (const [name, step] of silent) {
    test(`passes: ${name} without sound`, () => {
      assert.deepEqual(errorsOf(withStep([ki, kii], step)), []);
    });
  }

  test('passes: a retired lesson', () => {
    const retired: Edit = (t) => {
      add(t, aa);
      t.set(
        'te/lessons/te-lesson-old.json',
        lesson('te-lesson-old', 'script', [], [present(A, AA), listenAa]),
      );
      t.set(
        'shipped-ids.json',
        JSON.stringify([{ id: 'te-lesson-old', first_pack: { packId: 'te-core', version: 1 } }]),
      );
    };
    assert.deepEqual(errorsOf(retired), []);
  });

  const clips: Edit = (t) => {
    giveClip(t, PATHS.word(A));
    giveClip(t, PATHS.word(AA));
  };
  const withClips: Edit = (t) => {
    withStep([aa], listenAa)(t);
    clips(t);
  };

  test('passes: each of the two has an approved clip', () => {
    assert.deepEqual(
      errorsOf(withClips, () => 'approved'),
      [],
    );
  });

  test('fails: a clip that is not approved', () => {
    assert.equal(errorsOf(withClips, () => 'screened').length, 1);
  });

  test('fails: only one of the two has an approved clip', () => {
    const edit: Edit = (t) => {
      withStep([aa], listenAa)(t);
      giveClip(t, PATHS.word(AA));
    };
    const [line] = errorsOf(edit, () => 'approved');
    assert.match(line ?? '', /No approved clip for "te-akshara-a"\./);
  });
});

const KEY = 'a'.repeat(64);

/** `noEntry`: the one error is that an audio key has no entry (ADR-0009 rule 4.8.1). */
const states = (edit: Edit = () => {}, clipStatus?: ClipStatus, noEntry = false) => {
  const tree = course();
  edit(tree);
  const result = validateContent({ root: reusedTree(tree), schemaDir, clipStatus });
  const errors = lines(result.errors);
  if (noEntry)
    assert.match(errors.join('\n'), /^[^\n]*has no entry in content\/audio \(rule 4.8.1\)$/);
  else assert.deepEqual(errors, []);
  return new Map(result.lessons.map((l) => [l.id, l]));
};

const modes = (map: Map<string, LessonState>, id: string) => {
  const s = map.get(`te-lesson-${id}`);
  return [s?.strict, s?.alpha];
};

const setState =
  (file: string, state: 'draft' | 'agent-checked'): Edit =>
  (t) => {
    const r = rec(t, file);
    r.verification = {
      state,
      reviewer: state === 'draft' ? null : 'linguist',
      promoted_by: null,
      evidence: [],
      reopened: [],
    };
    if (state === 'agent-checked' && r.type === 'lexeme') r.sources = [{ source: 'te-src-web' }];
  };

describe('lesson states in strict mode and alpha mode', () => {
  test('case 1: native-verified records and approved clips are verified in both modes', () => {
    const map = states(
      (t) => void giveClip(t, PATHS.word(AKKA)),
      () => 'approved',
    );
    for (const id of ['hello', 'letters', 'more', 'doubled']) {
      assert.deepEqual(modes(map, id), ['verified', 'verified']);
    }
  });

  test('case 2: an agent-checked item is left out in strict mode and draft in alpha mode', () => {
    const map = states(setState(PATHS.word(AKKA), 'agent-checked'));
    assert.deepEqual(modes(map, 'more'), ['left out', 'draft']);
    assert.deepEqual(modes(map, 'hello'), ['verified', 'verified']);
    assert.deepEqual(map.get('te-lesson-more')?.refs, [{ id: AKKA, state: 'agent-checked' }]);
  });

  test('an agent-checked note makes its lesson draft', () => {
    const map = states(setState(PATHS.note, 'agent-checked'));
    assert.deepEqual(modes(map, 'more'), ['left out', 'draft']);
    assert.deepEqual(map.get('te-lesson-more')?.refs, [
      { id: 'te-note-sister', state: 'agent-checked' },
    ]);
  });

  test('case 3: a screened clip makes the lesson draft', () => {
    let key = '';
    const map = states(
      (t) => (key = giveClip(t, PATHS.word(AKKA)).id),
      () => 'screened',
    );
    assert.deepEqual(modes(map, 'more'), ['left out', 'draft']);
    assert.deepEqual(map.get('te-lesson-more')?.clips, [{ item: AKKA, key, status: 'screened' }]);
  });

  test('case 4: an audio key with no audio entry makes the lesson draft', () => {
    // The validator also reports the key itself (ADR-0009 rule 4.8.1).
    const map = states(
      (t) => (rec(t, PATHS.word(AKKA)).audio = [KEY]),
      () => undefined,
      true,
    );
    assert.deepEqual(modes(map, 'more'), ['left out', 'draft']);
    assert.deepEqual(map.get('te-lesson-more')?.clips, [
      { item: AKKA, key: KEY, status: 'missing' },
    ]);
  });

  test('a form of an agent-checked lexeme makes its lesson draft', () => {
    const map = states((t) => {
      const forms = [
        {
          id: 'te-aavu-pl',
          kind: 'plural',
          script: 'ఆవులు',
          romanization_iso15919: 'āvulu',
          romanization_casual: ['aavulu'],
        },
      ];
      add(t, lexeme('te-aavu', 'ఆవు', 'āvu', 'aavu', 'cow', { forms }));
      setState(PATHS.word('te-aavu'), 'agent-checked')(t);
      steps(t, PATHS.hello).push(present('te-aavu-pl'));
    });
    assert.deepEqual(modes(map, 'hello'), ['left out', 'draft']);
    assert.deepEqual(map.get('te-lesson-hello')?.refs, [
      { id: 'te-aavu-pl', state: 'agent-checked' },
    ]);
  });

  // te-lesson-hello teaches both items. te-lesson-more names each in one quiz field only.
  for (const [field, id] of [
    ['choices', NANNA],
    ['accepts', ANNA],
  ] as const) {
    test(`an agent-checked item only in ${field} makes the lesson draft`, () => {
      const map = states((t) => {
        steps(t, PATHS.more).push(
          quiz({ type: 'recall', target: AKKA, prompt: 'gloss', accepts: [ANNA] }),
        );
        // The matching step of the lesson names only AMMA and AKKA.
        setState(PATHS.word(id), 'agent-checked')(t);
      });
      assert.equal(map.get('te-lesson-more')?.alpha, 'draft', field);
      assert.deepEqual(map.get('te-lesson-more')?.refs, [{ id, state: 'agent-checked' }]);
    });
  }

  test('case 5: a ref to a draft record leaves the lesson out in both modes', () => {
    const map = states(setState(PATHS.word(AKKA), 'draft'));
    assert.deepEqual(modes(map, 'more'), ['left out', 'left out']);
  });

  test('case 6: the repeat rule leaves out a lesson that needs a left-out lesson', () => {
    // te-lesson-hello teaches amma, and te-lesson-more quizzes it.
    const strict = states(setState(PATHS.word(NANNA), 'agent-checked'));
    assert.deepEqual(modes(strict, 'hello'), ['left out', 'draft']);
    assert.deepEqual(strict.get('te-lesson-more')?.untaught.strict, [AMMA, NANNA]);
    assert.equal(strict.get('te-lesson-more')?.strict, 'left out');

    const alpha = states((t) => {
      add(t, lexeme('te-aavu', 'ఆవు', 'āvu', 'aavu', 'cow'));
      setState(PATHS.word('te-aavu'), 'draft')(t);
      steps(t, PATHS.hello).push(present('te-aavu'));
    });
    assert.deepEqual(modes(alpha, 'hello'), ['left out', 'left out']);
    assert.deepEqual(modes(alpha, 'more'), ['left out', 'left out']);
    assert.deepEqual(alpha.get('te-lesson-more')?.untaught.alpha, [AMMA, NANNA]);
  });

  test('the repeat rule covers the akshara of a decodable word', () => {
    // A left-out letters lesson takes away అ, so అమ్మ is no longer decodable.
    const map = states(setState(PATHS.word(NA), 'agent-checked'));
    assert.equal(map.get('te-lesson-doubled')?.strict, 'left out');
    assert.ok(map.get('te-lesson-doubled')?.untaught.strict.includes(AMMA));
  });

  test('case 7: an alpha pack keeps a listening step with no clip', () => {
    // te-lesson-letters has a listening step on MA. Its audio key has no entry.
    const map = states((t) => (rec(t, PATHS.word(MA)).audio = [KEY]), undefined, true);
    assert.deepEqual(modes(map, 'letters'), ['left out', 'draft']);
    assert.deepEqual(map.get('te-lesson-letters')?.clips, [
      { item: MA, key: KEY, status: 'missing' },
    ]);
  });

  test('case 8: a promotion of the last agent-checked record clears the draft state', () => {
    assert.deepEqual(modes(states(setState(PATHS.word(AKKA), 'agent-checked')), 'more'), [
      'left out',
      'draft',
    ]);
    assert.deepEqual(modes(states(), 'more'), ['verified', 'verified']);
  });

  test('the report has one line for each lesson, lowest verification first', () => {
    const tree = course();
    setState(PATHS.word(AKKA), 'draft')(tree);
    setState(PATHS.word(AMMA), 'agent-checked')(tree);
    const result = runTree(tree);
    assert.deepEqual(result.errors, [], 'no lesson state is a failure');
    const report = formatLessonStates(result.lessons).split('\n');
    assert.equal(report[0], 'Lessons: 4 (a strict pack keeps 1, an alpha pack keeps 3)');
    assert.equal(
      report.find((l) => l.includes('te-lesson-more')),
      '  te-lesson-more: strict left out, alpha left out; ' +
        'not native-verified: te-akka (draft), te-amma (agent-checked); ' +
        'not taught in a kept lesson (strict): te-amma, te-nanna',
    );
  });

  test('content with no lesson reports none', () => {
    assert.equal(formatLessonStates([]), 'Lessons: (none)');
  });
});
