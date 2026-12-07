/**
 * Test data for the lesson engine and, later, the lesson player. Only tests import it: production
 * code must not import from `src/test/`. It is not course content: no
 * native speaker verified this selection, and the note text does not exist.
 * `stubCompare` stands in for `compareAnswer` until `lang-te` has it. Do not ship either.
 */
import type {
  CompareAnswer,
  ContentRecord,
  DueReviewStep,
  Lesson,
  LessonInput,
  LexemeRecord,
} from '../lib/lesson/types';

function lexeme(
  id: string,
  script: string,
  iso: string,
  casual: string[],
  more: Partial<LexemeRecord> = {},
): LexemeRecord {
  return {
    type: 'lexeme',
    id,
    script,
    romanization_iso15919: iso,
    romanization_casual: casual,
    part_of_speech: 'noun',
    ...more,
  };
}

export const records: ContentRecord[] = [
  lexeme('te-amma', 'అమ్మ', 'amma', ['amma']),
  lexeme('te-akka', 'అక్క', 'akka', ['akka']),
  lexeme('te-anna', 'అన్న', 'anna', ['anna']),
  lexeme('te-kaalu', 'కాలు', 'kālu', ['kaalu', 'kalu']),
  lexeme('te-kannu', 'కన్ను', 'kannu', ['kannu'], {
    forms: [
      {
        id: 'te-kannu-plural',
        kind: 'plural',
        script: 'కళ్ళు',
        romanization_iso15919: 'kaḷḷu',
        romanization_casual: ['kallu'],
      },
    ],
  }),
  lexeme('te-akshara-a', 'అ', 'a', ['a'], { part_of_speech: 'akshara' }),
  { type: 'note', id: 'te-note-family', items: ['te-amma', 'te-akka'] },
];

/** One step of each step kind and each v1 quiz type. */
export const lesson: Lesson = {
  type: 'lesson',
  id: 'te-lesson-fixture',
  language: 'te',
  strand: 'speech',
  title_en: 'Fixture lesson',
  new_items: ['te-amma', 'te-akka', 'te-anna'],
  steps: [
    { kind: 'present', items: ['te-amma', 'te-akka', 'te-anna'], say_aloud: true },
    { kind: 'note', note: 'te-note-family' },
    {
      kind: 'quiz',
      quiz: {
        type: 'recognition',
        target: 'te-amma',
        prompt: 'script',
        answer: 'gloss',
        choices: ['te-akka', 'te-anna'],
      },
    },
    {
      kind: 'quiz',
      quiz: {
        type: 'listening',
        target: 'te-akka',
        answer: 'script',
        choices: ['te-amma', 'te-anna'],
      },
    },
    {
      kind: 'quiz',
      quiz: {
        type: 'matching',
        pairs: ['te-amma', 'te-akka', 'te-anna'],
        left: 'script',
        right: 'gloss',
      },
    },
    { kind: 'quiz', quiz: { type: 'recall', target: 'te-anna', prompt: 'gloss' } },
    { kind: 'quiz', quiz: { type: 'tracing', target: 'te-akshara-a' } },
  ],
};

export const dueReviews: DueReviewStep[] = [
  { kind: 'quiz', quiz: { type: 'recall', target: 'te-kaalu', prompt: 'gloss' } },
];

export function fixtureInput(more: Partial<LessonInput> = {}): LessonInput {
  return { lesson, records, dueReviews: [], seed: 7, ...more };
}

/** Exact script, listed spellings and the pool rule. No `near`, no normalization of marks. */
export const stubCompare: CompareAnswer = (input, expected, accepted, opts) => {
  if (input === expected) return { kind: 'exact' };
  if (accepted.includes(input)) return { kind: 'variant', matched: input };
  const inTarget = [...opts.romanizations, opts.iso].includes(input);
  const siblings = (opts.otherAcceptSets ?? [])
    .filter((set) => set.romanizations.includes(input))
    .map((set) => set.id);
  if (siblings.length > 0) return { kind: 'ambiguous', siblings, inTarget };
  if (inTarget) return { kind: 'variant', matched: input };
  return { kind: 'wrong', expected, diff: [] };
};
