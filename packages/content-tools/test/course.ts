/**
 * A small valid course: two speech lessons and two script lessons, all `native-verified`. It
 * gives no error and no warning. Each lesson fixture is one edit of it.
 */
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { language, repoRoot, reviewers, tags } from './helpers.ts';
import type { Json, Tree } from './helpers.ts';

const base = (type: string, id: string): Json => ({
  schema_version: 1,
  type,
  id,
  language: 'te',
});

/** A `native-verified` block. The cited row is answered in batch 1. */
export function verified(covers: string[], targets?: string[]): Json {
  return {
    state: 'native-verified',
    reviewer: 'ns-1',
    promoted_by: 'maintainer-1',
    evidence: [
      {
        batch: '2026-12-05-seed-batch',
        item: 'A1',
        reviewer: 'ns-1',
        covers,
        ...(targets ? { targets } : {}),
        revision: 1,
      },
    ],
    reopened: [],
  };
}

export function lexeme(
  id: string,
  script: string,
  iso: string,
  casual: string,
  gloss: string,
  extra: Json = {},
): Json {
  return {
    ...base('lexeme', id),
    script,
    romanization_iso15919: iso,
    romanization_casual: [casual],
    gloss_en: [gloss],
    part_of_speech: 'noun',
    register: 'neutral',
    verification: verified(['script', 'meaning', 'register', 'romanization'], [id]),
    revision: 1,
    ...extra,
  };
}

/** The clip text frame of the kind. A visarga needs none. */
function clipText(script: string, kind: string): Json {
  if (kind === 'visarga') return {};
  if (kind === 'virama') return { tts_text: 'అమ్మ' };
  const unit = kind === 'doubled' || kind === 'conjunct' ? `అ${script}` : script;
  return { tts_text: `${unit}, అమ్మ` };
}

export function akshara(id: string, script: string, kind: string, iso: string): Json {
  return lexeme(id, script, iso, iso.normalize('NFKD').replace(/\p{M}/gu, ''), `the unit ${id}`, {
    part_of_speech: 'akshara',
    akshara_kind: kind,
    ...clipText(script, kind),
  });
}

export const present = (...items: string[]): Json => ({
  kind: 'present',
  items,
  say_aloud: false,
});
export const quiz = (q: Json): Json => ({ kind: 'quiz', quiz: q });
export const recognition = (
  target: string,
  choices: string[],
  prompt = 'script',
  answer = 'gloss',
): Json => quiz({ type: 'recognition', target, prompt, answer, choices });

export const lesson = (id: string, strand: string, newItems: string[], steps: Json[]): Json => ({
  ...base('lesson', id),
  strand,
  title_en: 'A topic',
  new_items: newItems,
  steps,
});

export const AMMA = 'te-amma';
export const NANNA = 'te-nanna';
export const ANNA = 'te-anna';
export const AKKA = 'te-akka';
export const A = 'te-akshara-a';
export const MA = 'te-akshara-ma';
export const NA = 'te-akshara-na';
export const MMA = 'te-akshara-mma';

export const PATHS = {
  track: 'te/tracks/te-track-core.json',
  unit1: 'te/units/te-unit-one.json',
  unit2: 'te/units/te-unit-two.json',
  hello: 'te/lessons/te-lesson-hello.json',
  letters: 'te/lessons/te-lesson-letters.json',
  more: 'te/lessons/te-lesson-more.json',
  doubled: 'te/lessons/te-lesson-doubled.json',
  note: 'te/notes/te-note-sister.json',
  word: (id: string) => `te/lexemes/${id}.json`,
};

export function course(): Tree {
  const tree: Tree = new Map();
  tree.set('te/language.json', language);
  tree.set('reviewers.json', reviewers);
  tree.set('tags.json', tags);
  const batch = '2026-12-05-seed-batch.md';
  tree.set(`review/${batch}`, readFileSync(join(repoRoot, 'content', 'review', batch), 'utf8'));
  tree.set('te/sources/te-src-web.json', {
    ...base('source', 'te-src-web'),
    source_type: 'website',
    title: 'A word list',
    url: 'https://te.wiktionary.org/w/index.php?title=x&oldid=1',
    accessed: '2026-12-05',
  });
  const words = [
    lexeme(AMMA, 'అమ్మ', 'amma', 'amma', 'mother'),
    lexeme(NANNA, 'నాన్న', 'nānna', 'nanna', 'father'),
    lexeme(ANNA, 'అన్న', 'anna', 'anna', 'older brother'),
    lexeme(AKKA, 'అక్క', 'akka', 'akka', 'older sister'),
    akshara(A, 'అ', 'vowel', 'a'),
    akshara(MA, 'మ', 'consonant', 'ma'),
    akshara(NA, 'న', 'consonant', 'na'),
    akshara(MMA, 'మ్మ', 'doubled', 'mma'),
  ];
  for (const w of words) tree.set(PATHS.word(w.id as string), w);
  tree.set(PATHS.note, {
    ...base('note', 'te-note-sister'),
    revision: 1,
    text_en: 'Use this word for an older sister.',
    items: [AKKA],
    verification: verified(['note']),
  });
  tree.set(PATHS.track, {
    ...base('track', 'te-track-core'),
    title_en: 'Core',
    units: ['te-unit-one', 'te-unit-two'],
  });
  tree.set(PATHS.unit1, {
    ...base('unit', 'te-unit-one'),
    title_en: 'One',
    lessons: ['te-lesson-hello', 'te-lesson-letters'],
  });
  tree.set(PATHS.unit2, {
    ...base('unit', 'te-unit-two'),
    title_en: 'Two',
    lessons: ['te-lesson-more', 'te-lesson-doubled'],
  });
  tree.set(
    PATHS.hello,
    lesson(
      'te-lesson-hello',
      'speech',
      [AMMA, NANNA, ANNA],
      [
        present(AMMA, NANNA, ANNA),
        recognition(AMMA, [NANNA, ANNA]),
        recognition(NANNA, [AMMA, ANNA]),
        quiz({ type: 'recall', target: ANNA, prompt: 'gloss' }),
      ],
    ),
  );
  tree.set(
    PATHS.letters,
    lesson(
      'te-lesson-letters',
      'script',
      [A, MA, NA],
      [
        present(A, MA, NA),
        recognition(A, [MA, NA], 'script', 'audio'),
        quiz({ type: 'listening', target: MA, answer: 'script', choices: [A, NA] }),
        recognition(NA, [A, MA], 'script', 'audio'),
        quiz({ type: 'tracing', target: A }),
      ],
    ),
  );
  tree.set(
    PATHS.more,
    lesson(
      'te-lesson-more',
      'speech',
      [AKKA],
      [
        present(AKKA),
        { kind: 'note', note: 'te-note-sister' },
        recognition(AKKA, [AMMA, NANNA]),
        quiz({ type: 'matching', pairs: [AMMA, AKKA], left: 'script', right: 'gloss' }),
      ],
    ),
  );
  tree.set(
    PATHS.doubled,
    lesson(
      'te-lesson-doubled',
      'script',
      [MMA],
      [
        present(MMA),
        // అమ్మ is not shown in this strand: it is decodable (అ and మ్మ).
        recognition(AMMA, [A, MA], 'script', 'audio'),
        quiz({ type: 'matching', pairs: [A, NA], left: 'script', right: 'audio' }),
      ],
    ),
  );
  return structuredClone(tree);
}
