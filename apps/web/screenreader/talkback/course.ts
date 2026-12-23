// The course and the saved progress of the sample tests. The lesson is the fixture of the browser
// tests (e2e/lib/lesson.ts). It is test data, not course content.
import { fixture, LESSON_ID } from '../../e2e/lib/lesson';
import type { Lesson } from '../../src/lib/lesson/types';
import type { Row, SavedEvent } from './stub.ts';

const EARLIER_ID = 'te-lesson-earlier';

/** Two words that only the earlier lesson asks. TalkBack says their English meanings. */
const WORDS = [
  { id: 'te-sr-river', script: 'నది', romanization: 'nadi', gloss: 'river' },
  { id: 'te-sr-hill', script: 'కొండ', romanization: 'konda', gloss: 'mountain' },
];

const earlier: Lesson = {
  type: 'lesson',
  id: EARLIER_ID,
  language: 'te',
  strand: 'speech',
  title_en: 'Earlier lesson',
  new_items: [],
  steps: WORDS.map((word, i) => ({
    kind: 'quiz',
    quiz: {
      type: 'recognition',
      target: word.id,
      prompt: 'script',
      answer: 'gloss',
      choices: [WORDS[(i + 1) % WORDS.length]!.id],
    },
  })),
};

const groups = [
  { type: 'track', id: 'te-track-core', title_en: 'Core', units: ['te-unit-test'] },
  { type: 'unit', id: 'te-unit-test', title_en: 'Unit', lessons: [EARLIER_ID, LESSON_ID] },
];

/**
 * A pack with the earlier lesson and the fixture lesson. Both are drafts: the app then needs no
 * verified item (docs/specs/spaced-repetition.md section 6).
 */
export const course: Row[] = [
  ...groups,
  ...[earlier, fixture.lesson].map((lesson) => ({ ...lesson, language: undefined, draft: true })),
  ...fixture.records,
  ...WORDS.map((word) => ({
    type: 'lexeme',
    id: word.id,
    script: word.script,
    romanization_iso15919: word.romanization,
    romanization_casual: [word.romanization],
    part_of_speech: 'noun',
    gloss_en: [word.gloss],
  })),
];

/** The learner completed the earlier lesson 5 days ago, so both of its words are due. */
export function progress(now = Date.now()): SavedEvent[] {
  const start = now - 5 * 86_400_000;
  return [
    { type: 'lesson.completed', payload: { lessonId: EARLIER_ID }, occurredAt: new Date(start) },
    ...WORDS.map((word, i): SavedEvent => ({
      type: 'srs.reviewed',
      payload: {
        itemRef: word.id,
        quizType: 'recognition',
        promptFacet: 'script',
        answerFacet: 'gloss',
        grade: 'correct',
        lessonId: EARLIER_ID,
      },
      occurredAt: new Date(start + (i + 1) * 1000),
    })),
  ];
}
