// The day counts of the lesson end (docs/specs/practice-days.md, sections 4 and 5): the one read
// of the player, with the real practice store and the real event log on a pretend IndexedDB. The
// rows of section 10 that name bead 10 with a unit test are here: 52, 67 and 96. The rows 33, 35,
// 36, 60, 69, 77 and 78 are here too, for the join of the read and the store. No test uses a
// network.
import 'fake-indexeddb/auto';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createEventLog, type EventLog } from '../events/log';
import type { UserEvent } from '../events/types';
import { NO_CHANGE, NO_PRACTICE, showEndStreak } from '../practice/end';
import { createPracticeStore } from '../practice/store.svelte';
import { LAST_SUCCESS_KEY } from '../sync/engine';
import { answers, jan, janDay, lesson, NOW, setting, UTC } from '../../test/practice-fixtures';
import { COUNT_LIMIT_MS, readEnd } from './gains';

const page = { user: '', now: NOW };
let run = 0;
let log: EventLog;

const newStore = () =>
  createPracticeStore({
    userId: () => page.user,
    signedUpHere: () => false,
    log: () => log,
    now: () => page.now,
    dayOf: UTC,
    offsetOf: () => 0,
  });

/** Events that are in the log before the run. */
async function stored(events: UserEvent[]) {
  await (await log.database()).events.bulkPut(events);
}

/** A sync of the account ran to its end on this device. */
async function synced() {
  await (await log.database()).kv.put({ key: LAST_SUCCESS_KEY, value: '2027-01-01T00:00:00Z' });
}

const seenEnd = async () => (await (await log.database()).kv.get('streakSeen:end'))?.value;

/** A run of a lesson that ends at `time`: `count` answers, and the end. The log has them. */
async function lessonRun(time: number, count = 3) {
  const events = [...answers(count, time - 600_000), lesson(time)];
  await stored(events);
  return events;
}

/** The read of the player for a run, and what the end screen then shows. */
async function end(store: ReturnType<typeof newStore>, ofRun: readonly UserEvent[]) {
  const data = await readEnd(
    async () => ofRun,
    () => log.events(),
    store,
  );
  const change = showEndStreak(store, data.practice);
  await store.saved();
  return { ...data, change };
}

const quiet = () => vi.spyOn(console, 'warn').mockImplementation(() => {});

beforeEach(async () => {
  run++;
  page.user = `end-days-${run}`;
  page.now = NOW;
  log = createEventLog(page.user);
});

afterEach(async () => {
  vi.useRealTimers();
  vi.restoreAllMocks();
  await log.close();
});

describe('the read of a lesson end', () => {
  it('gives the counts after this run, with one read of the log', async () => {
    await stored([lesson(jan(8)), lesson(jan(9))]);
    await synced();
    const ofRun = await lessonRun(jan(10));
    const store = newStore();
    const read = vi.spyOn(log, 'events');
    const { practice, change, newInReview } = await end(store, ofRun);
    expect(practice).toEqual({
      days: 3,
      streak: { count: 3, start: janDay(8) },
      goal: null,
      welcomeBack: false,
    });
    expect(newInReview).toEqual(['item-1']);
    expect(read).toHaveBeenCalledOnce();
    // No seen value on this device, and a count of 2 or more: only the new count comes in.
    expect(change).toEqual({ kind: 'other' });
    expect(store.counts?.days).toBe(3);
  });

  it('asks for the sync state before it reads the events', async () => {
    await synced();
    const ofRun = await lessonRun(jan(10));
    const store = newStore();
    const order: string[] = [];
    const begin = store.begin;
    const reader = {
      ...store,
      get view() {
        return store.view;
      },
      begin: async () => {
        order.push('begin');
        return begin();
      },
    };
    await readEnd(
      async () => ofRun,
      async () => {
        order.push('events');
        return log.events();
      },
      reader,
    );
    expect(order).toEqual(['begin', 'events']);
  });

  it('row 33: the first lesson of a new learner has the day line and no "Welcome back."', async () => {
    await synced();
    const store = newStore();
    const { practice, change } = await end(store, await lessonRun(jan(10)));
    expect(practice).toEqual({
      days: 1,
      streak: { count: 1, start: janDay(10) },
      goal: null,
      welcomeBack: false,
    });
    expect(change).toEqual({ kind: 'start' });
    expect(await seenEnd()).toEqual({ count: 1, start: janDay(10) });
  });

  it('rows 35 and 36: "Welcome back." at the first lesson end after 7 missed days only', async () => {
    await stored([lesson(jan(2))]);
    await synced();
    const store = newStore();
    const first = await end(store, await lessonRun(jan(10)));
    expect(first.practice.welcomeBack).toBe(true);
    // The day line has the look of each other day.
    expect(first.practice.days).toBe(2);
    expect(first.practice.streak).toEqual({ count: 1, start: janDay(10) });
    const second = await end(store, await lessonRun(jan(10, 13)));
    expect(second.practice.welcomeBack).toBe(false);
  });

  it('rows 77 and 78: the goal line shows only for a goal that the learner reached', async () => {
    await stored([setting(jan(9), { dailyGoal: 20 })]);
    await synced();
    const store = newStore();
    const below = await end(store, await lessonRun(jan(10, 9), 14));
    expect(below.practice.goal).toBeNull();
    expect(below.practice.days).toBe(1);
    // 8 more answers: 22 of 20. The count is not limited to the goal.
    const reached = await end(store, await lessonRun(jan(10, 11), 8));
    expect(reached.practice.goal).toEqual({ answers: 22, of: 20 });
  });

  it('gives no goal line with the goal Off', async () => {
    await synced();
    const { practice } = await end(newStore(), await lessonRun(jan(10), 30));
    expect(practice.goal).toBeNull();
  });

  it('row 69: with the day count off, the end has no day line and saves no seen streak', async () => {
    await stored([lesson(jan(2)), setting(jan(2), { showDayCount: false })]);
    await synced();
    const store = newStore();
    const { practice, change } = await end(store, await lessonRun(jan(10)));
    // The control does not hide "Welcome back.".
    expect(practice).toEqual({ ...NO_PRACTICE, welcomeBack: true });
    expect(change).toEqual(NO_CHANGE);
    expect(await seenEnd()).toBeUndefined();
  });
});

describe('the change of the streak at an end', () => {
  it('row 60: a second lesson end on the same day has no motion', async () => {
    await synced();
    const store = newStore();
    expect((await end(store, await lessonRun(jan(10)))).change).toEqual({ kind: 'start' });
    expect((await end(store, await lessonRun(jan(10, 13)))).change).toEqual({ kind: 'none' });
  });

  it('gives a rise with the old number on the next day', async () => {
    await synced();
    const store = newStore();
    await end(store, await lessonRun(jan(9)));
    page.now = jan(10, 18);
    // A new page load: the seen value comes from the database.
    const next = newStore();
    const { change, practice } = await end(next, await lessonRun(jan(10)));
    expect(practice.streak).toEqual({ count: 2, start: janDay(9) });
    expect(change).toEqual({ kind: 'rise', from: 1 });
    expect(await seenEnd()).toEqual({ count: 2, start: janDay(9) });
  });

  it('row 52: after a break, only the 1 comes in, with no old number', async () => {
    await stored([1, 2, 3, 4, 5].map((date) => lesson(jan(date))));
    await synced();
    await (
      await log.database()
    ).kv.put({ key: 'streakSeen:end', value: { count: 5, start: janDay(1) } });
    const { change, practice } = await end(newStore(), await lessonRun(jan(10)));
    expect(practice.streak).toEqual({ count: 1, start: janDay(10) });
    expect(change).toEqual({ kind: 'start' });
    expect(JSON.stringify([change, practice.streak])).not.toContain('5');
  });

  it('saves nothing when the end does not show', async () => {
    await synced();
    const store = newStore();
    // The player left before the end rendered: it does not call `showEndStreak`.
    await readEnd(
      async () => await lessonRun(jan(10)),
      () => log.events(),
      store,
    );
    await store.saved();
    expect(await seenEnd()).toBeUndefined();
  });

  it('plays no motion and saves nothing when a later read changed the streak', async () => {
    await synced();
    const store = newStore();
    const data = await readEnd(
      async () => await lessonRun(jan(10)),
      () => log.events(),
      store,
    );
    // A sync brought the day before, and a page read the store again before the end rendered.
    await stored([lesson(jan(9))]);
    await store.read();
    expect(showEndStreak(store, data.practice)).toEqual(NO_CHANGE);
    await store.saved();
    expect(await seenEnd()).toBeUndefined();
  });
});

describe('row 67: an end with no data', () => {
  const NOTHING = { newInReview: [], practice: NO_PRACTICE, change: NO_CHANGE };

  it('shows no line when the events of the run are not saved', async () => {
    await stored([lesson(jan(2))]);
    await synced();
    const store = newStore();
    const read = vi.spyOn(log, 'events');
    // The end of the run is not saved.
    expect(await end(store, answers(3, jan(10)))).toEqual(NOTHING);
    expect(read).not.toHaveBeenCalled();
    expect(await seenEnd()).toBeUndefined();
  });

  it('shows no line when the log does not have the end of the run', async () => {
    await stored([lesson(jan(2)), ...answers(3, jan(10))]);
    await synced();
    const store = newStore();
    // The player has the event, and the log does not.
    const { practice, change } = await end(store, [lesson(jan(10))]);
    expect(practice).toEqual(NO_PRACTICE);
    expect(change).toEqual(NO_CHANGE);
    expect(await seenEnd()).toBeUndefined();
  });

  it('shows no line when the read fails', async () => {
    const warn = quiet();
    await synced();
    const ofRun = await lessonRun(jan(10));
    const store = newStore();
    const data = await readEnd(
      async () => ofRun,
      () => Promise.reject(new Error('no database')),
      store,
    );
    expect(data).toEqual({ newInReview: [], practice: NO_PRACTICE });
    expect(showEndStreak(store, data.practice)).toEqual(NO_CHANGE);
    await store.saved();
    expect(await seenEnd()).toBeUndefined();
    expect(warn).toHaveBeenCalledOnce();
  });

  it('shows no line when the read takes more than the limit, and a late read changes nothing', async () => {
    const warn = quiet();
    await stored([lesson(jan(2))]);
    await synced();
    const ofRun = await lessonRun(jan(10));
    const events = await log.events();
    const store = newStore();
    const start = await store.begin();
    vi.useFakeTimers();
    let release: (events: UserEvent[]) => void = () => {};
    const reader = {
      ...store,
      get view() {
        return store.view;
      },
      begin: async () => start,
    };
    const reading = readEnd(
      async () => ofRun,
      () => new Promise<UserEvent[]>((resolve) => (release = resolve)),
      reader,
    );
    await vi.advanceTimersByTimeAsync(COUNT_LIMIT_MS);
    const data = await reading;
    expect(data).toEqual({ newInReview: [], practice: NO_PRACTICE });
    expect(warn).toHaveBeenCalledOnce();
    // The log answers after the limit: the store does not get this read.
    release(events);
    await vi.advanceTimersByTimeAsync(0);
    expect(store.counts).toBeNull();
    expect(showEndStreak(store, data.practice)).toEqual(NO_CHANGE);
    vi.useRealTimers();
    await store.saved();
    expect(await seenEnd()).toBeUndefined();
  });
});

describe('row 96: the data of the account is not ready', () => {
  it('shows no day line, no goal line and no "Welcome back.", and saves no seen streak', async () => {
    // A sign-in on a new device: the first sync stopped after a page that has these events.
    await stored([lesson(jan(2)), setting(jan(2), { dailyGoal: 10 })]);
    const store = newStore();
    const { practice, change, newInReview } = await end(store, await lessonRun(jan(10), 12));
    expect(practice).toEqual(NO_PRACTICE);
    expect(change).toEqual(NO_CHANGE);
    // The list of gains does not wait for the data of the account.
    expect(newInReview).toEqual(['item-1']);
    expect(await seenEnd()).toBeUndefined();
  });

  it('row 102: no "Welcome back." at a second lesson end after the sync ends', async () => {
    await stored([lesson(jan(2))]);
    const store = newStore();
    const first = await end(store, await lessonRun(jan(10)));
    expect(first.practice).toEqual(NO_PRACTICE);
    // The sync ends: it brings the practice of 9 January.
    await stored([lesson(jan(9))]);
    await synced();
    const second = await end(store, await lessonRun(jan(10, 13)));
    expect(second.practice.welcomeBack).toBe(false);
    expect(second.practice.days).toBe(3);
  });
});
