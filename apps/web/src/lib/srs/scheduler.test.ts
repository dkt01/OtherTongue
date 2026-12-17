import { afterEach, describe, expect, it, vi } from 'vitest';
import type { UserEvent } from '../events/types';
import { seededRandom, shuffle } from '../lesson/random';
import type { Facet } from '../lesson/types';
import {
  dueCards,
  GRACE_MS,
  INTERVAL_DAYS,
  MAX_DUE_IN_LESSON,
  schedule,
  type Card,
  type Grade,
  type SrsReviewedPayload,
} from './scheduler';

const HOUR = 3_600_000;
const DAY = 24 * HOUR;
const T0 = Date.parse('2026-03-01T08:00:00.000Z');

let serial = 0;
function ev(
  at: number,
  grade: Grade,
  more: Partial<SrsReviewedPayload> = {},
  event: Partial<UserEvent> = {},
): UserEvent {
  return {
    id: `id-${String(++serial).padStart(6, '0')}`,
    userId: 'local',
    deviceId: 'd1',
    type: 'srs.reviewed',
    v: 1,
    occurredAt: new Date(at).toISOString(),
    payload: {
      itemRef: 'te-amma',
      quizType: 'recognition',
      promptFacet: 'script',
      answerFacet: 'gloss',
      grade,
      lessonId: 'te-lesson-1',
      ...more,
    },
    ...event,
  };
}

function withoutLessonId(event: UserEvent): UserEvent {
  delete event.payload['lessonId'];
  return event;
}

const card = (events: UserEvent[], ref = 'te-amma'): Card | undefined => schedule(events).get(ref);

/** `correct` reviews, each at the due time of the one before, until the card is in `box`. */
function toBox(box: number): { events: UserEvent[]; due: number } {
  const events = [ev(T0, 'correct')];
  let due = T0 + DAY;
  for (let b = 2; b <= box; b++) {
    events.push(ev(due, 'correct'));
    due += INTERVAL_DAYS[b - 1]! * DAY;
  }
  return { events, due };
}

afterEach(() => {
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

describe('constants', () => {
  it('match the table of the spec', () => {
    expect(INTERVAL_DAYS).toEqual([1, 3, 7, 14, 30, 60, 120]);
    expect(GRACE_MS).toBe(12 * HOUR);
    expect(MAX_DUE_IN_LESSON).toBe(10);
  });
});

describe('transitions', () => {
  it.each(['correct', 'hint', 'wrong'] as const)('enrolls a ref in box 1 on %s', (grade) => {
    expect(card([ev(T0, grade)])).toEqual({
      itemRef: 'te-amma',
      box: 1,
      due: T0 + DAY,
      facets: { prompt: 'script', answer: 'gloss' },
    });
  });

  it('moves up one box at each on-time correct and stays in box 7', () => {
    for (let box = 1; box <= 7; box++) {
      const { events, due } = toBox(box);
      expect(card(events)).toMatchObject({ box, due });
    }
    const { events, due } = toBox(7);
    expect(card([...events, ev(due, 'correct')])).toMatchObject({ box: 7, due: due + 120 * DAY });
  });

  it('counts a correct at due - GRACE as on time, and 1 ms before it as early', () => {
    const { events, due } = toBox(3);
    const onTime = due - GRACE_MS;
    expect(card([...events, ev(onTime, 'correct')])).toMatchObject({
      box: 4,
      due: onTime + 14 * DAY,
    });
    expect(card([...events, ev(onTime - 1, 'correct')])).toMatchObject({ box: 3, due });
  });

  it.each([
    [1, 'hint', 1],
    [7, 'hint', 6],
    [1, 'wrong', 1],
    [7, 'wrong', 1],
  ] as const)('from box %i, %s gives box %i', (from, grade, to) => {
    const { events, due } = toBox(from);
    // Early on purpose: `hint` and `wrong` apply at any time.
    const at = due - GRACE_MS - HOUR;
    expect(card([...events, ev(at, grade)])).toMatchObject({
      box: to,
      due: at + INTERVAL_DAYS[to - 1]! * DAY,
    });
  });

  it('does not move a new item up when one lesson quizzes it again', () => {
    const events = [ev(T0, 'correct'), ev(T0 + 60_000, 'correct'), ev(T0 + 120_000, 'correct')];
    expect(card(events)).toMatchObject({ box: 1, due: T0 + DAY });
  });

  it('gives no bonus and no reset after a long break', () => {
    const { events, due } = toBox(2);
    const late = due + 300 * DAY;
    expect(card([...events, ev(late, 'correct')])).toMatchObject({ box: 3, due: late + 7 * DAY });
  });
});

describe('worked examples of the spec (section 3)', () => {
  // Box 3, due 2026-03-20T08:00:00.000Z: enrolled, then up twice, the last time on 03-13.
  const box3 = () => [
    ev(Date.parse('2026-03-09T08:00:00.000Z'), 'correct'),
    ev(Date.parse('2026-03-10T08:00:00.000Z'), 'correct'),
    ev(Date.parse('2026-03-13T08:00:00.000Z'), 'correct'),
  ];
  const after = (events: UserEvent[]) => {
    const c = card(events)!;
    return [c.box, new Date(c.due).toISOString()];
  };

  it('starts from the card of the table', () => {
    expect(after(box3())).toEqual([3, '2026-03-20T08:00:00.000Z']);
  });

  it('enrolls on a first wrong review', () => {
    const first = ev(Date.parse('2026-03-01T08:00:00.000Z'), 'wrong');
    expect(after([first])).toEqual([1, '2026-03-02T08:00:00.000Z']);
  });

  it.each([
    ['correct, on time', 'correct', '2026-03-19T20:00:00.000Z', 4, '2026-04-02T20:00:00.000Z'],
    ['correct, early', 'correct', '2026-03-19T19:59:59.999Z', 3, '2026-03-20T08:00:00.000Z'],
    ['hint', 'hint', '2026-03-15T09:00:00.000Z', 2, '2026-03-18T09:00:00.000Z'],
    ['wrong', 'wrong', '2026-03-25T09:00:00.000Z', 1, '2026-03-26T09:00:00.000Z'],
  ] as const)('row "%s"', (_row, grade, at, box, due) => {
    expect(after([...box3(), ev(Date.parse(at), grade)])).toEqual([box, due]);
  });
});

describe('latest-review facets', () => {
  const listening = {
    quizType: 'listening',
    promptFacet: 'audio',
    answerFacet: 'script',
  } as const;
  const matching = {
    quizType: 'matching',
    promptFacet: 'script',
    answerFacet: 'romanization',
  } as const;

  it('replaces them on an early correct', () => {
    expect(card([ev(T0, 'correct'), ev(T0 + HOUR, 'correct', listening)])?.facets).toEqual({
      prompt: 'audio',
      answer: 'script',
    });
  });

  it('replaces them on a matching review, which also moves the box', () => {
    const events = [ev(T0, 'correct', listening), ev(T0 + DAY, 'correct', matching)];
    expect(card(events)).toMatchObject({
      box: 2,
      facets: { prompt: 'script', answer: 'romanization' },
    });
    expect(card([...events, ev(T0 + 2 * DAY, 'wrong', listening)])).toMatchObject({
      box: 1,
      facets: { prompt: 'audio', answer: 'script' },
    });
  });

  it('replaces them on an early correct matching review', () => {
    expect(card([ev(T0, 'correct', listening), ev(T0 + HOUR, 'correct', matching)])).toMatchObject({
      box: 1,
      due: T0 + DAY,
      facets: { prompt: 'script', answer: 'romanization' },
    });
  });

  it('takes them from a first matching review', () => {
    expect(card([ev(T0, 'correct', matching)])?.facets).toEqual({
      prompt: 'script',
      answer: 'romanization',
    });
  });
});

describe('unit of review', () => {
  it('makes one card for each pair of a matching step', () => {
    const events = ['te-amma', 'te-akka', 'te-anna'].map((itemRef) =>
      ev(T0, 'correct', { itemRef, quizType: 'matching' }),
    );
    expect([...schedule(events).keys()]).toEqual(['te-amma', 'te-akka', 'te-anna']);
  });

  it('keeps a form and its lexeme apart', () => {
    const cards = schedule([
      ev(T0, 'correct', { itemRef: 'te-kannu' }),
      ev(T0 + DAY, 'correct', { itemRef: 'te-kannu-plural' }),
    ]);
    expect(cards.get('te-kannu')).toMatchObject({ box: 1, due: T0 + DAY });
    expect(cards.get('te-kannu-plural')).toMatchObject({ box: 1, due: T0 + 2 * DAY });
  });

  it('uses one card for all quiz types and facets of a ref', () => {
    const cards = schedule([
      ev(T0, 'correct'),
      ev(T0 + DAY, 'correct', {
        quizType: 'recall',
        promptFacet: 'gloss',
        answerFacet: 'script',
      }),
    ]);
    expect(cards.size).toBe(1);
    expect(cards.get('te-amma')?.box).toBe(2);
  });
});

describe('event selection and order', () => {
  it('gives no card for no events', () => {
    expect(schedule([]).size).toBe(0);
  });

  it('replays by occurredAt, not by arrival or serverSeq', () => {
    const first = ev(T0, 'correct', {}, { serverSeq: 9 });
    const second = ev(T0 + DAY, 'wrong', {}, { serverSeq: 1 });
    const third = ev(T0 + 2 * DAY, 'correct', {}, { serverSeq: 5 });
    expect(card([third, first, second])).toMatchObject({ box: 2, due: T0 + 5 * DAY });
  });

  it('breaks a tie on occurredAt by ID in code unit order', () => {
    const { events, due } = toBox(2);
    // "Z" is before "a" in code unit order, and after it in many locales.
    const hint = ev(due, 'hint', {}, { id: 'Z' });
    const correct = ev(due, 'correct', {}, { id: 'a' });
    // `hint` first: box 1, then an early `correct`. The other order would end in box 2.
    expect(card([correct, hint, ...events])).toMatchObject({ box: 1 });
  });

  it('compares times as numbers', () => {
    // As text, ".500Z" sorts before "Z".
    const wrong = ev(0, 'wrong', {}, { occurredAt: '2026-01-01T00:00:00Z' });
    const hint = ev(0, 'hint', {}, { occurredAt: '2026-01-01T00:00:00.500Z' });
    expect(card([hint, wrong])?.due).toBe(Date.parse('2026-01-02T00:00:00.500Z'));
  });

  it('accepts the short time forms of the shared parser', () => {
    const at = ev(0, 'correct', {}, { occurredAt: '2026-01-01T00:00Z' });
    expect(card([at])?.due).toBe(Date.parse('2026-01-02T00:00:00.000Z'));
  });

  it('counts a duplicate ID once', () => {
    // A second `hint` would move the card down again, so this fails without deduplication.
    const { events, due } = toBox(3);
    const hint = ev(due, 'hint');
    expect(card([...events, hint, { ...hint }, hint])).toMatchObject({ box: 2 });
  });

  const later = T0 + 2 * DAY;
  it.each<[string, UserEvent]>([
    ['a rejected event', ev(later, 'wrong', {}, { rejected: 'invalid_payload' })],
    ['an unknown version', ev(later, 'wrong', {}, { v: 2 })],
    ['another event type', ev(later, 'wrong', {}, { type: 'quiz.answered' })],
    ['a time with an offset', ev(later, 'wrong', {}, { occurredAt: '2026-03-03T08:00+05:30' })],
    ['a time that is not a date', ev(later, 'wrong', {}, { occurredAt: 'yesterday' })],
    ['no payload', ev(later, 'wrong', {}, { payload: undefined as never })],
    ['a null payload', ev(later, 'wrong', {}, { payload: null as never })],
    ['an array as payload', ev(later, 'wrong', {}, { payload: [] as never })],
    ['no lessonId', withoutLessonId(ev(later, 'wrong'))],
    ['a lessonId with a space', ev(later, 'wrong', { lessonId: 'Lesson 1' })],
    ['a lessonId of 65 characters', ev(later, 'wrong', { lessonId: 'a'.repeat(65) })],
    ['a number as lessonId', ev(later, 'wrong', { lessonId: 7 as never })],
    ['an extra field', ev(later, 'wrong', { extra: true } as never)],
    ['no quizType', ev(later, 'wrong', { quizType: undefined })],
    ['an itemRef with a space', ev(later, 'wrong', { itemRef: 'Te Amma' })],
    ['an itemRef of 65 characters', ev(later, 'wrong', { itemRef: 'a'.repeat(65) })],
    ['a number as itemRef', ev(later, 'wrong', { itemRef: 7 as never })],
    ['a tracing quizType', ev(later, 'wrong', { quizType: 'tracing' as never })],
    ['an unknown prompt facet', ev(later, 'wrong', { promptFacet: 'video' as Facet })],
    ['an array as prompt facet', ev(later, 'wrong', { promptFacet: ['script'] as never })],
    ['no answer facet', ev(later, 'wrong', { answerFacet: undefined })],
    ['two equal facets', ev(later, 'wrong', { promptFacet: 'gloss', answerFacet: 'gloss' })],
    ['a skipped grade', ev(later, 'skipped' as Grade)],
    ['an inherited name as grade', ev(later, 'toString' as Grade)],
  ])('skips %s', (_name, bad) => {
    const base = [ev(T0, 'correct'), ev(T0 + DAY, 'correct')];
    expect(card(base)?.box).toBe(2);
    expect(schedule([bad, ...base])).toEqual(schedule(base));
  });

  it('accepts an itemRef and a lessonId of 64 characters', () => {
    const id = 'a'.repeat(64);
    expect(card([ev(T0, 'correct', { itemRef: id, lessonId: id })], id)?.box).toBe(1);
  });

  it('does not change its input', () => {
    const events = [ev(T0 + DAY, 'correct'), ev(T0, 'correct')];
    const copy = structuredClone(events);
    schedule(events);
    expect(events).toEqual(copy);
  });

  it('reads no clock and no random source', () => {
    const events = [ev(T0, 'correct'), ev(T0 + DAY, 'correct')];
    const fail = (): never => {
      throw new Error('not pure');
    };
    // `new Date()` and `Date()` read the clock too, without a call to `Date.now`.
    class NoClock extends Date {
      constructor(...args: [] | [string | number]) {
        if (args.length === 0) fail();
        super(...(args as [number]));
      }
      static override now = fail;
    }
    vi.stubGlobal('Date', NoClock);
    vi.spyOn(performance, 'now').mockImplementation(fail);
    vi.spyOn(Math, 'random').mockImplementation(fail);
    expect(dueCards(schedule(events), T0 + 10 * DAY)).toHaveLength(1);
  });
});

describe('properties over random review histories', () => {
  const grades: Grade[] = ['correct', 'hint', 'wrong'];
  const quizTypes = ['recognition', 'recall', 'listening', 'matching'] as const;
  const facets: Facet[] = ['script', 'audio', 'gloss', 'romanization'];

  function history(seed: number): { random: () => number; events: UserEvent[] } {
    const random = seededRandom(seed);
    const pick = <T>(items: readonly T[]) => items[Math.floor(random() * items.length)]!;
    const events: UserEvent[] = [];
    for (let i = 0; i < 300; i++) {
      const prompt = pick(facets);
      events.push(
        // Few distinct times, so many events tie and the ID breaks the tie.
        ev(
          T0 + Math.floor(random() * 120) * 6 * HOUR,
          pick(grades),
          {
            itemRef: `te-item-${Math.floor(random() * 12)}`,
            quizType: pick(quizTypes),
            promptFacet: prompt,
            answerFacet: pick(facets.filter((f) => f !== prompt)),
          },
          {
            id: `${Math.floor(random() * 1e9)}-${i}`,
            ...(random() < 0.05 ? { rejected: 'x' } : {}),
          },
        ),
      );
    }
    return { random, events };
  }

  it.each([1, 2, 3, 4, 5])('gives the same schedule in any arrival order (seed %i)', (seed) => {
    const { random, events } = history(seed);
    // Map equality ignores order, so compare the entries: key order must match too.
    const expected = [...schedule(events)];
    for (let i = 0; i < 100; i++) {
      const arrival = shuffle(events, random);
      // Some events arrive twice, as after a repeated sync.
      const again = arrival.filter(() => random() < 0.1);
      expect([...schedule([...arrival, ...again])]).toEqual(expected);
    }
  });

  it('keeps each box from 1 to 7 and each due time a whole number', () => {
    for (let seed = 10; seed < 30; seed++) {
      for (const c of schedule(history(seed).events).values()) {
        expect(c.box).toBeGreaterThanOrEqual(1);
        expect(c.box).toBeLessThanOrEqual(7);
        expect(Number.isSafeInteger(c.due)).toBe(true);
      }
    }
  });

  it('gives the same schedule without the rejected events', () => {
    const { events } = history(99);
    expect(events.some((e) => e.rejected)).toBe(true);
    expect([...schedule(events)]).toEqual([...schedule(events.filter((e) => !e.rejected))]);
  });

  it('gives the same schedule without the events that have a bad payload', () => {
    const { random, events } = history(7);
    const expected = [...schedule(events)];
    // Copies of good events, each with a new ID and a lessonId or a field that the schema rejects.
    const bad = events.map((e, i) => ({
      ...e,
      id: `bad-${i}`,
      payload: { ...e.payload, ...(random() < 0.5 ? { lessonId: '' } : { extra: 1 }) },
    }));
    expect([...schedule(shuffle([...events, ...bad], random))]).toEqual(expected);
  });

  it('does not use quizType or lessonId to make a card', () => {
    const { events } = history(8);
    const other = events.map((e) => ({
      ...e,
      payload: { ...e.payload, quizType: 'recall', lessonId: 'te-lesson-2' },
    }));
    expect([...schedule(other)]).toEqual([...schedule(events)]);
  });
});

describe('srs.reviewed v2 (letter names)', () => {
  it('schedules as the same v1 event does', () => {
    const v1 = ev(T0, 'correct');
    const v2 = { ...v1, v: 2, payload: { ...v1.payload, variant: 'non-visual' } };
    expect(card([v2])).toEqual(card([v1]));
    expect(card([v2])).toBeDefined();
  });

  it('skips an unknown version', () => {
    const v1 = ev(T0, 'correct');
    const v3 = { ...v1, v: 3, payload: { ...v1.payload, variant: 'non-visual' } };
    expect(card([v3])).toBeUndefined();
  });
});

describe('dueCards', () => {
  const at = (itemRef: string, due: number): [string, Card] => [
    itemRef,
    { itemRef, box: 1, due, facets: { prompt: 'script', answer: 'gloss' } },
  ];

  it('includes a card from due - GRACE and not 1 ms before', () => {
    const cards = new Map([at('te-amma', T0)]);
    expect(dueCards(cards, T0 - GRACE_MS - 1)).toEqual([]);
    expect(dueCards(cards, T0 - GRACE_MS)).toHaveLength(1);
  });

  it('sorts by due time, then by item ref in code unit order', () => {
    const cards = new Map([at('b', T0), at('a-10', T0), at('c', T0 - 1), at('a-9', T0)]);
    expect(dueCards(cards, T0).map((c) => c.itemRef)).toEqual(['c', 'a-10', 'a-9', 'b']);
  });

  it('lists all 50 overdue cards, so the first 10 are the most overdue', () => {
    const events = Array.from({ length: 50 }, (_, i) =>
      ev(T0 + (49 - i) * HOUR, 'correct', { itemRef: `te-item-${i}` }),
    );
    const due = dueCards(schedule(events), T0 + 200 * DAY);
    expect(due).toHaveLength(50);
    expect(due.slice(0, MAX_DUE_IN_LESSON).map((c) => c.itemRef)).toEqual(
      Array.from({ length: 10 }, (_, i) => `te-item-${49 - i}`),
    );
  });

  it('does not change the map', () => {
    const cards = new Map([at('b', T0 + 1), at('a', T0)]);
    dueCards(cards, T0 + DAY);
    expect([...cards.keys()]).toEqual(['b', 'a']);
  });
});
