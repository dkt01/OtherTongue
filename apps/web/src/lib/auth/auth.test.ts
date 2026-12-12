// The sign-in state with the real device and user databases, and a pretend API.
import 'fake-indexeddb/auto';
import { afterEach, describe, expect, it, vi } from 'vitest';
import type { SessionInfo } from '../api/client';
import { openUserDb, userDbName } from '../events/db';
import { getEventLog, setEventLogUser } from '../events/log';
import { failed, type AuthApi, type Result } from './api';
import { createAuth } from './auth.svelte';
import { readDevice, writeDevice } from './device';
import { userData } from './user-data';

const session = (n: number, more: Partial<SessionInfo> = {}): SessionInfo => ({
  user_id: `00000000-0000-4000-8000-00000000000${n}`,
  username: `user${n}`,
  roles: ['student'],
  deletion_notice: false,
  ...more,
});
const ASHA = session(1, { username: 'Asha', deletion_notice: true });
const RAVI = session(2, { username: 'రవి' });

const ok = <T>(value: T): Result<T> => ({ ok: true, value });
const done = ok<true>(true);
const started = { type: 'lesson.started', payload: { lessonId: 'l1' } } as const;

/** Offline until a test says what a route answers. */
function setup(routes: Partial<AuthApi> = {}) {
  const api = {
    session: vi.fn(async (): Promise<Result<SessionInfo>> => failed('network')),
    login: vi.fn(async (): Promise<Result<SessionInfo>> => failed('network')),
    signup: vi.fn(async (): Promise<Result<true>> => failed('network')),
    logout: vi.fn(async (): Promise<Result<true>> => failed('network')),
  };
  Object.assign(api, routes);
  const announce = vi.fn();
  const auth = createAuth({
    api,
    device: { read: readDevice, write: writeDevice },
    users: userData,
    announce,
  });
  return { api, auth, announce };
}

const userDbs = async () =>
  (await indexedDB.databases()).map((db) => db.name).filter((name) => name?.startsWith('ot-user-'));

async function stored(userId: string) {
  const db = await openUserDb(userId);
  const out = { events: await db.events.toArray(), outbox: await db.outbox.toArray() };
  db.close();
  return out;
}

afterEach(async () => {
  await setEventLogUser(null);
  for (const { name } of await indexedDB.databases()) indexedDB.deleteDatabase(name!);
  vi.restoreAllMocks();
});

describe('start', () => {
  it('is signed out on a new device, with no event log', async () => {
    const { auth, api } = setup();
    await auth.start();
    expect(auth.status).toBe('signedOut');
    expect(() => getEventLog()).toThrow();
    expect(api.session).not.toHaveBeenCalled();
    expect(await userDbs()).toEqual([]);
  });

  it('keeps the last user with no network', async () => {
    await setup({ login: async () => ok(ASHA) }).auth.signIn('Asha', 'pw');
    await setEventLogUser(null);

    const { auth } = setup();
    await auth.start();
    expect(auth.status).toBe('signedIn');
    expect(auth.user).toEqual({ userId: ASHA.user_id, username: 'Asha' });
    expect(auth.expired).toBe(false);
    expect((await getEventLog().appendEvent(started)).userId).toBe(ASHA.user_id);
  });

  it.each([
    ['a 401', failed('unauthenticated')],
    ['a session of another user', ok(RAVI)],
  ])('keeps the user, and asks for a new sign-in, after %s', async (_name, answer) => {
    await setup({ login: async () => ok(ASHA) }).auth.signIn('Asha', 'pw');
    const { auth } = setup({ session: async () => answer });
    await auth.start();
    await vi.waitFor(() => expect(auth.expired).toBe(true));
    expect(auth.status).toBe('signedIn');
    expect(auth.user?.userId).toBe(ASHA.user_id);
  });
});

describe('sign in and sign up', () => {
  it('saves the user for the next start, and shows the deletion notice once', async () => {
    const { auth, announce } = setup({ login: async () => ok(ASHA) });
    await auth.start();
    expect(await auth.signIn('Asha', 'pw')).toEqual(done);
    expect(await readDevice()).toEqual({ userId: ASHA.user_id, pendingLogout: false });
    expect(auth.deletionNotice).toBe(true);
    auth.dismissNotice();
    expect(auth.deletionNotice).toBe(false);
    expect(announce).toHaveBeenCalledOnce();
  });

  it('stays signed out when the sign-in fails', async () => {
    const { auth } = setup({ login: async () => failed('invalid_credentials') });
    await auth.start();
    expect(await auth.signIn('Asha', 'no')).toEqual(failed('invalid_credentials'));
    expect(auth.status).toBe('signedOut');
  });

  it('signs in after a sign-up only when there is a session', async () => {
    const body = { invite_code: 'x', username: 'Asha', password: 'pw' };
    const without = setup({ signup: async () => done });
    await without.auth.start();
    expect(await without.auth.signUp(body)).toEqual(failed('sign_in_needed'));
    expect(without.auth.status).toBe('signedOut');

    const with_ = setup({ signup: async () => done, session: async () => ok(ASHA) });
    expect(await with_.auth.signUp(body)).toEqual(done);
    expect(with_.auth.user?.username).toBe('Asha');
  });

  it('deletes the earlier user with an empty outbox', async () => {
    const { auth } = setup({
      login: vi.fn().mockResolvedValueOnce(ok(ASHA)).mockResolvedValue(ok(RAVI)),
    });
    await auth.signIn('Asha', 'pw');
    await auth.signIn('రవి', 'pw');
    expect(await userDbs()).toEqual([userDbName(RAVI.user_id)]);
  });

  it('keeps only the unsent events of the earlier user', async () => {
    const { auth } = setup({
      login: vi.fn().mockResolvedValueOnce(ok(ASHA)).mockResolvedValue(ok(RAVI)),
    });
    await auth.signIn('Asha', 'pw');
    const sent = await getEventLog().appendEvent(started);
    const unsent = await getEventLog().appendEvent(started);
    const db = await openUserDb(ASHA.user_id);
    await db.outbox.delete(sent.id);
    db.close();

    await auth.signIn('రవి', 'pw');
    expect((await stored(ASHA.user_id)).events).toEqual([unsent]);
    expect((await stored(RAVI.user_id)).events).toEqual([]);
    expect((await getEventLog().appendEvent(started)).userId).toBe(RAVI.user_id);
  });
});

describe('sign out', () => {
  it('counts the unsynced changes', async () => {
    const { auth } = setup({ login: async () => ok(ASHA) });
    await auth.signIn('Asha', 'pw');
    expect(await auth.unsynced()).toBe(0);
    await getEventLog().appendEvent(started);
    expect(await auth.unsynced()).toBe(1);
  });

  it('deletes the data of the user and tells the server', async () => {
    const { auth, api } = setup({ login: async () => ok(ASHA), logout: vi.fn(async () => done) });
    await auth.signIn('Asha', 'pw');
    await getEventLog().appendEvent(started);

    expect(await auth.signOut()).toBe(true);
    expect(auth.status).toBe('signedOut');
    expect(await userDbs()).toEqual([]);
    expect(() => getEventLog()).toThrow();
    await vi.waitFor(async () =>
      expect(await readDevice()).toEqual({ userId: null, pendingLogout: false }),
    );
    expect(api.logout).toHaveBeenCalledOnce();
  });

  it('sends a sign-out made offline at the next start, before a new sign-in', async () => {
    const first = setup({ login: async () => ok(ASHA) });
    await first.auth.signIn('Asha', 'pw');
    await first.auth.signOut();
    await first.auth.flushLogout();
    expect((await readDevice()).pendingLogout).toBe(true);

    const calls: string[] = [];
    const next = setup({
      logout: async () => (calls.push('logout'), failed('unauthenticated')),
      login: async () => (calls.push('login'), ok(RAVI)),
    });
    await next.auth.start();
    await next.auth.signIn('రవి', 'pw');
    expect(calls).toEqual(['logout', 'login']);
    expect((await readDevice()).pendingLogout).toBe(false);
  });

  it('keeps the user signed in when the data cannot be deleted', async () => {
    const { auth, api } = setup({ login: async () => ok(ASHA) });
    await auth.signIn('Asha', 'pw');
    vi.spyOn(userData, 'removeUser').mockRejectedValue(new Error('blocked'));
    vi.spyOn(console, 'warn').mockImplementation(() => undefined);
    expect(await auth.signOut()).toBe(false);
    expect(auth.status).toBe('signedIn');
    expect(api.logout).not.toHaveBeenCalled();
    expect((await getEventLog().appendEvent(started)).userId).toBe(ASHA.user_id);
  });
});
