// The list of gains of the lesson end: the new items in review, the read of the end, and the lines.
import { afterEach, describe, expect, it, vi, type Mock } from 'vitest';

import { learnerSettings } from '../events/learner-settings';
import type { UserEvent } from '../events/types';
import { NO_PRACTICE } from '../practice/end';
import type { ReadStart } from '../practice/store.svelte';
import { practiceView } from '../practice/view';
import { COUNT_LIMIT_MS, gainLines, newInReview, readEnd, type EndReader } from './gains';

const START = Date.parse('2026-12-23T10:00:00.000Z');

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

const started = (seconds: number) => event('lesson.started', seconds, { lessonId: 'lesson-2' });
const completed = (seconds: number) => event('lesson.completed', seconds, { lessonId: 'lesson-2' });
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

/** The IDs of the events of one run, as the player saved them. */
const idsOf = (events: readonly UserEvent[]) => new Set(events.map(({ id }) => id));

/** The count for the log `events` and the saved events `saved` of one run. */
const count = (events: readonly UserEvent[], saved: readonly UserEvent[] = events) =>
  newInReview(events, idsOf(saved));

describe('newInReview', () => {
  it('gives each item of the run one time', () => {
    expect(count(run())).toEqual(['te-amma', 'te-akka', 'te-anna']);
  });

  it('does not use the order of the events in the list', () => {
    expect(count(run().reverse())).toHaveLength(3);
  });

  it('counts a hint and a wrong answer too: the item has a card', () => {
    const events = [
      started(0),
      reviewed(10, 'te-amma', { payload: { ...reviewed(0, 'te-amma').payload, grade: 'hint' } }),
      reviewed(20, 'te-akka', { payload: { ...reviewed(0, 'te-akka').payload, grade: 'wrong' } }),
      completed(60),
    ];
    expect(count(events)).toHaveLength(2);
  });

  it('leaves out an item with a review before the run, from this device or another', () => {
    const before = [reviewed(-500, 'te-amma')];
    const other = [reviewed(-400, 'te-akka', { deviceId: 'other-device' })];
    const ofRun = run();
    expect(count([...before, ...other, ...ofRun], ofRun)).toEqual(['te-anna']);
  });

  it('gives no item for a second run of the same lesson', () => {
    const first = run();
    const second = [
      started(100),
      reviewed(110, 'te-amma'),
      reviewed(120, 'te-akka'),
      reviewed(130, 'te-anna'),
      completed(160),
    ];
    expect(count([...first, ...second], second)).toEqual([]);
  });

  it('counts a review that is not of the run as an earlier one, also in the same seconds', () => {
    const ofRun = run();
    // Another tab of this device, or another device, while this run went on.
    const tab = reviewed(15, 'te-amma');
    const device = reviewed(25, 'te-akka', { deviceId: 'other-device' });
    expect(count([...ofRun, tab, device], ofRun)).toEqual(['te-anna']);
  });

  it('does not count a review that sorts after the end of the run', () => {
    const ofRun = run();
    const later = reviewed(70, 'te-amma', { deviceId: 'other-device' });
    expect(count([...ofRun, later], ofRun)).toHaveLength(3);
  });

  it('does not count a rejected or damaged review', () => {
    const events = [
      started(0),
      reviewed(10, 'te-amma', { rejected: 'schema' }),
      reviewed(20, 'te-akka', { occurredAt: 'not a time' }),
      event('srs.reviewed', 30, { itemRef: 'te-anna', lessonId: 'lesson-2' }),
      completed(60),
    ];
    expect(count(events)).toEqual([]);
  });

  it('gives no item for a run with no saved end', () => {
    expect(count(run().slice(0, -1))).toEqual([]);
    expect(count(run(), [])).toEqual([]);
    expect(count([])).toEqual([]);
    // The end of an earlier run is not the end of this one.
    const first = run();
    const second = [started(100), reviewed(110, 'te-nanna')];
    expect(count([...first, ...second], second)).toEqual([]);
  });
});

describe('readEnd', () => {
  afterEach(() => {
    vi.useRealTimers();
    vi.restoreAllMocks();
  });

  const never = () => new Promise<UserEvent[]>(() => {});
  const NOTHING = { newInReview: [], practice: NO_PRACTICE };

  /** A practice store with no counts: the day counts have their tests in end-days.test.ts. */
  const store = (): EndReader & { finish: Mock<EndReader['finish']> } => ({
    begin: vi.fn(async () => ({}) as ReadStart),
    finish: vi.fn<EndReader['finish']>(),
    view: practiceView(null, learnerSettings([])),
    welcomeBack: () => false,
  });

  it.each([
    ['the writes of the run do not end', never, async () => run()],
    ['the log does not answer', async () => run(), never],
  ])('gives no refs after the time limit when %s', async (_, saved, read) => {
    vi.useFakeTimers();
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});
    const done = vi.fn();
    const practice = store();
    void readEnd(saved, read, practice).then(done);
    await vi.advanceTimersByTimeAsync(COUNT_LIMIT_MS - 1);
    expect(done).not.toHaveBeenCalled();
    await vi.advanceTimersByTimeAsync(1);
    expect(done).toHaveBeenCalledExactlyOnceWith(NOTHING);
    expect(warn).toHaveBeenCalledOnce();
    expect(practice.finish).not.toHaveBeenCalled();
  });

  it('gives the refs of the saved run, and gives the events of the read to the store', async () => {
    const events = run();
    const practice = store();
    await expect(
      readEnd(
        async () => events,
        async () => events,
        practice,
      ),
    ).resolves.toEqual({ newInReview: ['te-amma', 'te-akka', 'te-anna'], practice: NO_PRACTICE });
    expect(practice.finish).toHaveBeenCalledExactlyOnceWith({}, events);
  });

  it('does not read the log for a run that is not saved whole', async () => {
    const read = vi.fn(async () => run());
    const practice = store();
    await expect(readEnd(async () => run().slice(0, -1), read, practice)).resolves.toEqual(NOTHING);
    expect(read).not.toHaveBeenCalled();
    expect(practice.begin).not.toHaveBeenCalled();
  });

  it('gives no refs when the log cannot be read', async () => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});
    await expect(
      readEnd(
        async () => run(),
        () => Promise.reject(new Error('no database')),
        store(),
      ),
    ).resolves.toEqual(NOTHING);
    expect(warn).toHaveBeenCalledOnce();
  });

  it('keeps the refs when the day counts fail', async () => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});
    const events = run();
    const practice = store();
    practice.finish.mockImplementation(() => {
      throw new Error('bad counts');
    });
    await expect(
      readEnd(
        async () => events,
        async () => events,
        practice,
      ),
    ).resolves.toEqual({ newInReview: ['te-amma', 'te-akka', 'te-anna'], practice: NO_PRACTICE });
    expect(warn).toHaveBeenCalledOnce();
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
