// The practice store (docs/specs/practice-days.md, sections 5, 7 and 8), with the real event log on
// a pretend IndexedDB. The rows of section 10 that name bead 7 with a unit test, and that need the
// store, are here: 63, 73 to 75, 86, 93, 95, 96, 98, 99 and 104. No test uses a network.
import 'fake-indexeddb/auto';
import { flushSync } from 'svelte';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createEventLog, type EventLog } from '../events/log';
import type { UserEvent } from '../events/types';
import { LAST_SUCCESS_KEY } from '../sync/engine';
import { observe } from '../../test/observe.svelte';
import { answers, jan, janDay, lesson, NOW, setting, UTC } from '../../test/practice-fixtures';
import { createPracticeStore, getPractice, type PracticeDeps } from './store.svelte';

const DEFAULTS = { dailyGoal: 0, showDayCount: true, dayNoteSeen: false };
const NOTHING = {
  days: null,
  streak: null,
  goal: null,
  goalReached: false,
  card: false,
  note: false,
};

/** What the store reads from the page. */
const page = { user: undefined as string | undefined, signedUpHere: false, now: NOW, offset: 0 };
let run = 0;
const logs = new Map<string, EventLog>();

/** A user name that only this test has, so each test has its own databases. */
const user = (name: string) => `practice-${run}-${name}`;

function logOf(userId: string): EventLog {
  let log = logs.get(userId);
  if (!log) logs.set(userId, (log = createEventLog(userId)));
  return log;
}

/** The log of the user of the page. */
const log = () => logOf(page.user!);

function newStore(over: Partial<PracticeDeps> = {}) {
  return createPracticeStore({
    userId: () => page.user,
    dataHere: () => page.signedUpHere,
    log,
    now: () => page.now,
    dayOf: UTC,
    offsetOf: () => page.offset,
    ...over,
  });
}

/** Events that a pull stored: no outbox row. */
async function pulled(events: UserEvent[], into = log()) {
  await (await into.database()).events.bulkPut(events);
}

/** A sync of the account ran to its end on this device. */
async function synced(into = log()) {
  await (
    await into.database()
  ).kv.put({ key: LAST_SUCCESS_KEY, value: '2027-01-01T00:00:00.000Z' });
}

/** A page load: the page has a new log and a new store. */
async function reload(over: Partial<PracticeDeps> = {}) {
  await logs.get(page.user!)?.close();
  logs.delete(page.user!);
  const store = newStore(over);
  await store.read();
  return store;
}

/** Sign-out with no page load: it deletes the user database and takes the log away. */
async function signOut() {
  const old = log();
  await (await old.database()).delete();
  await old.close();
  logs.delete(page.user!);
  page.user = undefined;
}

const settingEvents = async (of = log()) =>
  (await of.events()).filter((event) => event.type === 'setting.changed');

const seenRows = async (of = log()) =>
  (await (await of.database()).kv.toArray()).filter((row) => row.key.startsWith('streakSeen:'));

/** Practice on 8, 9 and 10 January, with 14 answers today: 3 days, a streak of 3. */
const practice = () => [
  lesson(jan(8)),
  lesson(jan(9)),
  ...answers(14, jan(10, 9)),
  lesson(jan(10)),
];

const quiet = () => vi.spyOn(console, 'warn').mockImplementation(() => {});

beforeEach(() => {
  run++;
  Object.assign(page, { user: user('a'), signedUpHere: false, now: NOW, offset: 0 });
});

afterEach(async () => {
  vi.restoreAllMocks();
  for (const open of logs.values()) await open.close();
  logs.clear();
});

describe('a read', () => {
  it('gives the counts and the settings of the events', async () => {
    await pulled([...practice(), setting(jan(8), { dailyGoal: 20 })]);
    await synced();
    const store = newStore();
    expect(store.counts).toBeNull();
    expect(store.view).toEqual(NOTHING);
    await store.read();
    expect(store.counts).toEqual({
      days: 3,
      streak: { count: 3, start: janDay(8) },
      answersToday: 14,
    });
    expect(store.settings).toEqual({ ...DEFAULTS, dailyGoal: 20 });
    expect(store.view).toEqual({
      days: 3,
      streak: { count: 3, start: janDay(8) },
      goal: { answers: 14, of: 20 },
      goalReached: false,
      card: true,
      note: true,
    });
    expect(store.persistent).toBe(true);
  });

  it('takes the events that a load step read, and does not read the log again', async () => {
    await pulled(practice());
    await synced();
    const store = newStore();
    const start = await store.begin();
    const events = await log().events();
    const read = vi.spyOn(log(), 'events');
    store.finish(start, events);
    expect(store.counts?.days).toBe(3);
    expect(read).not.toHaveBeenCalled();
  });

  it('reads the sync state before the events', async () => {
    await pulled(practice());
    const store = newStore();
    const start = await store.begin();
    // The first sync ends between the 2 reads. The events can be those of a part of the sync.
    await synced();
    store.finish(start, await log().events());
    expect(store.counts).toBeNull();
  });

  it('is reactive', async () => {
    await pulled(practice());
    await synced();
    const store = newStore();
    const seen = observe(() => store.view.days);
    flushSync();
    await store.read();
    flushSync();
    void store.setShowDayCount(false);
    flushSync();
    // An effect can run more than one time during the read: keep each change of the value.
    const changes = seen.log.filter((days, i) => i === 0 || days !== seen.log[i - 1]);
    expect(changes).toEqual([null, 3, null]);
    seen.stop();
    await store.saved();
  });

  it('row 73: a database that does not open gives the defaults, and no step rejects', async () => {
    const warn = quiet();
    await pulled([setting(jan(8), { dailyGoal: 20 })]);
    // Each one is one log for the whole sign-in, as the log of the app is.
    const noDatabase = {
      ...log(),
      database: () => Promise.reject(new Error('storage: no answer')),
    };
    const noEvents = { ...log(), events: () => Promise.reject(new Error('cannot read')) };
    const broken = [
      () => {
        throw new Error('event log: no user or guest');
      },
      () => noDatabase,
      () => noEvents,
    ];
    for (const failing of broken) {
      const store = newStore({ log: failing });
      await expect(store.read()).resolves.toBeUndefined();
      expect(store.counts).toBeNull();
      expect(store.settings).toEqual(DEFAULTS);
      expect(store.view).toEqual(NOTHING);
      expect(store.showStreak('bar')).toEqual({ kind: 'none' });
      await expect(store.noteShown()).resolves.toBeUndefined();
      expect(store.needsRead()).toBe(true);
    }
    expect(warn).toHaveBeenCalledTimes(broken.length);
  });

  it('row 73: a failed read after a good one gives no counts and the defaults', async () => {
    quiet();
    await pulled([...practice(), setting(jan(8), { dailyGoal: 20 })]);
    await synced();
    const store = newStore();
    await store.read();
    expect(store.counts?.days).toBe(3);
    expect(store.settings.dailyGoal).toBe(20);
    vi.spyOn(log(), 'events').mockRejectedValueOnce(new Error('gone'));
    await store.read();
    expect(store.counts).toBeNull();
    expect(store.settings).toEqual(DEFAULTS);
    expect(store.view).toEqual(NOTHING);
    expect(store.needsRead()).toBe(true);
    // The next read is good again.
    await store.read();
    expect(store.settings.dailyGoal).toBe(20);
    // A load step that could not read its events.
    store.finish(await store.begin(), null);
    expect(store.counts).toBeNull();
    expect(store.settings).toEqual(DEFAULTS);
  });

  it('row 73: after a failed read, a choice that is in memory only stays', async () => {
    quiet();
    await pulled([...practice(), setting(jan(8), { dailyGoal: 20 })]);
    await synced();
    const store = newStore();
    await store.read();
    // A choice whose write failed.
    vi.spyOn(log(), 'append').mockRejectedValueOnce(new Error('QuotaExceededError'));
    await store.setDailyGoal(30);
    store.finish(await store.begin(), null);
    expect(store.settings).toEqual({ ...DEFAULTS, dailyGoal: 30 });
    expect(store.persistent).toBe(false);
    // A choice that the learner makes during the read.
    const start = await store.begin();
    const saving = store.setShowDayCount(false);
    store.finish(start, null);
    expect(store.settings).toEqual({ ...DEFAULTS, dailyGoal: 30, showDayCount: false });
    await saving;
    // The next good read has the stored choice, and the choice whose write failed.
    await store.read();
    expect(store.settings).toEqual({ ...DEFAULTS, dailyGoal: 30, showDayCount: false });
  });

  it('2 reads at the same time: the read that started last wins', async () => {
    await pulled(practice());
    await synced();
    const store = newStore();
    const first = await store.begin();
    const old = await log().events();
    await pulled([lesson(jan(7)), setting(jan(9), { dailyGoal: 20 })]);
    const second = await store.begin();
    const current = await log().events();
    store.finish(second, current);
    expect(store.counts?.days).toBe(4);
    expect(store.settings.dailyGoal).toBe(20);
    // The older read ends last, with its events or with a failure. It changes nothing.
    store.finish(first, old);
    expect(store.counts?.days).toBe(4);
    expect(store.settings.dailyGoal).toBe(20);
    store.finish(first, null);
    expect(store.counts?.days).toBe(4);
    expect(store.settings.dailyGoal).toBe(20);

    // 2 reads that end in the order of their starts: each one applies.
    const third = await store.begin();
    const fourth = await store.begin();
    store.finish(third, old);
    expect(store.counts?.days).toBe(3);
    expect(store.settings.dailyGoal).toBe(0);
    store.finish(fourth, current);
    expect(store.counts?.days).toBe(4);
    expect(store.settings.dailyGoal).toBe(20);
  });

  it('does nothing with no user', async () => {
    page.user = undefined;
    const store = newStore();
    await store.read();
    await store.setDailyGoal(20);
    expect(store.counts).toBeNull();
    expect(store.settings).toEqual(DEFAULTS);
    expect(logs.size).toBe(0);
  });
});

describe('loaded: the settings are those of a read', () => {
  it('is false before the first read, and true after it', async () => {
    await pulled([setting(jan(8), { dailyGoal: 20 })]);
    const store = newStore();
    const seen = observe(() => store.loaded);
    flushSync();
    // The defaults show, and they are not the choices of the learner.
    expect(store.loaded).toBe(false);
    expect(store.settings).toEqual(DEFAULTS);
    const start = await store.begin();
    expect(store.loaded).toBe(false);
    store.finish(start, await log().events());
    flushSync();
    expect(store.loaded).toBe(true);
    expect(store.settings.dailyGoal).toBe(20);
    // It does not wait for the first sync of the account (section 7, rule 5).
    expect(store.counts).toBeNull();
    expect(seen.log.at(0)).toBe(false);
    expect(seen.log.at(-1)).toBe(true);
    seen.stop();
  });

  it('is true after a read that failed: the defaults apply, and the page shows (row 73)', async () => {
    quiet();
    const noEvents = { ...log(), events: () => Promise.reject(new Error('cannot read')) };
    const store = newStore({ log: () => noEvents });
    await store.read();
    expect(store.loaded).toBe(true);
    expect(store.settings).toEqual(DEFAULTS);
  });

  it('a choice before the first read does not make it true', async () => {
    const store = newStore();
    await store.setDailyGoal(20);
    expect(store.loaded).toBe(false);
    await store.read();
    expect(store.loaded).toBe(true);
    expect(store.settings.dailyGoal).toBe(20);
  });

  it('is false with no user, and for a user with no event log', async () => {
    quiet();
    const none = newStore({
      log: () => {
        throw new Error('event log: no user or guest');
      },
    });
    await none.read();
    expect(none.loaded).toBe(false);
    page.user = undefined;
    const store = newStore();
    await store.read();
    expect(store.loaded).toBe(false);
  });

  it('is false again when the same user has a new event log, until the next read', async () => {
    await pulled([setting(jan(8), { showDayCount: false })]);
    await synced();
    const store = newStore();
    await store.read();
    expect(store.loaded).toBe(true);
    // A sign-out that failed: the app made a new log for the same user, with no page load.
    await log().close();
    logs.delete(page.user!);
    expect(store.loaded).toBe(false);
    expect(store.settings).toEqual(DEFAULTS);
    await store.read();
    expect(store.loaded).toBe(true);
    expect(store.settings.showDayCount).toBe(false);
  });

  it('is false for another user, until the read of that user', async () => {
    const store = newStore();
    await store.read();
    page.user = user('b');
    expect(store.loaded).toBe(false);
    await store.read();
    expect(store.loaded).toBe(true);
  });
});

describe('when the page must read', () => {
  it('row 30: after midnight, or after a change of the zone offset', async () => {
    await pulled([
      ...answers(14, jan(9, 20)),
      lesson(jan(9, 21)),
      setting(jan(9), { dailyGoal: 20 }),
    ]);
    await synced();
    page.now = jan(9, 23, 50);
    const store = newStore();
    expect(store.needsRead()).toBe(true);
    await store.read();
    expect(store.needsRead()).toBe(false);
    expect(store.view).toMatchObject({ days: 1, goal: { answers: 14, of: 20 } });

    // Learn stays open over midnight. The store has no timer, so it keeps its counts.
    page.now = jan(10, 0, 5);
    expect(store.view).toMatchObject({ days: 1, goal: { answers: 14, of: 20 } });
    expect(store.needsRead()).toBe(true);
    await store.read();
    expect(store.counts).toEqual({
      days: 1,
      streak: { count: 1, start: janDay(9) },
      answersToday: 0,
    });
    expect(store.view.goal).toBeNull();
    expect(store.needsRead()).toBe(false);

    // The same day, another zone offset.
    page.offset = -330;
    expect(store.needsRead()).toBe(true);
    await store.read();
    expect(store.needsRead()).toBe(false);
  });
});

describe('the data of the account', () => {
  /** The account has practice on 2 and 9 January. Only 2 January came before the sync stopped. */
  async function newDevice() {
    const end = lesson(jan(10, 12));
    await pulled([lesson(jan(2)), ...answers(14, jan(10, 11)), end]);
    return end;
  }

  it('row 96: before the first sync ends, nothing shows and nothing is saved', async () => {
    const end = await newDevice();
    const store = newStore();
    await store.read();
    expect(store.counts).toBeNull();
    expect(store.view).toEqual(NOTHING);
    // No "Welcome back.", for a gap that the account does not have.
    expect(store.welcomeBack(await log().events(), end.id)).toBe(false);
    for (const place of ['end', 'bar', 'card'] as const) {
      expect(store.showStreak(place)).toEqual({ kind: 'none' });
    }
    await store.noteShown();
    await store.saved();
    expect(await seenRows()).toEqual([]);
    expect(await settingEvents()).toEqual([]);
  });

  it('row 98: a first sync that ends with the page in view changes nothing until a read', async () => {
    await newDevice();
    const store = newStore();
    await store.read();
    const views = observe(() => store.view);
    flushSync();
    // The sync brings no event, so `syncStore.version` does not change.
    await synced();
    flushSync();
    expect(views.log).toEqual([NOTHING]);
    views.stop();
    // The next page view reads, because the data was not ready at the last read.
    expect(store.needsRead()).toBe(true);
    await store.read();
    expect(store.view).toMatchObject({ days: 2, streak: { count: 1 }, card: true, note: true });
    expect(store.showStreak('bar')).toEqual({ kind: 'start' });
  });

  it('row 99: an account that was made in this page load does not wait', async () => {
    page.signedUpHere = true;
    await pulled(practice());
    const store = newStore();
    await store.read();
    expect(store.view).toMatchObject({ days: 3, streak: { count: 3 } });
  });

  it('row 99: a device that synced before does not wait', async () => {
    await pulled(practice());
    await synced();
    // The store reads only IndexedDB, so an offline start is the same.
    const fetched = vi.spyOn(globalThis, 'fetch');
    const store = newStore();
    await store.read();
    expect(store.view).toMatchObject({ days: 3, streak: { count: 3 } });
    expect(fetched).not.toHaveBeenCalled();
  });

  it('"Welcome back." uses the clock of the read, when the data is ready', async () => {
    const end = await newDevice();
    await synced();
    const store = newStore();
    await store.read();
    const events = await log().events();
    expect(store.welcomeBack(events, end.id)).toBe(true);
    expect(store.welcomeBack(events, 'no-such-event')).toBe(false);
  });

  it('the settings do not wait, and a choice of the value in view is saved', async () => {
    await pulled([setting(jan(8), { dailyGoal: 10 })]);
    const store = newStore();
    await store.read();
    expect(store.counts).toBeNull();
    expect(store.settings.dailyGoal).toBe(10);
    // "Save it": an older value of the first sync must not replace the choice.
    await store.setDailyGoal(10);
    expect(await settingEvents()).toHaveLength(2);
    // With the data of the account, the same value writes no event.
    await synced();
    await store.setDailyGoal(10);
    await store.setShowDayCount(true);
    expect(await settingEvents()).toHaveLength(2);
    expect(store.persistent).toBe(true);
  });
});

describe('the settings', () => {
  it('row 74: a goal of 20 is there after a reload', async () => {
    await synced();
    const store = newStore();
    await store.read();
    expect(store.settings.dailyGoal).toBe(0);
    await store.setDailyGoal(20);
    expect(store.settings.dailyGoal).toBe(20);
    expect((await settingEvents()).map((event) => event.payload)).toEqual([{ dailyGoal: 20 }]);
    expect((await reload()).settings).toEqual({ ...DEFAULTS, dailyGoal: 20 });
  });

  it('row 75: the settings come back with the first sync after a new sign-in', async () => {
    await pulled(practice());
    await synced();
    const store = newStore();
    await store.read();
    await store.setDailyGoal(20);
    await store.setShowDayCount(false);
    expect(store.showStreak('bar')).toEqual({ kind: 'none' });
    const account = await log().events();

    // Sign-out deletes the user database.
    await (await log().database()).delete();
    const again = await reload();
    expect(again.settings).toEqual(DEFAULTS);
    expect(again.counts).toBeNull();

    // The first sync brings the events of the account.
    await pulled(account);
    await synced();
    await again.read();
    expect(again.settings).toEqual({ ...DEFAULTS, dailyGoal: 20, showDayCount: false });
    expect(again.view).toMatchObject({ days: null, streak: null, goal: { answers: 14, of: 20 } });
  });

  it('row 95: another user gets the values of that user, or the defaults', async () => {
    await pulled([
      ...practice(),
      setting(jan(8), { dailyGoal: 20 }),
      setting(jan(8), { showDayCount: false }),
    ]);
    await synced();
    const store = newStore();
    await store.read();
    expect(store.settings).toEqual({ ...DEFAULTS, dailyGoal: 20, showDayCount: false });
    expect(store.counts?.days).toBe(3);

    // A second user, with a goal of 10. Before the read, no value of the first user shows.
    page.user = user('b');
    expect(store.settings).toEqual(DEFAULTS);
    expect(store.counts).toBeNull();
    expect(store.view).toEqual(NOTHING);
    await pulled([lesson(jan(10)), setting(jan(8), { dailyGoal: 10 })]);
    await synced();
    await store.read();
    expect(store.settings).toEqual({ ...DEFAULTS, dailyGoal: 10 });
    expect(store.counts?.days).toBe(1);

    // A third user, with no events.
    page.user = user('c');
    await synced();
    await store.read();
    expect(store.settings).toEqual(DEFAULTS);
    expect(store.counts).toEqual({ days: 0, streak: null, answersToday: 0 });

    // The first user again.
    page.user = user('a');
    expect(store.settings).toEqual(DEFAULTS);
    await store.read();
    expect(store.settings).toEqual({ ...DEFAULTS, dailyGoal: 20, showDayCount: false });
  });

  it('the same user signs out and in again with no reload: no old value shows', async () => {
    const account = [...practice(), setting(jan(8), { dailyGoal: 20 })];
    await pulled(account);
    await synced();
    // One store for the whole test, as in the app.
    const store = newStore();
    await store.read();
    expect(store.view).toMatchObject({ days: 3, goal: { answers: 14, of: 20 } });
    expect(store.showStreak('bar')).toEqual({ kind: 'other' });
    await store.saved();
    // A read starts before the sign-out. It ends after the next sign-in.
    const before = await store.begin();
    const events = await log().events();

    const name = page.user!;
    await signOut();
    expect(store.counts).toBeNull();
    expect(store.settings).toEqual(DEFAULTS);

    // The same user signs in: a new log. The first sync brought only 1 event until now.
    page.user = name;
    await pulled([account[0]!]);
    const empty = () => {
      expect(store.counts).toBeNull();
      expect(store.settings).toEqual(DEFAULTS);
      expect(store.view).toEqual(NOTHING);
      expect(store.persistent).toBe(true);
      expect(store.needsRead()).toBe(true);
      expect(store.showStreak('bar')).toEqual({ kind: 'none' });
    };
    empty();
    // The read of the old sign-in ends now.
    store.finish(before, events);
    empty();
    // The data of the account is not ready: nothing shows, and the app saves nothing.
    await store.read();
    expect(store.counts).toBeNull();
    expect(store.view).toEqual(NOTHING);
    expect(store.showStreak('bar')).toEqual({ kind: 'none' });
    await store.noteShown();
    await store.saved();
    expect(await seenRows()).toEqual([]);
    expect(await settingEvents()).toEqual([]);

    // The first sync ends. The seen streak did not come back (section 5, rule 7).
    await pulled(account);
    await synced();
    await store.read();
    expect(store.view).toMatchObject({ days: 3, goal: { answers: 14, of: 20 } });
    expect(store.showStreak('bar')).toEqual({ kind: 'other' });
    await store.saved();
  });

  it('a choice after a new sign-in of the same user starts from the defaults', async () => {
    await pulled([setting(jan(8), { dailyGoal: 20 })]);
    await synced();
    const store = newStore();
    await store.read();
    const name = page.user!;
    await signOut();
    page.user = name;
    await store.setShowDayCount(false);
    expect(store.settings).toEqual({ ...DEFAULTS, showDayCount: false });
    expect((await settingEvents()).map((event) => event.payload)).toEqual([
      { showDayCount: false },
    ]);
  });

  it('a read that ends for another user changes nothing', async () => {
    await pulled([...practice(), setting(jan(8), { dailyGoal: 20 })]);
    await synced();
    const store = newStore();
    const start = await store.begin();
    const events = await log().events();
    page.user = user('b');
    store.finish(start, events);
    expect(store.settings).toEqual(DEFAULTS);
    expect(store.counts).toBeNull();
    page.user = user('a');
    expect(store.counts).toBeNull();
  });

  it('a new goal applies to the answers of today at once', async () => {
    await pulled([...practice(), setting(jan(8), { dailyGoal: 20 })]);
    await synced();
    const store = newStore();
    await store.read();
    expect(store.view).toMatchObject({ goal: { answers: 14, of: 20 }, goalReached: false });
    const saving = store.setDailyGoal(10);
    expect(store.view).toMatchObject({ goal: { answers: 14, of: 10 }, goalReached: true });
    await saving;
    void store.setDailyGoal(0);
    expect(store.view.goal).toBeNull();
    await store.saved();
    expect((await reload()).settings.dailyGoal).toBe(0);
  });

  it('a choice that is made during a read stays', async () => {
    await pulled(practice());
    await synced();
    const store = newStore();
    await store.read();
    const start = await store.begin();
    const events = await log().events();
    const saving = store.setDailyGoal(10);
    store.finish(start, events);
    expect(store.settings.dailyGoal).toBe(10);
    await saving;
    await store.read();
    expect(store.settings.dailyGoal).toBe(10);
  });

  it('a choice during the first read keeps the other settings of the events', async () => {
    await pulled([...practice(), setting(jan(8), { showDayCount: false })]);
    await synced();
    const store = newStore();
    const start = await store.begin();
    const events = await log().events();
    const saving = store.setDailyGoal(10);
    store.finish(start, events);
    expect(store.settings).toEqual({ ...DEFAULTS, dailyGoal: 10, showDayCount: false });
    await saving;
    // A read that started before the write ended does not have the new event.
    store.finish(start, events);
    expect(store.settings.dailyGoal).toBe(10);
  });

  it('the app has one store, and it shows nothing with no user', () => {
    const shared = getPractice();
    expect(getPractice()).toBe(shared);
    expect(shared.counts).toBeNull();
    expect(shared.settings).toEqual(DEFAULTS);
    expect(shared.needsRead()).toBe(true);
  });

  it('a failed write keeps the choice in memory until the page reloads', async () => {
    const warn = quiet();
    await pulled(practice());
    await synced();
    const store = newStore();
    await store.read();
    const append = vi.spyOn(log(), 'append').mockRejectedValue(new Error('QuotaExceededError'));
    await expect(store.setDailyGoal(20)).resolves.toBeUndefined();
    expect(warn).toHaveBeenCalledTimes(1);
    expect(store.settings.dailyGoal).toBe(20);
    expect(store.persistent).toBe(false);
    // A read, for example after a sync, does not take the choice away.
    await store.read();
    expect(store.settings.dailyGoal).toBe(20);
    expect(store.view.goal).toEqual({ answers: 14, of: 20 });
    expect(store.persistent).toBe(false);

    // A later choice of this value that is saved.
    append.mockRestore();
    await store.setDailyGoal(30);
    expect(store.persistent).toBe(true);
    expect((await reload()).settings.dailyGoal).toBe(30);
  });

  it('a failed write is not there after a reload', async () => {
    quiet();
    await synced();
    const store = newStore();
    await store.read();
    vi.spyOn(log(), 'append').mockRejectedValue(new Error('QuotaExceededError'));
    await store.setShowDayCount(false);
    expect(store.settings.showDayCount).toBe(false);
    vi.restoreAllMocks();
    expect((await reload()).settings).toEqual(DEFAULTS);
  });

  it('2 tabs: the other tab gets the latest choice at its next read', async () => {
    await pulled(practice());
    await synced();
    const one = newStore();
    const two = newStore();
    await Promise.all([one.read(), two.read()]);
    await one.setDailyGoal(10);
    await two.setDailyGoal(30);
    expect(one.settings.dailyGoal).toBe(10);
    await one.read();
    expect(one.settings.dailyGoal).toBe(30);
    expect(one.showStreak('bar')).toEqual({ kind: 'other' });
    await one.saved();
    await two.read();
    expect(two.showStreak('bar')).toEqual({ kind: 'none' });
  });
});

describe('the note "New: days practiced"', () => {
  it('writes dayNoteSeen one time, when the note is due', async () => {
    await pulled(practice());
    await synced();
    const store = newStore();
    await store.read();
    expect(store.view.note).toBe(true);
    await store.noteShown();
    expect(store.view.note).toBe(false);
    await store.noteShown();
    expect((await settingEvents()).map((event) => event.payload)).toEqual([{ dayNoteSeen: true }]);
    const next = await reload();
    expect(next.view.note).toBe(false);
    await next.noteShown();
    expect(await settingEvents()).toHaveLength(1);
  });

  it('writes nothing before the first practice, and with the day count off', async () => {
    await synced();
    const store = newStore();
    await store.read();
    expect(store.view.note).toBe(false);
    await store.noteShown();
    await pulled([...practice(), setting(jan(8), { showDayCount: false })]);
    await store.read();
    expect(store.view.note).toBe(false);
    await store.noteShown();
    expect((await settingEvents()).map((event) => event.payload)).toEqual([
      { showDayCount: false },
    ]);
  });

  it('row 93: 2 offline devices show the note one time each, and not after the sync', async () => {
    const devices = [logOf(user('device-1')), logOf(user('device-2'))];
    const account = practice();
    const stores = [];
    for (const device of devices) {
      await pulled(account, device);
      await synced(device);
      const store = newStore({ log: () => device });
      await store.read();
      expect(store.view.note).toBe(true);
      await store.noteShown();
      // The next page view on this device.
      await store.read();
      expect(store.view.note).toBe(false);
      await store.noteShown();
      expect(await settingEvents(device)).toHaveLength(1);
      stores.push(store);
    }

    // The sync gives each device the event of the other.
    const [first, second] = await Promise.all(devices.map((device) => settingEvents(device)));
    await pulled(second!, devices[0]);
    await pulled(first!, devices[1]);
    for (const [i, store] of stores.entries()) {
      await store.read();
      expect(store.settings.dayNoteSeen).toBe(true);
      expect(store.view.note).toBe(false);
      await store.noteShown();
      expect(await settingEvents(devices[i])).toHaveLength(2);
    }
  });

  it('row 104: a rejected dayNoteSeen event gives no note and no new event', async () => {
    const rejected = { ...setting(jan(10), { dayNoteSeen: true }), rejected: 'invalid_payload' };
    await pulled([...practice(), rejected]);
    await synced();
    const store = newStore();
    await store.read();
    expect(store.settings.dayNoteSeen).toBe(false);
    expect(store.view).toMatchObject({ days: 3, note: false });
    await store.noteShown();
    expect(await settingEvents()).toHaveLength(1);
    // The learner opens Learn again.
    const next = await reload();
    expect(next.view.note).toBe(false);
    await next.noteShown();
    expect(await settingEvents()).toHaveLength(1);
  });

  it('a failed write does not stop the page, and the note can show again', async () => {
    quiet();
    await pulled(practice());
    await synced();
    const store = newStore();
    await store.read();
    const append = vi.spyOn(log(), 'append').mockRejectedValue(new Error('QuotaExceededError'));
    await expect(store.noteShown()).resolves.toBeUndefined();
    // `dayNoteSeen` is a setting, so its failed write counts (spec section 7, rule 7).
    expect(store.persistent).toBe(false);
    // The value stays in memory, so the note does not show again in this page load.
    append.mockRestore();
    await store.read();
    expect(store.settings.dayNoteSeen).toBe(true);
    expect(store.view.note).toBe(false);
    await store.noteShown();
    expect(await settingEvents()).toHaveLength(0);
    // A saved choice of the goal does not save the note.
    await store.setDailyGoal(20);
    expect(store.persistent).toBe(false);
    // After a reload, the note shows again (spec section 6, rule 6).
    const next = await reload();
    expect(next.persistent).toBe(true);
    expect(next.settings.dailyGoal).toBe(20);
    expect(next.view.note).toBe(true);
  });
});

describe('the streak that a place showed', () => {
  const seenIn = async (place: string) =>
    (await seenRows()).find((row) => row.key === `streakSeen:${place}`)?.value;

  async function ready(events = practice()) {
    await pulled(events);
    await synced();
    const store = newStore();
    await store.read();
    return store;
  }

  it('plays one time in each place, and saves the streak at once', async () => {
    const store = await ready();
    expect(store.showStreak('end')).toEqual({ kind: 'other' });
    expect(store.showStreak('bar')).toEqual({ kind: 'other' });
    expect(store.showStreak('end')).toEqual({ kind: 'none' });
    await store.saved();
    expect(await seenRows()).toEqual([
      { key: 'streakSeen:bar', value: { count: 3, start: janDay(8) } },
      { key: 'streakSeen:end', value: { count: 3, start: janDay(8) } },
    ]);

    // A reload: no motion in the 2 places. The card did not show yet.
    const next = await reload();
    expect(next.showStreak('end')).toEqual({ kind: 'none' });
    expect(next.showStreak('bar')).toEqual({ kind: 'none' });
    expect(next.showStreak('card')).toEqual({ kind: 'other' });
  });

  it('gives a rise on the next day, with the old number', async () => {
    page.now = jan(9, 18);
    const store = await ready([lesson(jan(8)), lesson(jan(9))]);
    expect(store.showStreak('bar')).toEqual({ kind: 'other' });
    await store.saved();
    page.now = jan(10, 18);
    await pulled([lesson(jan(10))]);
    await store.read();
    expect(store.showStreak('bar')).toEqual({ kind: 'rise', from: 2 });
    expect(store.showStreak('bar')).toEqual({ kind: 'none' });
  });

  it('row 86: the same count with a new start is no change, and the new start is saved', async () => {
    // Seen 5 from 3 January. Now 5 from 4 January, as after a change of time zone.
    page.now = jan(8, 18);
    const store = await ready([4, 5, 6, 7, 8].map((date) => lesson(jan(date))));
    const db = await log().database();
    await db.kv.put({ key: 'streakSeen:bar', value: { count: 5, start: janDay(3) } });
    await store.read();
    expect(store.showStreak('bar')).toEqual({ kind: 'none' });
    await store.saved();
    expect(await seenIn('bar')).toEqual({ count: 5, start: janDay(4) });
    // Then 6 from 4 January.
    page.now = jan(9, 18);
    await pulled([lesson(jan(9))]);
    const next = await reload();
    expect(next.showStreak('bar')).toEqual({ kind: 'rise', from: 5 });
  });

  it('with no streak, saves nothing and the last value stays', async () => {
    // A missed day: practice on 7 and 8 January, not on 9 January, not today.
    const store = await ready([lesson(jan(7)), lesson(jan(8))]);
    const db = await log().database();
    await db.kv.put({ key: 'streakSeen:bar', value: { count: 2, start: janDay(7) } });
    await store.read();
    expect(store.view).toMatchObject({ days: 2, streak: null });
    expect(store.showStreak('bar')).toEqual({ kind: 'none' });
    await store.saved();
    expect(await seenIn('bar')).toEqual({ count: 2, start: janDay(7) });
    // Practice today: only the 1 comes in.
    await pulled([lesson(jan(10))]);
    await store.read();
    expect(store.showStreak('bar')).toEqual({ kind: 'start' });
  });

  it('a place that does not show saves nothing', async () => {
    const store = await ready([...practice(), setting(jan(8), { showDayCount: false })]);
    expect(store.showStreak('bar')).toEqual({ kind: 'none' });
    await store.saved();
    expect(await seenRows()).toEqual([]);
  });

  it('reads a bad seen value as no seen value', async () => {
    const store = await ready();
    const db = await log().database();
    await db.kv.bulkPut([
      { key: 'streakSeen:bar', value: { count: 0, start: janDay(8) } },
      { key: 'streakSeen:end', value: '3' },
      { key: 'streakSeen:card', value: { count: 2, start: janDay(8) } },
    ]);
    await store.read();
    expect(store.showStreak('bar')).toEqual({ kind: 'other' });
    expect(store.showStreak('end')).toEqual({ kind: 'other' });
    expect(store.showStreak('card')).toEqual({ kind: 'rise', from: 2 });
  });

  it('a streak that a place showed during a read stays seen', async () => {
    const store = await ready();
    const start = await store.begin();
    const events = await log().events();
    expect(store.showStreak('bar')).toEqual({ kind: 'other' });
    // The step read `kv` before the place saved its streak.
    store.finish(start, events);
    expect(store.showStreak('bar')).toEqual({ kind: 'none' });
  });

  it('row 63: a failed save does not stop the page, and the motion can play again', async () => {
    const warn = quiet();
    const store = await ready();
    const db = await log().database();
    const put = vi.spyOn(db.kv, 'put').mockRejectedValue(new Error('QuotaExceededError'));
    expect(store.showStreak('bar')).toEqual({ kind: 'other' });
    await expect(store.saved()).resolves.toBeUndefined();
    expect(put).toHaveBeenCalledTimes(1);
    expect(warn).toHaveBeenCalledTimes(1);
    // The page works: the counts and a later read are there.
    await store.read();
    expect(store.view).toMatchObject({ days: 3, streak: { count: 3 } });
    expect(await seenRows()).toEqual([]);
    // The next page load plays the motion again.
    put.mockRestore();
    expect((await reload()).showStreak('bar')).toEqual({ kind: 'other' });
  });
});
