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

afterEach(() => vi.restoreAllMocks());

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
    ['correct', '2026-03-19T20:00:00.000Z', 4, '2026-04-02T20:00:00.000Z'],
    ['correct', '2026-03-19T19:59:59.999Z', 3, '2026-03-20T08:00:00.000Z'],
    ['hint', '2026-03-15T09:00:00.000Z', 2, '2026-03-18T09:00:00.000Z'],
    ['wrong', '2026-03-25T09:00:00.000Z', 1, '2026-03-26T09:00:00.000Z'],
  ] as const)('%s at %s', (grade, at, box, due) => {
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

  it('moves the box on a matching review but keeps the facets', () => {
    const events = [ev(T0, 'correct', listening), ev(T0 + DAY, 'correct', matching)];
    expect(card(events)).toMatchObject({
      box: 2,
      facets: { prompt: 'audio', answer: 'script' },
    });
    expect(card([...events, ev(T0 + 2 * DAY, 'wrong', matching)])).toMatchObject({
      box: 1,
      facets: { prompt: 'audio', answer: 'script' },
    });
  });

  it('has none for a card with only matching reviews', () => {
    const events = [ev(T0, 'correct', matching), ev(T0 + HOUR, 'correct', matching)];
    expect(card(events)?.facets).toBeNull();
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

  it('does not change for duplicate, rejected or unusable events', () => {
    const base = [ev(T0, 'correct'), ev(T0 + DAY, 'correct')];
    const at = T0 + 2 * DAY;
    const noise: UserEvent[] = [
      base[0]!,
      { ...base[1]! },
      ev(at, 'wrong', {}, { rejected: 'invalid_payload' }),
      ev(at, 'wrong', {}, { v: 2 }),
      ev(at, 'wrong', {}, { type: 'quiz.answered' }),
      ev(at, 'wrong', {}, { occurredAt: '2026-03-03T08:00:00+05:30' }),
      ev(at, 'wrong', {}, { occurredAt: 'yesterday' }),
      ev(at, 'wrong', {}, { payload: undefined as never }),
      ev(at, 'wrong', { itemRef: 'Te Amma' }),
      ev(at, 'wrong', { itemRef: 'a'.repeat(65) }),
      ev(at, 'wrong', { itemRef: 7 as never }),
      ev(at, 'wrong', { quizType: 'tracing' as never }),
      ev(at, 'wrong', { promptFacet: 'video' as Facet }),
      ev(at, 'wrong', { answerFacet: undefined }),
      ev(at, 'wrong', { promptFacet: 'gloss', answerFacet: 'gloss' }),
      ev(at, 'skipped' as Grade),
    ];
    expect(schedule([...noise, ...base])).toEqual(schedule(base));
    expect(card(base)?.box).toBe(2);
  });

  it('does not read lessonId or extra fields', () => {
    const odd = ev(T0, 'correct', { lessonId: undefined });
    odd.payload['extra'] = true;
    expect(card([odd])?.box).toBe(1);
  });

  it('does not change its input', () => {
    const events = [ev(T0 + DAY, 'correct'), ev(T0, 'correct')];
    const copy = structuredClone(events);
    schedule(events);
    expect(events).toEqual(copy);
  });

  it('reads no clock and no random source', () => {
    const fail = () => {
      throw new Error('not pure');
    };
    vi.spyOn(Date, 'now').mockImplementation(fail);
    vi.spyOn(Math, 'random').mockImplementation(fail);
    const events = [ev(T0, 'correct'), ev(T0 + DAY, 'correct')];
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
});

describe('dueCards', () => {
  const at = (itemRef: string, due: number): [string, Card] => [
    itemRef,
    { itemRef, box: 1, due, facets: null },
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
