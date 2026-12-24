// The list of gains of the lesson end: the new items in review, and the lines.
import { afterEach, describe, expect, it, vi } from 'vitest';

import type { UserEvent } from '../events/types';
import {
  gainLines,
  newInReview,
  RUN_END_WINDOW_MS,
  watchNewInReview,
  type RunEvents,
} from './gains';

const START = Date.parse('2026-12-23T10:00:00.000Z');
/** The end screen shows 1 s after the last event of the tests. */
const ENDED = START + 61_000;

let nextId = 0;

/** An event `seconds` after `START`. The IDs go up in the order of the calls, as in the app. */
function event(
  type: string,
  seconds: number,
  payload: Record<string, unknown>,
  more: Partial<UserEvent> = {},
): UserEvent {
  nextId += 1;
  return {
    id: `0190-${String(nextId).padStart(6, '0')}`,
    userId: 'user',
    deviceId: 'this-device',
    type,
    v: 1,
    occurredAt: new Date(START + seconds * 1000).toISOString(),
    payload,
    ...more,
  };
}

const started = (seconds: number, lessonId = 'lesson-2', more: Partial<UserEvent> = {}) =>
  event('lesson.started', seconds, { lessonId }, more);
const completed = (seconds: number, lessonId = 'lesson-2', more: Partial<UserEvent> = {}) =>
  event('lesson.completed', seconds, { lessonId }, more);
const reviewed = (seconds: number, itemRef: string, more: Partial<UserEvent> = {}) =>
  event(
    'srs.reviewed',
    seconds,
    {
      itemRef,
      quizType: 'recognition',
      promptFacet: 'script',
      answerFacet: 'gloss',
      grade: 'correct',
      lessonId: 'lesson-2',
    },
    more,
  );

/** One run: 3 items, and one of them 2 times. */
const run = () => [
  started(0),
  reviewed(10, 'te-amma'),
  reviewed(20, 'te-akka'),
  reviewed(30, 'te-amma'),
  reviewed(40, 'te-anna'),
  completed(60),
];

describe('newInReview', () => {
  it('gives each item of the run one time', () => {
    expect(newInReview(run(), ENDED)).toEqual(['te-amma', 'te-akka', 'te-anna']);
  });

  it('does not use the order of the events in the log', () => {
    expect(newInReview(run().reverse(), ENDED)).toHaveLength(3);
  });

  it('counts a hint and a wrong answer too: the item has a card', () => {
    const events = [
      started(0),
      reviewed(10, 'te-amma', { payload: { ...reviewed(0, 'te-amma').payload, grade: 'hint' } }),
      reviewed(20, 'te-akka', { payload: { ...reviewed(0, 'te-akka').payload, grade: 'wrong' } }),
      completed(60),
    ];
    expect(newInReview(events, ENDED)).toHaveLength(2);
  });

  it('leaves out an item that has an earlier review', () => {
    const earlier = [
      started(-500, 'lesson-1'),
      reviewed(-400, 'te-amma'),
      completed(-300, 'lesson-1'),
    ];
    expect(newInReview([...earlier, ...run()], ENDED)).toHaveLength(2);
  });

  it('gives 0 for a second run of the same lesson', () => {
    const first = [
      started(-300),
      reviewed(-250, 'te-amma'),
      reviewed(-240, 'te-akka'),
      completed(-200),
    ];
    const second = [started(0), reviewed(10, 'te-amma'), reviewed(20, 'te-akka'), completed(60)];
    expect(newInReview([...first, ...second], ENDED)).toHaveLength(0);
  });

  it('leaves out an item that another device reviewed first, also during the run', () => {
    const other = reviewed(5, 'te-amma', { deviceId: 'other-device' });
    expect(newInReview([...run(), other], ENDED)).toHaveLength(2);
  });

  it('does not count the reviews of another device as reviews of the run', () => {
    const other = reviewed(15, 'te-kaalu', { deviceId: 'other-device' });
    expect(newInReview([...run(), other], ENDED)).toHaveLength(3);
  });

  it('gives 0 for a run with no review', () => {
    expect(newInReview([started(0), completed(60)], ENDED)).toHaveLength(0);
  });

  it('skips a rejected event, an event with a bad time and a review with a bad payload', () => {
    const events = [
      ...run(),
      // If these counted as earlier reviews, the 3 items of the run would not be new.
      reviewed(-10, 'te-amma', { rejected: 'schema' }),
      reviewed(-10, 'te-akka', { occurredAt: 'yesterday' }),
      reviewed(-10, 'te-anna', { payload: { itemRef: 'te-anna' } }),
    ];
    expect(newInReview(events, ENDED)).toHaveLength(3);
  });

  it('gives null while the log does not have the end of the run', () => {
    expect(newInReview(run().slice(0, -1), ENDED)).toBeNull();
    expect(newInReview([], ENDED)).toBeNull();
  });

  it('gives null for the end of an earlier run: the events of this run are not saved', () => {
    const old = [started(-900), reviewed(-800, 'te-amma'), completed(-700)];
    expect(newInReview(old, ENDED)).toBeNull();
  });

  it('uses a completion only inside the window before the end screen', () => {
    const events = run();
    const done = Date.parse(events.at(-1)!.occurredAt);
    expect(newInReview(events, done + RUN_END_WINDOW_MS)).toHaveLength(3);
    expect(newInReview(events, done + RUN_END_WINDOW_MS + 1)).toBeNull();
    // A completion after the end screen is of another run.
    expect(newInReview(events, done - 1)).toBeNull();
  });

  it('gives null when this device started a run after that end: its end is not stored yet', () => {
    // The first run ended 9 s before the end screen of the second run.
    const first = [started(0), reviewed(10, 'te-amma'), completed(52)];
    const second = [started(53), reviewed(55, 'te-amma'), reviewed(57, 'te-akka')];
    expect(newInReview([...first, ...second], ENDED)).toBeNull();
    expect(newInReview([...first, ...second, completed(60)], ENDED)).toEqual(['te-akka']);
    // A start of another lesson is also a later run.
    expect(newInReview([...first, started(53, 'lesson-3')], ENDED)).toBeNull();
  });

  it('does not wait for a start of another device, or for a start after the end time', () => {
    const other = started(61, 'lesson-2', { deviceId: 'other-device' });
    expect(newInReview([...run(), other], ENDED)).toHaveLength(3);
    // 62 s is after the end screen showed.
    expect(newInReview([...run(), started(62)], ENDED)).toHaveLength(3);
  });

  it('gives 0 when the log has no start of the run', () => {
    expect(newInReview(run().slice(1), ENDED)).toHaveLength(0);
  });

  it('starts the run at the last start of the same lesson', () => {
    // The learner left the first try. Its review is earlier than this run.
    const events = [started(-100), reviewed(-90, 'te-amma'), ...run()];
    expect(newInReview(events, ENDED)).toHaveLength(2);
  });
});

describe('gainLines', () => {
  const WORDS = ['te-amma', 'te-akka', 'te-anna'];
  const LETTERS = ['te-akshara-a', 'te-akshara-sign-aa', 'te-akshara-kka'];
  const SENTENCES = ['te-ex-nenu-annam-tinnanu', 'te-ex-ask-where-are-you'];
  const line = (refs: string[]) => gainLines({ newInReview: refs });

  it('has no line for a count of 0', () => {
    expect(line([])).toEqual([]);
  });

  it('says "word" for 1 word and "words" for more', () => {
    expect(line(WORDS.slice(0, 1))).toEqual([
      { id: 'new-in-review', count: 1, text: 'new word is now in review' },
    ]);
    expect(line(WORDS)).toEqual([
      { id: 'new-in-review', count: 3, text: 'new words are now in review' },
    ]);
  });

  it('says "letter" for 1 letter or sign and "letters" for more', () => {
    expect(line(LETTERS.slice(0, 1))).toEqual([
      { id: 'new-in-review', count: 1, text: 'new letter is now in review' },
    ]);
    expect(line(LETTERS.slice(1, 2))).toEqual([
      { id: 'new-in-review', count: 1, text: 'new letter is now in review' },
    ]);
    expect(line(LETTERS)).toEqual([
      { id: 'new-in-review', count: 3, text: 'new letters are now in review' },
    ]);
  });

  it('says "items" for words and letters together', () => {
    expect(line([...WORDS, ...LETTERS])).toEqual([
      { id: 'new-in-review', count: 6, text: 'new items are now in review' },
    ]);
    expect(line(['te-akshara-a', 'te-amma'])).toEqual([
      { id: 'new-in-review', count: 2, text: 'new items are now in review' },
    ]);
  });

  it('says "item" for 1 example sentence and "items" for more', () => {
    // An example is not a word (docs/specs/lessons.md, "Decodable words").
    expect(line(SENTENCES.slice(0, 1))).toEqual([
      { id: 'new-in-review', count: 1, text: 'new item is now in review' },
    ]);
    expect(line(SENTENCES)).toEqual([
      { id: 'new-in-review', count: 2, text: 'new items are now in review' },
    ]);
  });

  it('says "items" for a sentence together with words or with letters', () => {
    expect(line([...WORDS, SENTENCES[0]!])).toEqual([
      { id: 'new-in-review', count: 4, text: 'new items are now in review' },
    ]);
    expect(line([SENTENCES[0]!, 'te-amma'])[0]!.text).toBe('new items are now in review');
    expect(line([...LETTERS, ...SENTENCES])[0]!.text).toBe('new items are now in review');
    expect(line([...WORDS, ...LETTERS, ...SENTENCES])[0]!.text).toBe('new items are now in review');
  });

  it('reads a letter and a sentence only from the start of the ref', () => {
    // A word and a form are words, also with "akshara" or "ex" later in the ref.
    expect(line(['te-kannu-plural', 'te-pedda-akshara-1', 'te-amma-ex-1'])[0]!.text).toBe(
      'new words are now in review',
    );
    // A sentence is not a letter, also with "akshara" later in the ref.
    expect(line(['te-ex-akshara-1'])[0]!.text).toBe('new item is now in review');
    expect(line(['te-kannu-plural', 'te-ex-akshara-1'])[0]!.text).toBe(
      'new items are now in review',
    );
  });

  it('has no score, percent, time or count of days in a line', () => {
    const text = [WORDS, LETTERS, SENTENCES, [...WORDS, ...LETTERS, ...SENTENCES]]
      .flatMap(line)
      .map(({ text }) => text)
      .join(' ');
    expect(text).not.toMatch(/%|percent|score|point|minute|second|day|streak|goal/i);
  });
});

describe('watchNewInReview', () => {
  afterEach(() => vi.restoreAllMocks());

  /** A log that the test can add events to. */
  function fakeLog(stored: UserEvent[]) {
    const listeners = new Set<() => void>();
    const source: RunEvents = {
      events: async () => [...stored],
      onAppended(listener) {
        listeners.add(listener);
        return () => void listeners.delete(listener);
      },
    };
    const append = (event: UserEvent) => {
      stored.push(event);
      listeners.forEach((listener) => listener());
    };
    return { source, append, listeners };
  }

  const settle = async () => {
    for (let i = 0; i < 10; i += 1) await Promise.resolve();
  };

  it('reports the count one time and then stops listening', async () => {
    const log = fakeLog(run());
    const report = vi.fn();
    watchNewInReview(() => log.source, ENDED, report);
    await settle();
    expect(report).toHaveBeenCalledExactlyOnceWith(['te-amma', 'te-akka', 'te-anna']);
    expect(log.listeners.size).toBe(0);
  });

  it('reads again when the end of the run is stored later', async () => {
    const events = run();
    const done = events.pop()!;
    const log = fakeLog(events);
    const report = vi.fn();
    watchNewInReview(() => log.source, ENDED, report);
    await settle();
    expect(report).not.toHaveBeenCalled();
    log.append(done);
    await settle();
    expect(report).toHaveBeenCalledExactlyOnceWith(['te-amma', 'te-akka', 'te-anna']);
  });

  it('reports nothing after it is stopped', async () => {
    const events = run();
    const done = events.pop()!;
    const log = fakeLog(events);
    const report = vi.fn();
    const stop = watchNewInReview(() => log.source, ENDED, report);
    await settle();
    stop();
    expect(log.listeners.size).toBe(0);
    log.append(done);
    await settle();
    expect(report).not.toHaveBeenCalled();
  });

  it('reports nothing when the log cannot open or cannot be read', async () => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});
    const report = vi.fn();
    watchNewInReview(
      () => {
        throw new Error('no user');
      },
      ENDED,
      report,
    );
    const log = fakeLog(run());
    log.source.events = () => Promise.reject(new Error('no database'));
    watchNewInReview(() => log.source, ENDED, report);
    await settle();
    expect(report).not.toHaveBeenCalled();
    expect(warn).toHaveBeenCalledTimes(2);
  });
});
