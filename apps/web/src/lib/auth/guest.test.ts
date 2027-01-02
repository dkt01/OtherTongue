// The guest state (docs/specs/guest-mode.md sections 1, 2 and 4), with the real device and user
// databases and a pretend API. The case numbers are those of section 8.
import 'fake-indexeddb/auto';
import { flushSync } from 'svelte';
import { afterEach, describe, expect, it, vi } from 'vitest';
import type { SessionInfo, SignupRequest } from '../api/client';
import { openUserDb, userDbName } from '../events/db';
import { createEventLog, getEventLog, setEventLogUser } from '../events/log';
import { PERSIST_KEY } from '../events/persist';
import { markReleaseSeen } from '../events/release-seen';
import { tourNow } from '../onboarding/tour-now';
import type { HomeData } from '../path/load';
import { createPracticeStore } from '../practice/store.svelte';
import { startSync } from '../sync/start.svelte';
import { createVisits } from '../whats-new/visit.svelte';
import { failed, type AuthApi, type Result } from './api';
import { createAuth, getAuth, type Auth } from './auth.svelte';
import { readDevice, writeDevice } from './device';
import { GUEST_LOCK, withGuestLock } from './guest-lock';
import { userData, type UserData } from './user-data';

const ASHA: SessionInfo = {
  user_id: '00000000-0000-4000-8000-000000000001',
  username: 'Asha',
  roles: ['student'],
  recovery_codes_left: 10,
  deletion_notice: false,
};
const ok = <T>(value: T): Result<T> => ({ ok: true, value });
const lesson = { type: 'lesson.completed', payload: { lessonId: 'l1' } } as const;

function setup(
  routes: Partial<AuthApi> = {},
  { users = {} as Partial<UserData>, device = { read: readDevice, write: writeDevice } } = {},
) {
  const offline = async (): Promise<Result<never>> => failed('network');
  const api = {
    session: vi.fn(offline),
    login: vi.fn(offline),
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
  const auth = createAuth({ api, device, users: { ...userData, ...users }, announce, reload });
  return { api, auth, announce, reload };
}

async function started(...args: Parameters<typeof setup>) {
  const page = setup(...args);
  await page.auth.start();
  return page;
}

const userDbs = async () =>
  (await indexedDB.databases()).map((db) => db.name).filter((name) => name?.startsWith('ot-user-'));

/** A page load after this one: nothing stays in memory. */
async function restart(...args: Parameters<typeof setup>) {
  await setEventLogUser(null);
  return started(...args);
}

async function guest(...args: Parameters<typeof setup>) {
  const page = await started(...args);
  expect(await page.auth.startGuest()).toBe(true);
  return { ...page, id: page.auth.guestId! };
}

const eventsOf = async (id: string) => {
  const db = await openUserDb(id);
  const events = await db.events.toArray();
  db.close();
  return events;
};

/** A step that waits until the test opens it. */
function gate() {
  let open!: () => void;
  const opened = new Promise<void>((resolve) => (open = resolve));
  return { open, opened };
}

/** The clean-up of the start runs with no wait. */
const settled = () => withGuestLock(async () => {});

const quiet = () => vi.spyOn(console, 'warn').mockImplementation(() => {});

afterEach(async () => {
  vi.useRealTimers();
  await setEventLogUser(null);
  await settled();
  for (const { name } of await indexedDB.databases()) indexedDB.deleteDatabase(name!);
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

describe('the start of a guest', () => {
  it('is signed out with no guest database and no event before the press (case 1)', async () => {
    const { auth } = await started();
    expect([auth.status, auth.guestId, auth.ownerId]).toEqual(['signedOut', null, undefined]);
    expect(() => getEventLog()).toThrow();
    expect(await userDbs()).toEqual([]);
  });

  it('makes a guest with a new ID, its database and its log (case 2)', async () => {
    const { auth, announce, id } = await guest();
    expect([auth.status, auth.user, auth.ownerId, auth.dataHere]).toEqual([
      'guest',
      null,
      id,
      true,
    ]);
    expect((await readDevice()).guestId).toBe(id);
    expect((await readDevice()).cleanUps).toEqual([]);
    expect(await userDbs()).toEqual([userDbName(id)]);
    expect(announce).toHaveBeenCalledWith('user');
    const event = await getEventLog().appendEvent(lesson);
    expect(event.userId).toBe(id);
    // The writer makes outbox rows as for a user.
    expect(await (await getEventLog().database()).outbox.count()).toBe(1);
  });

  it.each<[string, Parameters<typeof setup>[1]]>([
    ['the database cannot be made', { users: { createGuest: () => Promise.reject(new Error()) } }],
    [
      'the guest ID cannot be stored',
      {
        device: {
          read: readDevice,
          write: async (change) => {
            if (change.guestId) throw new Error('no space');
            return writeDevice(change);
          },
        },
      },
    ],
  ])('makes no guest and leaves no database when %s (case 3)', async (_, deps) => {
    quiet();
    const { auth } = await started({}, deps);
    expect(await auth.startGuest()).toBe(false);
    expect(auth.status).toBe('signedOut');
    expect(await readDevice()).toMatchObject({ guestId: null, cleanUps: [] });
    expect(await userDbs()).toEqual([]);
  });

  it('deletes the empty database after a close between the two steps (case 3)', async () => {
    // The state of a press that stopped before it stored `currentGuestId`.
    await writeDevice({ cleanUp: [{ userId: 'half', keepUnsent: false }] });
    await userData.createGuest('half');
    const { auth } = await started();
    expect(auth.status).toBe('signedOut');
    await vi.waitFor(async () => expect(await userDbs()).toEqual([]));
    await vi.waitFor(async () => expect((await readDevice()).cleanUps).toEqual([]));
  });

  it('makes one guest for two tabs, and the second tab uses it (case 4)', async () => {
    const first = await started();
    const second = await started();
    const done = await Promise.all([first.auth.startGuest(), second.auth.startGuest()]);
    expect(done).toEqual([true, false]);
    expect(second.reload).toHaveBeenCalledTimes(1);
    const id = first.auth.guestId!;
    expect(await userDbs()).toEqual([userDbName(id)]);
    expect((await restart()).auth.guestId).toBe(id);
  });

  it('makes no guest after another tab signed in (case 5)', async () => {
    const tab = await started();
    const other = await started({ login: async () => ok(ASHA) });
    await other.auth.signIn('Asha', 'pw');
    expect(await tab.auth.startGuest()).toBe(false);
    expect(tab.reload).toHaveBeenCalledTimes(1);
    expect(await readDevice()).toMatchObject({ userId: ASHA.user_id, guestId: null });
    expect((await restart()).auth.user?.userId).toBe(ASHA.user_id);
  });

  it('gives a second press the answer of the first', async () => {
    const { auth, reload } = await started();
    expect(await Promise.all([auth.startGuest(), auth.startGuest()])).toEqual([true, true]);
    expect(reload).not.toHaveBeenCalled();
    expect(await userDbs()).toEqual([userDbName(auth.guestId!)]);
  });

  it('keeps its database when a second page starts during the press', async () => {
    const request = vi.fn(<T>(_: string, work: () => Promise<T>): Promise<T> => {
      const done = queue.then(work);
      queue = done.catch(() => undefined);
      return done;
    });
    let queue: Promise<unknown> = Promise.resolve();
    vi.stubGlobal('navigator', { locks: { request } });
    const made = gate();
    const held = gate();
    const createGuest = async (id: string) => {
      await userData.createGuest(id);
      made.open();
      await held.opened;
    };
    const first = await started({}, { users: { createGuest } });
    await settled();
    const press = first.auth.startGuest();
    await made.opened;
    const before = request.mock.calls.length;
    await started();
    // The clean-up of the second page waits for the lock.
    await vi.waitFor(() => expect(request.mock.calls.length).toBe(before + 1));
    held.open();
    expect(await press).toBe(true);
    await settled();
    expect(await userDbs()).toEqual([userDbName(first.auth.guestId!)]);
  });

  it('takes the lock of all tabs when the browser has Web Locks', async () => {
    const request = vi.fn((_: string, work: () => Promise<unknown>) => work());
    vi.stubGlobal('navigator', { locks: { request } });
    await expect(withGuestLock(async () => 1)).resolves.toBe(1);
    expect(request.mock.calls[0]![0]).toBe(GUEST_LOCK);
  });
});

describe('a guest', () => {
  it('has the same progress offline, also after 31 days (case 6)', async () => {
    const { id } = await guest();
    await getEventLog().appendEvent(lesson);
    vi.useFakeTimers({ toFake: ['Date'], now: Date.now() + 31 * 86_400_000 });
    const { auth } = await restart();
    expect([auth.status, auth.guestId]).toEqual(['guest', id]);
    expect(Object.keys((await getEventLog().progress()).lessons)).toEqual(['l1']);
  });

  it('is not offered to a user whose session ended (case 7)', async () => {
    await (await started({ login: async () => ok(ASHA) })).auth.signIn('Asha', 'pw');
    const { auth } = await restart({ session: async () => failed('unauthenticated') });
    await vi.waitFor(() => expect(auth.expired).toBe(true));
    expect(await auth.startGuest()).toBe(false);
    expect([auth.status, auth.user?.userId, auth.guestId]).toEqual([
      'signedIn',
      ASHA.user_id,
      null,
    ]);
  });

  it('has nothing of the account that signed out before (case 8)', async () => {
    const { auth } = await started({ login: async () => ok(ASHA) });
    await auth.signIn('Asha', 'pw');
    await getEventLog().appendEvent(lesson);
    await auth.signOut();
    expect(await auth.startGuest()).toBe(true);
    expect(await getEventLog().events()).toEqual([]);
    expect(await userDbs()).toEqual([userDbName(auth.guestId!)]);
  });

  it('sends no push, no pull and no session request (case 9)', async () => {
    const fetch = vi.fn(async () => new Response('{}', { status: 500 }));
    vi.stubGlobal('fetch', fetch);
    const { auth, api } = await guest();
    // A sync loop opens the database as soon as it starts. So no open means no sync loop.
    const opened = vi.spyOn(getEventLog(), 'database');
    startSync(auth);
    flushSync();
    expect(opened).not.toHaveBeenCalled();
    await getEventLog().appendEvent(lesson);
    auth.hear('session');
    await auth.refresh();
    await auth.flushLogout();
    expect(fetch).not.toHaveBeenCalled();
    expect(api.session).not.toHaveBeenCalled();
    expect(api.logout).not.toHaveBeenCalled();
  });

  it('sends a sign-out that the server did not get, and nothing else', async () => {
    const { auth } = await started({ login: async () => ok(ASHA) });
    await auth.signIn('Asha', 'pw');
    await auth.signOut();
    await auth.startGuest();
    const after = await restart({ logout: vi.fn(async () => ok(true as const)) });
    await vi.waitFor(async () => expect((await readDevice()).pendingLogout).toBe(false));
    expect(after.api.logout).toHaveBeenCalledTimes(1);
    expect(after.api.session).not.toHaveBeenCalled();
  });

  it('asks the browser to keep the data at the start of an installed app', async () => {
    vi.stubGlobal('matchMedia', () => ({ matches: true }));
    const { auth } = await guest();
    startSync(auth);
    flushSync();
    await vi.waitFor(async () =>
      expect(await (await getEventLog().database()).kv.get(PERSIST_KEY)).toBeDefined(),
    );
  });

  it('writes nothing, and makes no database, after the database is gone', async () => {
    const { id } = await guest();
    const open = getEventLog();
    await open.appendEvent(lesson);
    const db = await open.database();
    await userData.removeUser(id);
    expect(db.isOpen()).toBe(false);
    await expect(open.appendEvent(lesson)).rejects.toThrow();
    // A log that did not open the database before.
    quiet();
    await expect(createEventLog(id, { create: false }).appendEvent(lesson)).rejects.toThrow();
    expect(await userDbs()).toEqual([]);
  });

  it('keeps the progress at a start, with `ot-user-local` there too (case 11)', async () => {
    (await openUserDb('local')).close();
    const { id } = await guest();
    await getEventLog().appendEvent(lesson);
    await restart();
    await settled();
    expect(await eventsOf(id)).toHaveLength(1);
    expect((await userDbs()).sort()).toEqual([userDbName(id), userDbName('local')].sort());
  });

  it('stays until the answer after a sign-in, and `ot-user-local` goes (case 12)', async () => {
    const local = await openUserDb('local');
    await local.kv.put({ key: 'deviceId', value: 'd' });
    local.close();
    const { auth, id } = await guest({ login: async () => ok(ASHA) });
    await getEventLog().appendEvent(lesson);
    expect((await auth.signIn('Asha', 'pw')).ok).toBe(true);
    expect([auth.status, auth.guestId, auth.ownerId]).toEqual(['signedIn', id, ASHA.user_id]);
    expect(await getEventLog().events()).toEqual([]);
    await vi.waitFor(async () => expect(await userDbs()).not.toContain(userDbName('local')));
    expect(await eventsOf(id)).toHaveLength(1);
    // Also after a sign-out: the device has that guest again.
    await auth.signOut();
    expect([auth.status, auth.guestId]).toEqual(['guest', id]);
    expect(await getEventLog().events()).toHaveLength(1);
  });

  it('gets the tour, the day counts and "What\'s new" with no sync', async () => {
    const auth: Auth = getAuth();
    await auth.start();
    await auth.startGuest();

    const found = { course: { lessons: [{}] }, onboardingDone: false, progress: {} } as unknown;
    expect(await tourNow(found as HomeData, false)).toBe(true);
    expect(await tourNow(found as HomeData, false)).toBe(false);

    const practice = createPracticeStore();
    await practice.read();
    expect(practice.counts).not.toBeNull();

    await createVisits('9.9.9').askOtherPlace({
      synced: false,
      onboardingDone: false,
      hasProgress: false,
      releaseSeen: null,
      rejectedRelease: null,
    });
    await vi.waitFor(async () => expect(await getEventLog().events()).toHaveLength(1));
    // The same version is not a second event.
    await markReleaseSeen(getEventLog(), '9.9.9');
    expect(await getEventLog().events()).toHaveLength(1);
  });
});

describe('the discard of a guest', () => {
  it('removes the data, and each tab shows the first page (case 37)', async () => {
    const first = await guest();
    await getEventLog().appendEvent(lesson);
    const second = await started();
    expect(await first.auth.discardGuest()).toBe(true);
    expect([first.auth.status, first.auth.guestId]).toEqual(['signedOut', null]);
    expect(first.announce).toHaveBeenLastCalledWith('user');
    expect(await userDbs()).toEqual([]);
    expect(() => getEventLog()).toThrow();
    second.auth.hear('user');
    expect(second.reload).toHaveBeenCalled();
    expect((await restart()).auth.status).toBe('signedOut');
  });

  it('lets the person continue after a failed delete, and tries again (case 39)', async () => {
    quiet();
    const broken = { removeUser: () => Promise.reject(new Error('blocked')) };
    const { auth, id } = await guest({}, { users: broken });
    await getEventLog().appendEvent(lesson);
    expect(await auth.discardGuest()).toBe(true);
    expect(auth.status).toBe('signedOut');
    expect((await readDevice()).cleanUps).toEqual([{ userId: id, keepUnsent: false }]);

    // A new guest has another ID and no progress (case 10).
    expect(await auth.startGuest()).toBe(true);
    expect(auth.guestId).not.toBe(id);
    expect(await getEventLog().events()).toEqual([]);

    await restart();
    await vi.waitFor(async () => expect((await readDevice()).cleanUps).toEqual([]));
    expect(await userDbs()).not.toContain(userDbName(id));
  });

  it('changes nothing after another tab signed in', async () => {
    const tab = await guest();
    await getEventLog().appendEvent(lesson);
    await writeDevice({ userId: ASHA.user_id });
    expect(await tab.auth.discardGuest()).toBe(false);
    expect(tab.reload).toHaveBeenCalledTimes(1);
    expect((await readDevice()).guestId).toBe(tab.id);
    expect(await eventsOf(tab.id)).toHaveLength(1);
  });

  it('removes a waiting guest, and the user stays signed in', async () => {
    const { auth, id } = await guest({ login: async () => ok(ASHA) });
    await getEventLog().appendEvent(lesson);
    await auth.signIn('Asha', 'pw');
    expect(await auth.discardGuest()).toBe(true);
    expect([auth.status, auth.guestId, auth.ownerId]).toEqual(['signedIn', null, ASHA.user_id]);
    expect(await userDbs()).not.toContain(userDbName(id));
    await expect(getEventLog().appendEvent(lesson)).resolves.toMatchObject({
      userId: ASHA.user_id,
    });
  });

  it('keeps the guest and the log of a user who signs in during the wait for the lock', async () => {
    const { auth, id, reload } = await guest({ login: async () => ok(ASHA) });
    await getEventLog().appendEvent(lesson);
    const held = gate();
    const holder = withGuestLock(() => held.opened);
    const signIn = auth.signIn('Asha', 'pw');
    // The sign-in saved the user, and now waits for the lock. The page still shows the guest.
    await vi.waitFor(async () => expect((await readDevice()).userId).toBe(ASHA.user_id));
    expect(auth.status).toBe('guest');
    const discard = auth.discardGuest();
    held.open();
    await holder;
    expect(await discard).toBe(false);
    expect((await signIn).ok).toBe(true);
    expect([auth.status, auth.guestId]).toEqual(['signedIn', id]);
    expect(await userDbs()).toContain(userDbName(id));
    await expect(getEventLog().appendEvent(lesson)).resolves.toMatchObject({
      userId: ASHA.user_id,
    });
    expect(reload).toHaveBeenCalledTimes(1);
  });

  it('lets a sign-out run during the delete of a waiting guest', async () => {
    const held = gate();
    const deleting = gate();
    const removeUser = async (id: string) => {
      deleting.open();
      await held.opened;
      return userData.removeUser(id);
    };
    const { auth } = await guest({ login: async () => ok(ASHA) }, { users: { removeUser } });
    await getEventLog().appendEvent(lesson);
    await auth.signIn('Asha', 'pw');
    const discard = auth.discardGuest();
    await deleting.opened;
    // The tab knows that the guest is gone, before the delete ends.
    expect(auth.guestId).toBeNull();
    const out = auth.signOut();
    held.open();
    expect(await out).toBe(true);
    expect(await discard).toBe(true);
  });

  it('keeps the guest when the change cannot be saved', async () => {
    quiet();
    const device = {
      read: readDevice,
      write: async (change: Parameters<typeof writeDevice>[0]) => {
        if (change.guestId === null) throw new Error('no space');
        return writeDevice(change);
      },
    };
    const { auth, id } = await guest({}, { device });
    expect(await auth.discardGuest()).toBe(false);
    expect([auth.status, auth.guestId]).toEqual(['guest', id]);
    await expect(getEventLog().appendEvent(lesson)).resolves.toMatchObject({ userId: id });
  });
});

describe('a change in another tab during a request', () => {
  it('loads the page only after the answer of a sign-in', async () => {
    const answer = gate();
    const login = vi.fn(async () => {
      await answer.opened;
      return ok(ASHA);
    });
    const { auth, reload } = await started({ login });
    const signIn = auth.signIn('Asha', 'pw');
    await vi.waitFor(() => expect(login).toHaveBeenCalled());
    auth.hear('user');
    expect(reload).not.toHaveBeenCalled();
    answer.open();
    expect((await signIn).ok).toBe(true);
    expect((await readDevice()).userId).toBe(ASHA.user_id);
    expect(reload).toHaveBeenCalledTimes(1);
  });

  it('keeps the codes of a sign-up, and loads the page when they are gone', async () => {
    const answer = gate();
    const signup = vi.fn(async () => {
      await answer.opened;
      return ok(['code-1']);
    });
    const { auth, reload } = await started({ signup, session: async () => ok(ASHA) });
    const signUp = auth.signUp({ username: 'Asha', password: 'pw' } as SignupRequest);
    await vi.waitFor(() => expect(signup).toHaveBeenCalled());
    auth.hear('user');
    expect(reload).not.toHaveBeenCalled();
    answer.open();
    expect((await signUp).ok).toBe(true);
    expect((await readDevice()).userId).toBe(ASHA.user_id);
    expect(auth.newAccount?.codes).toEqual(['code-1']);
    expect(reload).not.toHaveBeenCalled();
    auth.dismissCodes();
    expect(reload).toHaveBeenCalledTimes(1);
  });

  it('keeps the user when the sign-out cannot be saved', async () => {
    const { auth, reload } = await started({ login: async () => ok(ASHA) });
    await auth.signIn('Asha', 'pw');
    // Another tab made a guest.
    await writeDevice({ guestId: 'other' });
    expect(await auth.signOut()).toBe(false);
    expect(reload).toHaveBeenCalledTimes(1);
    expect([auth.status, auth.user?.userId]).toEqual(['signedIn', ASHA.user_id]);
    expect((await readDevice()).userId).toBe(ASHA.user_id);
    await expect(getEventLog().appendEvent(lesson)).resolves.toMatchObject({
      userId: ASHA.user_id,
    });
  });
});

describe('a change of the device table', () => {
  it('changes nothing when the user or the guest is not the expected one', async () => {
    await writeDevice({ guestId: 'g' });
    const expect_ = { userId: null, guestId: null };
    expect(await writeDevice({ userId: 'u', expect: expect_ })).toBe(false);
    expect(await readDevice()).toMatchObject({ userId: null, guestId: 'g' });
    expect(await writeDevice({ guestId: null, expect: { userId: null, guestId: 'g' } })).toBe(true);
    expect((await readDevice()).guestId).toBeNull();
  });

  it('sets the user of an accepted session, also when another tab made a guest', async () => {
    // Another tab presses while this one saves the account.
    const users = {
      saveUsername: async (userId: string, name: string) => {
        await writeDevice({ guestId: 'other' });
        return userData.saveUsername(userId, name);
      },
    };
    const { auth, announce } = await started({ login: async () => ok(ASHA) }, { users });
    expect((await auth.signIn('Asha', 'pw')).ok).toBe(true);
    expect([auth.status, auth.guestId]).toEqual(['signedIn', 'other']);
    expect(await readDevice()).toMatchObject({ userId: ASHA.user_id, guestId: 'other' });
    expect(announce).toHaveBeenCalledWith('user');
  });
});
