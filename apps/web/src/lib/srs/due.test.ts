// The cases of docs/specs/spaced-repetition.md section 7 for the due reviews of a lesson.
import { describe, expect, it } from 'vitest';
import type { UserEvent } from '../events/types';
import { answerPool } from '../lesson/answers';
import { indexRecords } from '../lesson/refs';
import type { DueReviewStep, Facet, LexemeRecord, Step } from '../lesson/types';
import { dueCount, dueHistory, lessonDueReviews, type CurrentLesson, type DueSound } from './due';

const NOW = Date.parse('2026-03-20T08:00:00.000Z');
const SOUND: DueSound = { soundSteps: true, voiceCanSay: () => true };

function word(id: string, more: object = {}) {
  return {
    type: 'lexeme',
    id,
    script: id,
    romanization_iso15919: id,
    romanization_casual: [id],
    part_of_speech: 'noun',
    verification: 'agent-checked',
    ...more,
  };
}

/** `te-w00` to `te-w59`. */
const REFS = Array.from({ length: 60 }, (_, i) => `te-w${String(i).padStart(2, '0')}`);
const [A, B, C] = REFS as [string, string, string];

function recognition(target: string, prompt: Facet = 'script', answer: Facet = 'gloss') {
  const quiz = { type: 'recognition' as const, target, prompt, answer, choices: ['te-w58'] };
  return { kind: 'quiz' as const, quiz };
}

const listening = (target: string): DueReviewStep => ({
  kind: 'quiz',
  quiz: { type: 'listening', target, answer: 'script', choices: ['te-w58'] },
});

const matching = (pairs: string[]): Step => ({
  kind: 'quiz',
  quiz: { type: 'matching', pairs, left: 'script', right: 'romanization' },
});

const lesson = (id: string, steps: Step[], draft = true) => ({ type: 'lesson', id, steps, draft });

/** The rows of a pack: the words, the lessons, and one track with one unit in the lesson order. */
function pack(lessons: ReturnType<typeof lesson>[], items: object[] = REFS.map((r) => word(r))) {
  return [
    ...items,
    ...lessons,
    { type: 'unit', id: 'te-unit-1', lessons: lessons.map((l) => l.id) },
    { type: 'track', id: 'te-track-core', units: ['te-unit-1'] },
  ];
}

let count = 0;
function event(type: string, payload: Record<string, unknown>, at: number): UserEvent {
  return {
    id: String(count++).padStart(6, '0'),
    userId: 'local',
    deviceId: 'test',
    type,
    v: 1,
    occurredAt: new Date(at).toISOString(),
    payload,
  };
}

const DAY = 86_400_000;

/** One review, `daysAgo` before now. A first review gives box 1, due 1 day later. */
function reviewed(
  itemRef: string,
  daysAgo = 5,
  promptFacet: Facet = 'script',
  answerFacet: Facet = 'gloss',
  quizType = 'recognition',
) {
  const payload = { itemRef, quizType, promptFacet, answerFacet, grade: 'correct' };
  return event('srs.reviewed', { ...payload, lessonId: 'te-old' }, NOW - daysAgo * DAY);
}

const done = (lessonId: string) => event('lesson.completed', { lessonId }, NOW - 5 * DAY);

/** A lesson that reviews nothing that the tests look at. */
const current = (more: Partial<CurrentLesson['lesson']> = {}, draft = true): CurrentLesson => ({
  lesson: { new_items: [], steps: [], ...more },
  draft,
});

function choose(
  events: UserEvent[],
  rows: object[],
  { sound = SOUND, now = current() }: { sound?: DueSound; now?: CurrentLesson } = {},
) {
  return lessonDueReviews(dueHistory(events, NOW), rows, sound, now);
}

const targets = (steps: DueReviewStep[]) => steps.map((s) => s.quiz.target);

describe('the due reviews of a lesson', () => {
  it('takes the 10 most overdue of 50 due cards', () => {
    const refs = REFS.slice(0, 50);
    const rows = pack([
      lesson(
        'te-old',
        refs.map((r) => recognition(r)),
      ),
    ]);
    // `te-w49` is the most overdue.
    const events = [done('te-old'), ...refs.map((r, i) => reviewed(r, 2 + i))];

    expect(targets(choose(events, rows))).toEqual(refs.slice(40).reverse());
    expect(dueCount(events, NOW, rows, SOUND)).toBe(50);
  });

  it('has none for a card that is not due yet, and none with no events', () => {
    const rows = pack([lesson('te-old', [recognition(A)])]);
    expect(choose([done('te-old'), reviewed(A, 0)], rows)).toEqual([]);
    expect(choose([], rows)).toEqual([]);
  });

  it('copies the authored step with its choices unchanged', () => {
    const rows = pack([lesson('te-old', [recognition(A)])]);
    expect(choose([done('te-old'), reviewed(A)], rows)).toEqual([recognition(A)]);
  });

  it('does not use a lesson that was never completed', () => {
    const rows = pack([lesson('te-old', [recognition(A)])]);
    const started = event('lesson.started', { lessonId: 'te-old' }, NOW - DAY);
    expect(choose([started, reviewed(A)], rows)).toEqual([]);
  });

  it('does not count a completion that the server rejected', () => {
    const rows = pack([lesson('te-old', [recognition(A)])]);
    expect(choose([{ ...done('te-old'), rejected: 'bad' }, reviewed(A)], rows)).toEqual([]);
  });

  it('keeps a lesson as a source after a reset', () => {
    const rows = pack([lesson('te-old', [recognition(A)])]);
    const reset = event('lesson.reset', { lessonId: 'te-old' }, NOW - DAY);
    expect(targets(choose([done('te-old'), reset, reviewed(A)], rows))).toEqual([A]);
  });

  it('takes the last step in track order with the facets of the latest review', () => {
    const first = recognition(A, 'script', 'gloss');
    const second = { ...recognition(A, 'script', 'gloss') };
    second.quiz = { ...second.quiz, choices: ['te-w59'] };
    const other = recognition(A, 'gloss', 'script');
    // The track order is `te-b` then `te-a`, not the order of the IDs.
    const rows = pack([lesson('te-b', [first]), lesson('te-a', [second, other])]);
    const events = [done('te-a'), done('te-b'), reviewed(A)];

    expect(choose(events, rows)).toEqual([second]);
  });

  it.each([
    ['no step', 'recognition', 'audio', 'gloss'],
    ['a matching review', 'matching', 'script', 'romanization'],
  ] as const)(
    'takes the last step of the item when %s has the facets of the card',
    (_name, type, prompt, answer) => {
      const last = recognition(A, 'gloss', 'script');
      const rows = pack([lesson('te-old', [recognition(A), last])]);
      const events = [done('te-old'), reviewed(A, 5, prompt, answer, type)];

      expect(choose(events, rows)).toEqual([last]);
    },
  );

  it('does not use a lesson that no unit lists', () => {
    const rows = [
      ...pack([lesson('te-old', [recognition(A)])]),
      lesson('te-retired', [recognition(B)]),
    ];
    const events = [done('te-old'), done('te-retired'), reviewed(A), reviewed(B)];

    expect(targets(choose(events, rows))).toEqual([A]);
  });

  it('does not offer a ref that the pack does not have, or one that is superseded', () => {
    const rows = [
      ...pack([lesson('te-old', [recognition('te-gone'), recognition('te-retired')])]),
      { type: 'alias', id: 'te-retired', superseded_by: A },
    ];
    const events = [done('te-old'), reviewed('te-gone'), reviewed('te-retired')];

    expect(choose(events, rows)).toEqual([]);
  });

  it('does not offer an item that only a matching step quizzes', () => {
    const rows = pack([lesson('te-old', [matching([A, B])])]);
    const events = [done('te-old'), reviewed(A, 5, 'script', 'romanization', 'matching')];

    expect(choose(events, rows)).toEqual([]);
    expect(dueCount(events, NOW, rows, SOUND)).toBe(0);
  });

  it.each<[string, Partial<CurrentLesson['lesson']>]>([
    ['is a new item', { new_items: [A] }],
    ['is a quiz target', { steps: [recognition(A)] }],
    ['is a tracing target', { steps: [{ kind: 'quiz', quiz: { type: 'tracing', target: A } }] }],
    ['is in a matching pair', { steps: [matching([A, C])] }],
  ])('leaves out an item that %s of the current lesson', (_name, more) => {
    const rows = pack([lesson('te-old', [recognition(A), recognition(B)])]);
    const events = [done('te-old'), reviewed(A), reviewed(B)];

    expect(targets(choose(events, rows, { now: current(more) }))).toEqual([B]);
    // The count has no current lesson.
    expect(dueCount(events, NOW, rows, SOUND)).toBe(2);
  });

  it('does not use a typing step as a source step', () => {
    const typed: Step = { kind: 'quiz', quiz: { type: 'typing', target: A, prompt: 'gloss' } };
    const rows = pack([lesson('te-old', [typed, recognition(B)])]);
    const events = [done('te-old'), reviewed(A), reviewed(B)];

    expect(targets(choose(events, rows))).toEqual([B]);
    expect(dueCount(events, NOW, rows, SOUND)).toBe(1);
  });

  it('keeps a due card whose item is only the target of a typing step of the current lesson', () => {
    const rows = pack([lesson('te-old', [recognition(A), recognition(B)])]);
    const events = [done('te-old'), reviewed(A), reviewed(B)];
    const typed: Step = { kind: 'quiz', quiz: { type: 'typing', target: A, prompt: 'audio' } };

    expect(targets(choose(events, rows, { now: current({ steps: [typed] }) }))).toEqual([A, B]);
  });

  it('does not leave out an item that the current lesson only offers as a choice', () => {
    const rows = pack([lesson('te-old', [recognition('te-w58')])]);
    const events = [done('te-old'), reviewed('te-w58')];

    expect(targets(choose(events, rows, { now: current({ steps: [recognition(A)] }) }))).toEqual([
      'te-w58',
    ]);
  });
});

describe('audio due reviews', () => {
  const audio = REFS.slice(0, 10);
  const rows = pack([lesson('te-old', [...audio.map(listening), recognition('te-w20')])]);
  const events = [
    done('te-old'),
    // The audio cards are the most overdue.
    ...audio.map((r) => reviewed(r, 9, 'audio', 'script', 'listening')),
    reviewed('te-w20'),
  ];

  it.each<[string, DueSound]>([
    ['"Sound steps" is off', { soundSteps: false, voiceCanSay: () => true }],
    ['the device cannot play them', { soundSteps: true, voiceCanSay: () => false }],
  ])('are not offered when %s, and other cards take the places', (_name, sound) => {
    expect(targets(choose(events, rows, { sound }))).toEqual(['te-w20']);
    expect(dueCount(events, NOW, rows, sound)).toBe(1);
  });

  it('are offered with no device voice when the pack has a clip of the item', () => {
    const clipped = pack(
      [
        lesson(
          'te-old',
          audio.map((target) => listening(target)),
        ),
      ],
      REFS.map((r) => word(r, r === A ? { clip: { url: 'a', synthetic: true } } : {})),
    );
    const silent: DueSound = { soundSteps: true, voiceCanSay: () => false };
    expect(targets(choose(events, clipped, { sound: silent }))).toContain(A);
    expect(dueCount(events, NOW, clipped, silent)).toBe(1);
  });

  it('are offered when the voice can say the item', () => {
    const clip: DueSound = {
      soundSteps: true,
      voiceCanSay: (ref) => ref === A || ref === 'te-w58',
    };
    expect(targets(choose(events, rows, { sound: clip }))).toEqual([A, 'te-w20']);
  });

  it('need no audio for a choice of an audio prompt, which the learner cannot play', () => {
    const only: DueSound = { soundSteps: true, voiceCanSay: (ref) => ref === B };
    const step = recognition(B, 'audio', 'script');
    const own = [done('te-old'), reviewed(B)];

    expect(choose(own, pack([lesson('te-old', [step])]), { sound: only })).toEqual([step]);
  });

  it('need audio for each choice of an audio answer', () => {
    const only: DueSound = { soundSteps: true, voiceCanSay: (ref) => ref === B };
    const step = recognition(B, 'script', 'audio');
    const own = [done('te-old'), reviewed(B)];
    const one = pack([lesson('te-old', [step])]);

    expect(choose(own, one, { sound: only })).toEqual([]);
    expect(choose(own, one)).toEqual([step]);
  });

  it('need no audio for the accepted refs of a recall step', () => {
    const only: DueSound = { soundSteps: true, voiceCanSay: (ref) => ref === B };
    const step: DueReviewStep = {
      kind: 'quiz',
      quiz: { type: 'recall', target: B, prompt: 'audio', accepts: [C] },
    };
    const own = [done('te-old'), reviewed(B)];

    expect(choose(own, pack([lesson('te-old', [step])]), { sound: only })).toEqual([step]);
  });
});

describe('draft and strict packs', () => {
  const rows = pack([
    lesson('te-checked', [recognition(A)], false),
    lesson('te-draft', [recognition(B)], true),
  ]);
  const events = [done('te-checked'), done('te-draft'), reviewed(A), reviewed(B)];

  it('copies no step of a draft lesson into a lesson that is not a draft', () => {
    expect(targets(choose(events, rows, { now: current({}, false) }))).toEqual([A]);
  });

  it('copies steps of both kinds into a draft lesson', () => {
    expect(targets(choose(events, rows))).toEqual([A, B]);
  });

  it('counts a card with only draft-lesson steps', () => {
    expect(dueCount(events, NOW, rows, SOUND)).toBe(2);
  });

  it('takes a lesson with no flag as a draft', () => {
    const noFlag = rows.map((r) => ('draft' in r ? { ...r, draft: undefined } : r));
    expect(choose(events, noFlag, { now: current({}, false) })).toEqual([]);
  });

  it('needs a native-verified item in a strict pack, and a form counts by its lexeme', () => {
    const form = { id: 'te-form', kind: 'plural', script: 'x', romanization_casual: ['x'] };
    const items = [
      word(A),
      word(B, { verification: 'native-verified' }),
      word(C, { verification: 'native-verified', forms: [form] }),
    ];
    const strict = pack(
      [lesson('te-old', [recognition(A), recognition(B), recognition('te-form')], false)],
      items,
    );
    const own = [done('te-old'), reviewed(A), reviewed(B), reviewed('te-form')];

    expect(targets(choose(own, strict, { now: current({}, false) }))).toEqual(['te-form', B]);
  });
});

// docs/specs/lessons.md section 10.
describe('a copied step in the answer-conflict pool', () => {
  it('adds its target, and not its choices', () => {
    const rows = pack([lesson('te-old', [recognition(A)])]);
    const due = choose([done('te-old'), reviewed(A)], rows);
    const index = indexRecords(REFS.map((r) => word(r)) as unknown as LexemeRecord[]);

    expect(due).toEqual([recognition(A)]);
    expect(answerPool(due, index).map((set) => set.id)).toEqual([A]);
  });
});
