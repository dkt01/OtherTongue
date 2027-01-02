// The move of guest progress into an account (docs/specs/guest-mode.md sections 3 and 4), with
// the real device and user databases and a pretend API. The case numbers are those of section 8.
// Two `setup` calls are 2 tabs: they share the databases and the lock.
import 'fake-indexeddb/auto';
import { afterEach, describe, expect, it, vi } from 'vitest';
import type { SessionInfo, SignupRequest } from '../api/client';
import { ENDED_KEY, openUserDb, userDbName } from '../events/db';
import { learnerSettings } from '../events/learner-settings';
import { createEventLog, getEventLog, setEventLogUser, type NewEvent } from '../events/log';
import { rebuildProgress } from '../events/progress';
import type { UserEvent } from '../events/types';
import { syncOnce } from '../sync/engine';
import type { SyncApi } from '../sync/api';
import { failed, type AuthApi, type Result } from './api';
import { createAuth, type Auth } from './auth.svelte';
import { readDevice, writeDevice, type DeviceChange, type DeviceStore } from './device';
import * as guestData from './guest-data';
import { withGuestLock } from './guest-lock';
import { userData, type UserData } from './user-data';

const session = (n: number, username: string): SessionInfo => ({
  user_id: `00000000-0000-4000-8000-00000000000${n}`,
  username,
  roles: ['student'],
  recovery_codes_left: 10,
  deletion_notice: false,
});
const ASHA = session(1, 'Asha');
const RAVI = session(2, 'రవి');
const A = ASHA.user_id;
const ok = <T>(value: T): Result<T> => ({ ok: true, value });
const lesson = { type: 'lesson.completed', payload: { lessonId: 'l1' } } as const;
const review: NewEvent = {
  type: 'srs.reviewed',
  payload: {
    itemRef: 'te-lex-amma',
    quizType: 'recognition',
    promptFacet: 'script',
    answerFacet: 'gloss',
    grade: 'correct',
    lessonId: 'l1',
  },
};

interface Options {
  users?: Partial<UserData & typeof guestData>;
  device?: DeviceStore;
}

const realDevice: DeviceStore = { read: readDevice, write: writeDevice };

/** A device store whose write fails for each change that `broken` picks. */
const failing = (broken: (change: DeviceChange) => boolean): DeviceStore => ({
  read: readDevice,
  write: async (change) => {
    if (broken(change)) throw new Error('no space');
    return writeDevice(change);
  },
});
const noStep1 = failing((change) => change.move !== undefined);
const noStep4 = failing((change) => change.endMoves !== undefined && change.userId === undefined);
const noSignOut = failing((change) => change.pendingLogout === true);
const noSpace = () => Promise.reject(new Error('no space'));

function setup(routes: Partial<AuthApi> = {}, { users = {}, device = realDevice }: Options = {}) {
  const offline = async (): Promise<Result<never>> => failed('network');
  const api = {
    session: vi.fn(offline),
    login: vi.fn(async (name: string) => ok(name === 'Asha' ? ASHA : RAVI)),
    signup: vi.fn(offline),
    renewCodes: vi.fn(offline),
    recover: vi.fn(offline),
    resetRequest: vi.fn(offline),
    resetConfirm: vi.fn(offline),
    logout: vi.fn(async (): Promise<Result<true>> => failed('network')),
    setEmail: vi.fn(offline),
    verifyEmail: vi.fn(offline),
  };
  Object.assign(api, routes);
  const announce = vi.fn();
  const reload = vi.fn();
  const moved = vi.fn();
  const auth = createAuth({
    api,
    device,
    users: { ...userData, ...users },
    announce,
    reload,
    moved,
  });
  return { api, auth, announce, reload, moved };
}

async function started(...args: Parameters<typeof setup>) {
  const page = setup(...args);
  await page.auth.start();
  await checked(page.auth);
  return page;
}

/** Waits for a check that the app started itself. */
const checked = (auth: Auth) => vi.waitFor(() => expect(auth.checkingGuest).toBe(false));

/** A page load after this one: nothing stays in memory. */
async function restart(...args: Parameters<typeof setup>) {
  await setEventLogUser(null);
  return started(...args);
}

/** A guest with these events. */
async function guest(events: readonly NewEvent[] = [lesson], ...args: Parameters<typeof setup>) {
  const page = await started(...args);
  expect(await page.auth.startGuest()).toBe(true);
  for (const event of events) await getEventLog().appendEvent(event);
  return { ...page, id: page.auth.guestId! };
}

/** A guest that signed in to the account of Asha, before the answer. */
async function waiting(...args: Parameters<typeof setup>) {
  const page = await guest([lesson], ...args);
  expect((await page.auth.signIn('Asha', 'pw')).ok).toBe(true);
  return { ...page, question: page.auth.guestQuestion! };
}

const stored = async (id: string) => {
  const db = await openUserDb(id, { create: false });
  const out = {
    events: await db.events.toArray(),
    outbox: await db.outbox.toArray(),
    ended: (await db.kv.get(ENDED_KEY)) !== undefined,
  };
  db.close();
  return out;
};

const userDbs = async () =>
  (await indexedDB.databases()).map((db) => db.name).filter((name) => name?.startsWith('ot-user-'));

/** A step that waits until the test opens it. */
function gate() {
  let open!: () => void;
  const opened = new Promise<void>((resolve) => (open = resolve));
  return { open, opened };
}

const quiet = () => vi.spyOn(console, 'warn').mockImplementation(() => {});

/** Another tab that still has the guest log open. */
const otherTab = (id: string) => createEventLog(id, { create: false });

const signedIn = (auth: Auth) => [auth.status, auth.user?.userId];

afterEach(async () => {
  vi.useRealTimers();
  await setEventLogUser(null);
  await withGuestLock(async () => {});
  for (const { name } of await indexedDB.databases()) indexedDB.deleteDatabase(name!);
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

describe('the question', () => {
  it('does not come after a sign-in or sign-up that fails (case 13)', async () => {
    const { auth, id } = await guest([lesson], { login: async () => failed('network') });
    expect((await auth.signIn('Asha', 'pw')).ok).toBe(false);
    expect((await auth.signUp({ username: 'Asha', password: 'pw' } as SignupRequest)).ok).toBe(
      false,
    );
    expect([auth.status, auth.guestId, auth.guestQuestion]).toEqual(['guest', id, null]);
    expect((await stored(id)).events).toHaveLength(1);
  });

  it('comes after a sign-up, with the codes first and no new load (case 14)', async () => {
    const { auth, reload, id } = await guest([lesson], {
      signup: async () => ok(['code-1']),
      session: async () => ok(ASHA),
    });
    await auth.signUp({ username: 'Asha', password: 'pw' } as SignupRequest);
    expect(auth.newAccount?.codes).toEqual(['code-1']);
    expect(auth.guestQuestion).toMatchObject({ guestId: id, row: 'current', failed: false });
    expect(auth.checkingGuest).toBe(false);
    expect(reload).not.toHaveBeenCalled();
  });

  it('comes for a guest that another tab made during a sign-up (case 15)', async () => {
    const saveUsername = async (userId: string, name: string) => {
      await userData.createGuest('other');
      await createEventLog('other').appendEvent(lesson);
      await writeDevice({ guestId: 'other' });
      return userData.saveUsername(userId, name);
    };
    const { auth } = await started(
      { signup: async () => ok(['code-1']), session: async () => ok(ASHA) },
      { users: { saveUsername } },
    );
    await auth.signUp({ username: 'Asha', password: 'pw' } as SignupRequest);
    expect([auth.status, auth.newAccount?.codes]).toEqual(['signedIn', ['code-1']]);
    expect(auth.guestQuestion?.guestId).toBe('other');
  });

  it.each<[string, (auth: Auth) => Promise<unknown>]>([
    ['a sign-in', (auth) => auth.signIn('Asha', 'pw')],
    ['a recovery code', (auth) => auth.recover({} as never)],
    ['a reset link', (auth) => auth.resetPassword({} as never)],
  ])('comes after %s to an account with progress (case 16)', async (_, enter) => {
    (await openUserDb(A)).close();
    await createEventLog(A).appendEvent(lesson);
    const { auth, id } = await guest([lesson], {
      recover: async () => ok(ASHA),
      resetConfirm: async () => ok(ASHA),
    });
    await enter(auth);
    expect(auth.user?.username).toBe('Asha');
    expect(auth.guestQuestion).toMatchObject({ guestId: id, row: 'current' });
  });

  it('gives the counts of the guest progress', async () => {
    const at = new Date('2026-12-29T10:00:00.000Z');
    const page = await guest([lesson, { ...review, occurredAt: at } as NewEvent]);
    await page.auth.signIn('Asha', 'pw');
    const counts = page.auth.guestQuestion!.counts!;
    expect([counts.lessonsDone, counts.itemsInReview]).toEqual([1, 1]);
    const latest = (await stored(page.id)).events.map((e) => e.occurredAt).sort();
    expect(counts.lastPractice).toBe(latest.at(-1));
  });

  it('has no date with no practice', () => {
    const start = { id: '1', type: 'lesson.started', v: 1, payload: { lessonId: 'l1' } };
    const events = [{ ...start, occurredAt: '2026-12-29T10:00:00Z' } as unknown as UserEvent];
    expect(guestData.guestCounts(events)).toEqual({
      lessonsDone: 0,
      itemsInReview: 0,
      lastPractice: null,
    });
  });

  it('comes again at the next start after a close before the answer (case 23)', async () => {
    const { id } = await waiting();
    const { auth } = await restart();
    expect(auth.guestQuestion).toMatchObject({ guestId: id, row: 'current', failed: false });
  });
});

describe('a guest with no lesson progress', () => {
  it('goes away with no question, also its settings (case 17)', async () => {
    const setting = { type: 'setting.changed', payload: { dailyGoal: 20 } } as const;
    const { auth, id } = await guest([review, setting]);
    await auth.signIn('Asha', 'pw');
    expect([auth.guestQuestion, auth.guestId]).toEqual([null, null]);
    expect(await userDbs()).not.toContain(userDbName(id));
    expect((await stored(A)).events).toEqual([]);
    expect((await readDevice()).cleanUps).toEqual([]);
  });

  it('keeps a lesson that another tab stores before the end mark (case 17)', async () => {
    const endGuestWithNoLessons = async (id: string) => {
      await otherTab(id).appendEvent(lesson);
      return guestData.endGuestWithNoLessons(id);
    };
    const { auth, id } = await guest([], {}, { users: { endGuestWithNoLessons } });
    await auth.signIn('Asha', 'pw');
    expect(auth.guestQuestion).toMatchObject({ guestId: id, row: 'current' });
    expect((await stored(id)).ended).toBe(false);
  });

  it('takes no write of another tab after the end mark (case 17)', async () => {
    let late: Promise<unknown> | undefined;
    const device: DeviceStore = {
      read: readDevice,
      write: async (change) => {
        if (change.guestId === null) {
          late = otherTab((await readDevice()).guestId!).appendEvent(lesson);
          await expect(late).rejects.toThrow('the log has ended');
        }
        return writeDevice(change);
      },
    };
    const { auth } = await guest([], {}, { device });
    await auth.signIn('Asha', 'pw');
    expect(late).toBeDefined();
    expect(auth.guestQuestion).toBeNull();
    expect(await userDbs()).toEqual([userDbName(A)]);
  });

  it.each(['add', 'discard'])('asks after a failed read, and "%s" works (case 18)', async (how) => {
    quiet();
    const { auth, id } = await guest([], {}, { users: { endGuestWithNoLessons: noSpace } });
    await auth.signIn('Asha', 'pw');
    expect(auth.guestQuestion).toEqual({
      guestId: id,
      row: 'current',
      counts: null,
      failed: false,
    });
    expect((await stored(id)).ended).toBe(false);
    const asked = auth.guestQuestion!;
    if (how === 'add') expect(await auth.addGuest(asked)).toBe('added');
    else expect(await auth.discardGuest(asked)).toBe(true);
    expect([auth.guestQuestion, auth.guestId]).toEqual([null, null]);
  });
});

describe('a discard that did not end', () => {
  const noDiscard = failing((change) => change.guestId === null);

  it('ends at the next start, also with no current user (case 59)', async () => {
    const { id } = await guest([]);
    await guestData.endGuest(id);
    const { auth } = await restart();
    expect([auth.status, auth.guestId]).toEqual(['signedOut', null]);
    await vi.waitFor(async () => expect(await userDbs()).toEqual([]));
  });

  it('ends before a sign-out (case 59)', async () => {
    quiet();
    let broken = true;
    const device = failing((change) => broken && change.guestId === null);
    const { auth, id } = await guest([], {}, { device });
    await auth.signIn('Asha', 'pw');
    expect([auth.guestQuestion, auth.guestId]).toEqual([null, id]);
    broken = false;
    expect(await auth.signOut()).toBe(true);
    expect([auth.status, auth.guestId]).toEqual(['signedOut', null]);
    expect(await userDbs()).toEqual([]);
  });

  it('ends at the next start of the signed-in user (case 59)', async () => {
    quiet();
    const { id } = await guest([], {}, { device: noDiscard });
    const page = setup({}, { device: noDiscard });
    await setEventLogUser(null);
    await page.auth.start();
    await page.auth.signIn('Asha', 'pw');
    const { auth } = await restart();
    expect([auth.guestId, auth.guestQuestion]).toEqual([null, null]);
    await vi.waitFor(async () => expect(await userDbs()).not.toContain(userDbName(id)));
  });
});

describe('"add"', () => {
  it('runs once for 2 presses, with no new load', async () => {
    const { auth, reload, question } = await waiting();
    const presses = [auth.addGuest(question), auth.addGuest(question)];
    expect(await Promise.all(presses)).toEqual(['added', 'added']);
    expect(reload).not.toHaveBeenCalled();
  });

  it('copies nothing after a sign-out in another tab', async () => {
    quiet();
    const copyGuestEvents = vi.fn(noSpace);
    const one = await waiting({}, { users: { copyGuestEvents } });
    await one.auth.addGuest(one.question);
    const asked = one.auth.guestQuestion!;
    const two = await restart({}, { users: { copyGuestEvents } });
    expect(await two.auth.signOut()).toBe(true);
    copyGuestEvents.mockImplementation(guestData.copyGuestEvents as () => Promise<never>);
    expect(await one.auth.addGuest(asked)).toBe('outdated');
    expect(one.reload).toHaveBeenCalled();
    expect(await userDbs()).toEqual([userDbName(one.id)]);
    expect((await readDevice()).moves).toHaveLength(1);
  });

  it('moves each event one time, and only `userId` changes (case 19)', async () => {
    const { auth, id, question, moved, announce } = await waiting();
    const before = (await stored(id)).events;
    expect(await auth.addGuest(question)).toBe('added');
    const account = await stored(A);
    expect(account.events).toEqual(before.map((event) => ({ ...event, userId: A })));
    expect(account.outbox.map((row) => row.id)).toEqual(before.map((event) => event.id));
    expect([auth.guestId, auth.guestQuestion]).toEqual([null, null]);
    expect(await userDbs()).toEqual([userDbName(A)]);
    expect(await readDevice()).toMatchObject({ guestId: null, moves: [], cleanUps: [] });
    expect(moved).toHaveBeenCalledExactlyOnceWith(A);
    expect(announce).toHaveBeenLastCalledWith('guest');
  });

  it('adds up the completions, and the latest goal wins (case 20)', async () => {
    const goal = (dailyGoal: 10 | 30, day: number): NewEvent => ({
      type: 'setting.changed',
      payload: { dailyGoal },
      occurredAt: new Date(Date.UTC(2026, 11, day)),
    });
    const log = createEventLog(A);
    await log.appendEvent(lesson);
    await log.appendEvent(goal(30, 20));
    const { auth } = await guest([lesson, goal(10, 10)]);
    await auth.signIn('Asha', 'pw');
    await auth.addGuest(auth.guestQuestion!);
    const { events } = await stored(A);
    expect(rebuildProgress(events).lessons.l1!.completions).toBe(2);
    expect(learnerSettings(events).dailyGoal).toBe(30);
  });

  it('completes with no network, and the events wait in the outbox (case 21)', async () => {
    const { auth, api, question } = await waiting();
    expect(await auth.addGuest(question)).toBe('added');
    expect((await stored(A)).outbox).toHaveLength(1);
    expect(api.session).not.toHaveBeenCalled();
  });

  it('keeps an event that a pull stored before, with no outbox row (cases 22 and 25)', async () => {
    const { auth, id, question } = await waiting();
    const [event] = (await stored(id)).events;
    const db = await openUserDb(A);
    await db.events.add({ ...event!, userId: A, serverSeq: 7 });
    db.close();
    await auth.addGuest(question);
    const account = await stored(A);
    expect(account.events).toEqual([{ ...event!, userId: A, serverSeq: 7 }]);
    expect(account.outbox).toEqual([]);
  });

  it.each<[string, Options]>([
    ['step 1', { users: { endGuest: noSpace } }],
    ['step 2', { users: { copyGuestEvents: noSpace } }],
    ['step 3', { device: noStep4 }],
  ])('completes at the next start after a close after %s (case 24)', async (_, broken) => {
    quiet();
    const { auth, question } = await waiting({}, broken);
    await auth.addGuest(question);
    const after = await restart();
    expect([after.auth.guestQuestion, after.auth.guestId]).toEqual([null, null]);
    expect(await userDbs()).toEqual([userDbName(A)]);
    expect((await stored(A)).events).toHaveLength(1);
    expect((await stored(A)).outbox).toHaveLength(1);
    expect((await readDevice()).moves).toEqual([]);
  });

  it('completes also at the next sign-in', async () => {
    quiet();
    const { auth, question } = await waiting({}, { users: { copyGuestEvents: noSpace } });
    await auth.addGuest(question);
    const page = await restart();
    await page.auth.signIn('Asha', 'pw');
    expect((await stored(A)).events).toHaveLength(1);
  });

  it('is done when step 4 fails, and the next start completes it (case 55)', async () => {
    quiet();
    const { auth, id, question } = await waiting({}, { device: noStep4 });
    expect(await auth.addGuest(question)).toBe('added');
    expect(auth.guestQuestion).toBeNull();
    expect((await readDevice()).moves).toMatchObject([{ guestId: id, accountId: A }]);
    await restart();
    expect((await readDevice()).moves).toEqual([]);
    expect((await stored(A)).events).toHaveLength(1);
    expect((await stored(A)).outbox).toHaveLength(1);
  });

  it('shows the error when step 1 fails, and the guest is as before (case 28)', async () => {
    quiet();
    const { auth, id, question } = await waiting({}, { device: noStep1 });
    expect(await auth.addGuest(question)).toBe('failed');
    expect(auth.guestQuestion).toMatchObject({ row: 'current', failed: true });
    expect(await readDevice()).toMatchObject({ guestId: id, moves: [] });
    expect((await stored(id)).ended).toBe(false);
    expect((await stored(A)).events).toEqual([]);
  });

  it.each(['add', 'discard'])(
    'shows the error after a failed copy; "%s" works (case 28)',
    async (how) => {
      quiet();
      let full = true;
      const copyGuestEvents = (from: string, to: string) =>
        full ? noSpace() : guestData.copyGuestEvents(from, to);
      const { auth, id, question } = await waiting({}, { users: { copyGuestEvents } });
      expect(await auth.addGuest(question)).toBe('failed');
      expect(auth.guestQuestion).toMatchObject({ guestId: id, row: 'move', failed: true });
      expect([auth.guestId, (await stored(A)).events]).toEqual([null, []]);
      expect((await stored(id)).events).toHaveLength(1);
      full = false;
      const asked = auth.guestQuestion!;
      if (how === 'add') expect(await auth.addGuest(asked)).toBe('added');
      else expect(await auth.discardGuest(asked)).toBe(true);
      expect((await stored(A)).events).toHaveLength(how === 'add' ? 1 : 0);
      expect((await readDevice()).moves).toEqual([]);
      expect(await userDbs()).not.toContain(userDbName(id));
    },
  );

  it('moves an event of another tab before the end mark, and refuses one after (case 27)', async () => {
    let late: Promise<unknown> | undefined;
    const endGuest = async (id: string) => {
      await otherTab(id).appendEvent(lesson);
      await guestData.endGuest(id);
      late = otherTab(id).appendEvent(lesson);
      await expect(late).rejects.toThrow('the log has ended');
    };
    const { auth, id, question } = await waiting({}, { users: { endGuest } });
    const open = otherTab(id);
    await open.ready;
    await auth.addGuest(question);
    expect(late).toBeDefined();
    expect((await stored(A)).events).toHaveLength(2);
    quiet();
    await expect(open.appendEvent(lesson)).rejects.toThrow();
    expect(await userDbs()).toEqual([userDbName(A)]);
  });

  it('keeps the rest of a large log in the outbox after 429 (case 34)', async () => {
    const { auth, id } = await guest([]);
    const db = await openUserDb(id);
    const many = Array.from({ length: 10_050 }, (_, i): UserEvent => ({
      id: `e${String(i).padStart(5, '0')}`,
      userId: id,
      deviceId: 'd',
      type: 'lesson.completed',
      v: 1,
      occurredAt: '2026-12-29T10:00:00.000Z',
      payload: { lessonId: 'l1' },
    }));
    await db.events.bulkAdd(many);
    db.close();
    await auth.signIn('Asha', 'pw');
    expect(await auth.addGuest(auth.guestQuestion!)).toBe('added');

    let quota = 10_000;
    const api: SyncApi = {
      push: async (events) => {
        if (quota < events.length) return { ok: false, stop: { kind: 'retry', retryAfter: 60 } };
        quota -= events.length;
        const accepted = events.map((event) => event.id);
        return { ok: true, value: { accepted, duplicates: [], rejected: [] } };
      },
      pull: async () => ({ ok: true, value: { events: [], cursor: 0, hasMore: false } }),
    };
    const account = await openUserDb(A);
    const context = { db: account, userId: A, api, signal: new AbortController().signal };
    const sync = () => syncOnce({ ...context, onData: () => {} });
    expect(await sync()).toEqual({ kind: 'retry', retryAfter: 60 });
    expect(await account.outbox.count()).toBe(50);
    quota = 10_000;
    expect(await sync()).toEqual({ kind: 'done' });
    expect(await account.outbox.count()).toBe(0);
    account.close();
  }, 60_000);

  it('gives a second user nothing of the guest that moved', async () => {
    const { auth, question } = await waiting();
    await auth.addGuest(question);
    await auth.signOut();
    expect([auth.status, auth.guestId]).toEqual(['signedOut', null]);
    await auth.signIn('రవి', 'pw');
    expect(auth.guestQuestion).toBeNull();
    expect((await stored(RAVI.user_id)).events).toEqual([]);
  });
});

describe('2 tabs with the question', () => {
  async function tabs(first?: Options) {
    const one = await waiting({}, first);
    const two = await restart();
    return { one, two, asked: two.auth.guestQuestion! };
  }

  it('count the first answer, "add" (case 26)', async () => {
    const { one, two, asked } = await tabs();
    expect(await one.auth.addGuest(one.question)).toBe('added');
    expect(await two.auth.discardGuest(asked)).toBe(false);
    expect(two.reload).toHaveBeenCalled();
    expect((await stored(A)).events).toHaveLength(1);
  });

  it('count the first answer, "discard" (case 26)', async () => {
    const { one, two, asked } = await tabs();
    expect(await one.auth.discardGuest(one.question)).toBe(true);
    expect(await two.auth.addGuest(asked)).toBe('outdated');
    expect(two.reload).toHaveBeenCalled();
    expect((await stored(A)).events).toEqual([]);
    expect((await readDevice()).moves).toEqual([]);
  });

  it('do not let "add" undo a "discard" after a failed copy (case 26)', async () => {
    quiet();
    const { one } = await tabs({ users: { copyGuestEvents: noSpace } });
    await one.auth.addGuest(one.question);
    const asked = one.auth.guestQuestion!;
    const two = await restart({}, { users: { copyGuestEvents: noSpace } });
    expect(await two.auth.discardGuest()).toBe(true);
    expect(await one.auth.addGuest(asked)).toBe('outdated');
    expect((await stored(A)).events).toEqual([]);
  });

  it('do not let "discard" stop a copy that runs (case 26)', async () => {
    const copying = gate();
    const held = gate();
    const copyGuestEvents = async (from: string, to: string) => {
      copying.open();
      await held.opened;
      return guestData.copyGuestEvents(from, to);
    };
    const { one, two, asked } = await tabs({ users: { copyGuestEvents } });
    const add = one.auth.addGuest(one.question);
    await copying.opened;
    const discard = two.auth.discardGuest(asked);
    held.open();
    expect(await add).toBe('added');
    expect(await discard).toBe(false);
    expect((await stored(A)).events).toHaveLength(1);
  });

  it('read the guest again with no new load after an answer', async () => {
    const { one, two } = await tabs();
    await one.auth.discardGuest();
    two.auth.hear('guest');
    await checked(two.auth);
    expect([two.auth.guestQuestion, two.auth.guestId]).toEqual([null, null]);
    expect(two.reload).not.toHaveBeenCalled();
  });
});

describe('"discard"', () => {
  it('removes the guest data and does not change the account (case 36)', async () => {
    const log = createEventLog(A);
    await log.appendEvent(lesson);
    const before = await stored(A);
    const { auth, question } = await waiting();
    expect(await auth.discardGuest(question)).toBe(true);
    expect([auth.status, auth.guestId, auth.guestQuestion]).toEqual(['signedIn', null, null]);
    expect(await userDbs()).toEqual([userDbName(A)]);
    expect(await stored(A)).toEqual(before);
  });

  it('shows the error when it cannot be saved', async () => {
    quiet();
    const device = failing((change) => change.guestId === null);
    const { auth, id, question } = await waiting({}, { device });
    expect(await auth.discardGuest(question)).toBe(false);
    expect(auth.guestQuestion).toMatchObject({ guestId: id, failed: true });
    expect((await stored(id)).events).toHaveLength(1);
  });
});

describe('a guest that waits for its account', () => {
  /** A failed "add" of Asha, then Ravi signs in with no sign-out before (case 29). */
  async function left() {
    quiet();
    let full = true;
    const copyGuestEvents = (from: string, to: string) =>
      full ? noSpace() : guestData.copyGuestEvents(from, to);
    const users = { copyGuestEvents };
    const page = await waiting({}, { users });
    await page.auth.addGuest(page.question);
    const ravi = await restart({}, { users });
    await ravi.auth.signIn('రవి', 'pw');
    return { ...page, ravi, space: () => (full = false) };
  }

  it('shows nothing of it to another user, and goes to its account (case 29)', async () => {
    const { ravi, id, space } = await left();
    expect([ravi.auth.guestQuestion, ravi.auth.guestId]).toEqual([null, null]);
    expect((await stored(RAVI.user_id)).events).toEqual([]);
    expect(await userDbs()).toContain(userDbName(id));
    space();
    await ravi.auth.signIn('Asha', 'pw');
    expect((await stored(A)).events).toHaveLength(1);
    expect((await readDevice()).moves).toEqual([]);
  });

  it.each(['another user', 'no user'])('goes after 18 months, with %s (case 30)', async (who) => {
    const { ravi, id } = await left();
    if (who === 'no user') await ravi.auth.signOut();
    vi.useFakeTimers({ toFake: ['Date'], now: Date.UTC(2028, 7, 1) });
    await restart();
    await vi.waitFor(async () => expect(await userDbs()).not.toContain(userDbName(id)));
    await vi.waitFor(async () => expect((await readDevice()).moves).toEqual([]));
  });

  it('stays before 18 months', async () => {
    const { ravi, id } = await left();
    await ravi.auth.signOut();
    await restart();
    await withGuestLock(async () => {});
    expect(await userDbs()).toContain(userDbName(id));
    expect((await readDevice()).moves).toHaveLength(1);
  });

  it('comes before the current guest, the oldest first', async () => {
    quiet();
    const users = { copyGuestEvents: noSpace };
    for (const [guestId, since] of [
      ['new', '2026-12-02T00:00:00.000Z'],
      ['old', '2026-12-01T00:00:00.000Z'],
    ] as const) {
      await userData.createGuest(guestId);
      await createEventLog(guestId).appendEvent(lesson);
      await writeDevice({ move: { guestId, accountId: A, since } });
    }
    await userData.createGuest('now');
    await createEventLog('now').appendEvent(lesson);
    await writeDevice({ guestId: 'now' });
    const { auth } = await started({}, { users });
    await auth.signIn('Asha', 'pw');
    const order: string[] = [];
    while (auth.guestQuestion) {
      order.push(auth.guestQuestion.guestId);
      await auth.discardGuest();
      await auth.checkGuest();
    }
    expect(order).toEqual(['old', 'new', 'now']);
  });
});

describe('a deleted account (410)', () => {
  it('gives the guest again before the answer (case 31)', async () => {
    const { auth, id } = await waiting();
    await auth.accountDeleted(A);
    expect([auth.status, auth.guestId, auth.guestQuestion]).toEqual(['guest', id, null]);
    expect(await getEventLog().events()).toHaveLength(1);
  });

  it('takes the moved progress with the account (case 32)', async () => {
    const { auth, question } = await waiting();
    await auth.addGuest(question);
    await auth.accountDeleted(A);
    expect([auth.status, await userDbs()]).toEqual(['signedOut', []]);
  });

  it.each([
    ['a failed copy', { users: { copyGuestEvents: noSpace } }],
    ['a failed step 4', { device: noStep4 }],
  ] as [string, Options][])(
    'deletes the row and the guest after %s (case 32)',
    async (_, broken) => {
      quiet();
      const { auth, question } = await waiting({}, broken);
      await auth.addGuest(question);
      // The 410 write also removes the move row, and it is a sign-out.
      await auth.accountDeleted(A);
      expect(await userDbs()).toEqual([]);
      expect((await readDevice()).moves).toEqual([]);
    },
  );

  it('changes nothing for another user', async () => {
    const { auth, id } = await waiting();
    await auth.accountDeleted(RAVI.user_id);
    expect(signedIn(auth)).toEqual(['signedIn', A]);
    expect((await readDevice()).guestId).toBe(id);
  });
});

describe('"Sign out" on the question', () => {
  /** A failed copy, with the end mark set. */
  async function failedCopy(options: Options = {}) {
    quiet();
    let full = true;
    const copyGuestEvents = (from: string, to: string) =>
      full ? noSpace() : guestData.copyGuestEvents(from, to);
    const users = { copyGuestEvents, ...options.users };
    const page = await waiting({}, { ...options, users });
    expect(await page.auth.addGuest(page.question)).toBe('failed');
    return {
      ...page,
      question: page.auth.guestQuestion!,
      space: () => (full = false),
    };
  }

  it('runs once for 2 presses, with no new load', async () => {
    const { auth, reload, question } = await waiting();
    const presses = [auth.signOutFromQuestion(question), auth.signOutFromQuestion(question)];
    expect(await Promise.all(presses)).toEqual([true, true]);
    expect(reload).not.toHaveBeenCalled();
  });

  it('does not keep the lock for a log that does not close', async () => {
    quiet();
    const { auth, question } = await waiting();
    vi.spyOn(getEventLog(), 'close').mockReturnValue(new Promise(() => {}));
    expect(await auth.signOutFromQuestion(question)).toBe(true);
  }, 15_000);

  it('gives the guest again and sends nothing of it (cases 42 and 44)', async () => {
    const { auth, api, id, question } = await waiting();
    expect(await auth.signOutFromQuestion(question)).toBe(true);
    expect([auth.status, auth.guestId, auth.guestQuestion]).toEqual(['guest', id, null]);
    expect(await getEventLog().events()).toHaveLength(1);
    expect(await userDbs()).toEqual([userDbName(id)]);
    // No network: the app sends the sign-out later.
    expect((await readDevice()).pendingLogout).toBe(true);
    const later = await restart({ logout: vi.fn(async () => ok(true as const)) });
    await vi.waitFor(async () => expect((await readDevice()).pendingLogout).toBe(false));
    expect(later.api.logout).toHaveBeenCalledOnce();
    expect(api.session).not.toHaveBeenCalled();
  });

  it('asks again at the next sign-in, to the correct account (case 43)', async () => {
    const { auth, question } = await waiting();
    await auth.signOutFromQuestion(question);
    await auth.signIn('రవి', 'pw');
    expect(auth.user?.username).toBe('రవి');
    expect(await auth.addGuest(auth.guestQuestion!)).toBe('added');
    expect((await stored(RAVI.user_id)).events).toHaveLength(1);
  });

  it('cancels the "add" after a failed copy (case 46)', async () => {
    const { auth, id, question, space } = await failedCopy();
    expect((await stored(id)).ended).toBe(true);
    expect(await auth.signOutFromQuestion(question)).toBe(true);
    expect([auth.status, auth.guestId]).toEqual(['guest', id]);
    expect((await readDevice()).moves).toEqual([]);
    expect((await stored(id)).ended).toBe(false);
    await expect(getEventLog().appendEvent(lesson)).resolves.toMatchObject({ userId: id });
    space();
    await auth.signIn('Asha', 'pw');
    expect(auth.guestQuestion).toMatchObject({ guestId: id, row: 'current' });
    expect((await stored(A)).events).toEqual([]);
  });

  it.each<[string, Options]>([
    ['remove the end mark', { users: { reopenGuest: noSpace } }],
    ['save the sign-out', { device: noSignOut }],
  ])('keeps the person signed in when it cannot %s (case 47)', async (_, broken) => {
    const { auth, id, question } = await failedCopy(broken);
    expect(await auth.signOutFromQuestion(question)).toBe(false);
    expect(signedIn(auth)).toEqual(['signedIn', A]);
    expect(auth.guestQuestion).toMatchObject({ guestId: id, failed: true });
    expect((await stored(id)).events).toHaveLength(1);
    expect((await readDevice()).moves).toHaveLength(1);
    await expect(getEventLog().appendEvent(lesson)).resolves.toMatchObject({ userId: A });
  });

  it('retries after a close before the sign-out was saved (case 48)', async () => {
    const { auth, id, question } = await failedCopy({ device: noSignOut });
    await auth.signOutFromQuestion(question);
    expect((await stored(id)).ended).toBe(false);
    await restart();
    expect((await stored(A)).events).toHaveLength(1);
    expect((await readDevice()).moves).toEqual([]);
  });

  it('gives a newer guest again, and the older one waits (case 49)', async () => {
    const { auth, id, question } = await failedCopy();
    await userData.createGuest('newer');
    await writeDevice({ guestId: 'newer' });
    expect(await auth.signOutFromQuestion(question)).toBe(true);
    expect([auth.status, auth.guestId]).toEqual(['guest', 'newer']);
    expect((await readDevice()).moves).toMatchObject([{ guestId: id }]);
    expect((await stored(id)).events).toHaveLength(1);
  });

  it('keeps the second row of the account that waits (case 57)', async () => {
    const { auth, id, question } = await failedCopy();
    const since = '2027-01-01T00:00:00.000Z';
    await userData.createGuest('second');
    await writeDevice({ move: { guestId: 'second', accountId: A, since } });
    expect(await auth.signOutFromQuestion(question)).toBe(true);
    expect([auth.status, auth.guestId]).toEqual(['guest', id]);
    expect((await readDevice()).moves).toEqual([{ guestId: 'second', accountId: A, since }]);
    expect(await userDbs()).toContain(userDbName('second'));
  });

  it('is the only sign-out that cancels an "add" (case 58)', async () => {
    const { auth, id } = await failedCopy();
    expect(await auth.signOut()).toBe(true);
    expect([auth.status, auth.guestId]).toEqual(['signedOut', null]);
    expect((await readDevice()).moves).toMatchObject([{ guestId: id, accountId: A }]);
    expect((await stored(id)).ended).toBe(true);
  });

  it('works after a failed read of the guest log (case 52)', async () => {
    quiet();
    const users = { endGuestWithNoLessons: noSpace };
    const { auth, id } = await guest([], {}, { users });
    await auth.signIn('Asha', 'pw');
    expect(await auth.signOutFromQuestion(auth.guestQuestion!)).toBe(true);
    expect([auth.status, auth.guestId]).toEqual(['guest', id]);
    const next = await restart();
    await next.auth.signIn('Asha', 'pw');
    expect([next.auth.guestQuestion, next.auth.guestId]).toEqual([null, null]);
  });

  /** Tab 1 starts a copy that waits, and tab 2 presses "Sign out". */
  async function duringCopy(first: Options) {
    const copying = gate();
    const held = gate();
    const inner = first.users?.endGuest ?? guestData.endGuest;
    const endGuest = async (id: string) => {
      copying.open();
      await held.opened;
      return inner(id);
    };
    const one = await waiting({}, { ...first, users: { ...first.users, endGuest } });
    const two = await restart();
    const add = one.auth.addGuest(one.question);
    return { one, two, add, copying, held };
  }

  it('does not sign out when step 1 of a copy changed the row (case 50)', async () => {
    const { two, add, copying, held } = await duringCopy({});
    const asked = two.auth.guestQuestion!;
    await copying.opened;
    const out = two.auth.signOutFromQuestion(asked);
    held.open();
    expect(await add).toBe('added');
    expect(await out).toBe(false);
    expect(two.reload).toHaveBeenCalled();
    expect((await readDevice()).userId).toBe(A);
  });

  it('signs out when step 1 of a copy failed (case 50)', async () => {
    quiet();
    const one = await waiting({}, { device: noStep1 });
    const two = await restart();
    const add = one.auth.addGuest(one.question);
    const out = two.auth.signOutFromQuestion(two.auth.guestQuestion!);
    expect([await add, await out]).toEqual(['failed', true]);
    expect([two.auth.status, two.auth.guestId]).toEqual(['guest', one.id]);
  });

  it('signs out after a retry that failed in another tab (case 50)', async () => {
    const { auth, question } = await failedCopy();
    const two = await restart({}, { users: { copyGuestEvents: noSpace } });
    expect(await auth.signOutFromQuestion(question)).toBe(true);
    expect(two.auth.guestQuestion).toMatchObject({ row: 'move' });
  });

  it('does not sign out after the answer of another tab (case 53)', async () => {
    const one = await waiting();
    const two = await restart();
    const asked = two.auth.guestQuestion!;
    await one.auth.discardGuest(one.question);
    expect(await two.auth.signOutFromQuestion(asked)).toBe(false);
    expect(two.reload).toHaveBeenCalled();
    expect((await readDevice()).userId).toBe(A);
  });

  it.each(['add', 'discard'])('counts before "%s" in another tab (case 54)', async (how) => {
    const one = await waiting();
    const two = await restart();
    const asked = two.auth.guestQuestion!;
    await one.auth.signOutFromQuestion(one.question);
    if (how === 'add') expect(await two.auth.addGuest(asked)).toBe('outdated');
    else expect(await two.auth.discardGuest(asked)).toBe(false);
    expect(two.reload).toHaveBeenCalled();
    expect(await readDevice()).toMatchObject({ userId: null, guestId: one.id, moves: [] });
    expect((await stored(one.id)).events).toHaveLength(1);
  });
});

describe('code of the guest that does not load', () => {
  afterEach(() => void vi.doUnmock('./guest-move'));

  const unload = () => {
    quiet();
    vi.doMock('./guest-move', () => {
      throw new Error('no chunk');
    });
  };

  it('gives each function its failure value', async () => {
    const { auth, question } = await waiting();
    unload();
    expect(await auth.addGuest(question)).toBe('failed');
    expect(auth.guestQuestion?.failed).toBe(true);
    expect(await auth.discardGuest(question)).toBe(false);
    expect(await auth.signOutFromQuestion(question)).toBe(false);
    await auth.accountDeleted(A);
    expect(signedIn(auth)).toEqual(['signedIn', A]);
    await auth.checkGuest();
  });

  it('starts no guest, and does not stop a start or a sign-out', async () => {
    const { id } = await guest();
    unload();
    const { auth } = await restart();
    expect([auth.status, auth.guestId]).toEqual(['guest', id]);
    await auth.signIn('Asha', 'pw');
    expect(await auth.signOut()).toBe(true);
    await vi.waitFor(async () => expect(await userDbs()).not.toContain(userDbName(A)));
    await writeDevice({ guestId: null });
    const next = await restart();
    expect(await next.auth.startGuest()).toBe(false);
  });

  it('does not stop the other clean-ups', async () => {
    const since = '2027-01-01T00:00:00.000Z';
    await writeDevice({
      move: { guestId: 'waits', accountId: A, since },
      cleanUp: [{ userId: 'earlier', keepUnsent: false }],
    });
    await userData.createGuest('earlier');
    unload();
    await restart();
    await vi.waitFor(async () => expect(await userDbs()).toEqual([]));
  });
});

describe('new recovery codes during an answer in another tab', () => {
  it('stay, with no new load', async () => {
    const answer = gate();
    const renewCodes = vi.fn(async () => {
      await answer.opened;
      return ok(['code-2']);
    });
    const { auth, reload } = await waiting({ renewCodes });
    const result = auth.renewCodes('pw');
    auth.hear('guest');
    answer.open();
    expect((await result).ok).toBe(true);
    expect(auth.newAccount?.codes).toEqual(['code-2']);
    expect(reload).not.toHaveBeenCalled();
  });
});
