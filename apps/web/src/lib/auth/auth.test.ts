// The sign-in state with the real device and user databases, and a pretend API.
import 'fake-indexeddb/auto';
import { afterEach, describe, expect, it, vi } from 'vitest';
import type { SessionInfo } from '../api/client';
import { openUserDb, userDbName } from '../events/db';
import { getEventLog, OPEN_TIMEOUT_MS, setEventLogUser } from '../events/log';
import { failed, type AuthApi, type Result } from './api';
import { createAuth, RETRY_MS } from './auth.svelte';
import { readDevice, tooOld, writeDevice } from './device';
import { holdReview } from './review-unsent';
import { userData } from './user-data';

const session = (n: number, more: Partial<SessionInfo> = {}): SessionInfo => ({
  user_id: `00000000-0000-4000-8000-00000000000${n}`,
  username: `user${n}`,
  roles: ['student'],
  recovery_codes_left: 10,
  deletion_notice: false,
  ...more,
});
const ASHA = session(1, { username: 'Asha', deletion_notice: true });
const RAVI = session(2, { username: 'రవి' });

const ok = <T>(value: T): Result<T> => ({ ok: true, value });
const done = ok<true>(true);
const CODES = ['AAAA-BBBB-CCCC-DDDD', 'EEEE-FFFF-GGGG-HHHH'];
const made = ok(CODES);
const started = { type: 'lesson.started', payload: { lessonId: 'l1' } } as const;

/** Offline until a test says what a route answers. */
function setup(routes: Partial<AuthApi> = {}, { reload = () => {} } = {}) {
  const api = {
    session: vi.fn(async (): Promise<Result<SessionInfo>> => failed('network')),
    login: vi.fn(async (): Promise<Result<SessionInfo>> => failed('network')),
    signup: vi.fn(async (): Promise<Result<string[]>> => failed('network')),
    renewCodes: vi.fn(async (): Promise<Result<string[]>> => failed('network')),
    recover: vi.fn(async (): Promise<Result<SessionInfo>> => failed('network')),
    resetRequest: vi.fn(async (): Promise<Result<true>> => failed('network')),
    resetConfirm: vi.fn(async (): Promise<Result<SessionInfo>> => failed('network')),
    logout: vi.fn(async (): Promise<Result<true>> => failed('network')),
    setEmail: vi.fn(async (): Promise<Result<true>> => failed('network')),
    verifyEmail: vi.fn(async (): Promise<Result<true>> => failed('network')),
  };
  Object.assign(api, routes);
  const announce = vi.fn();
  const auth = createAuth({
    api,
    device: { read: readDevice, write: writeDevice },
    users: userData,
    announce,
    reload,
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
  vi.useRealTimers();
  await setEventLogUser(null);
  holdReview(null);
  for (const { name } of await indexedDB.databases()) indexedDB.deleteDatabase(name!);
  vi.restoreAllMocks();
});

describe('the reviewer role', () => {
  const REVIEWER = session(1, { username: 'Asha', roles: ['student', 'reviewer'] });

  it('comes from the session of a sign-in, and goes at sign-out', async () => {
    const { auth } = setup({ login: async () => ok(REVIEWER) });
    await auth.signIn('Asha', 'pw');
    expect(auth.reviewer).toBe(true);
    await auth.signOut();
    expect(auth.reviewer).toBe(false);
  });

  it('is false for a learner', async () => {
    const { auth } = setup({ login: async () => ok(ASHA) });
    await auth.signIn('Asha', 'pw');
    expect(auth.reviewer).toBe(false);
  });

  it('goes when a learner signs in with no sign-out before', async () => {
    const { auth, api } = setup();
    api.login.mockResolvedValue(ok(REVIEWER));
    await auth.signIn('Asha', 'pw');
    expect(auth.reviewer).toBe(true);
    api.login.mockResolvedValue(ok(RAVI));
    await auth.signIn('రవి', 'pw');
    expect(auth.reviewer).toBe(false);
  });

  it('is false at a start with no network, and follows each session answer', async () => {
    await setup({ login: async () => ok(REVIEWER) }).auth.signIn('Asha', 'pw');
    await setEventLogUser(null);

    const { auth, api } = setup();
    await auth.start();
    expect(auth.reviewer).toBe(false);
    api.session.mockResolvedValue(ok(REVIEWER));
    await auth.refresh();
    expect(auth.reviewer).toBe(true);
    // A revoke.
    api.session.mockResolvedValue(ok(ASHA));
    await auth.refresh();
    expect(auth.reviewer).toBe(false);
  });

  it('does not come from the session of another user', async () => {
    await setup({ login: async () => ok(ASHA) }).auth.signIn('Asha', 'pw');
    await setEventLogUser(null);

    const { auth } = setup({ session: async () => ok({ ...RAVI, roles: ['reviewer'] }) });
    await auth.start();
    await auth.refresh();
    expect(auth.reviewer).toBe(false);
  });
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
    expect(await readDevice()).toEqual({
      userId: ASHA.user_id,
      guestId: null,
      pendingLogout: false,
      cleanUps: [],
      waiting: [],
      moves: [],
    });
    expect(auth.deletionNotice).toBe(true);
    auth.dismissNotice();
    expect(auth.deletionNotice).toBe(false);
    expect(announce).toHaveBeenCalledExactlyOnceWith('user');
  });

  // Other tabs load again only when the user of the device changes.
  it('tells the other tabs of a new session when the user is the same', async () => {
    const { auth, announce } = setup({ login: async () => ok(ASHA) });
    await auth.signIn('Asha', 'pw');
    await auth.signIn('Asha', 'pw');
    expect(announce.mock.calls).toEqual([['user'], ['session']]);
  });

  it('stays signed out when the sign-in fails', async () => {
    const { auth } = setup({ login: async () => failed('invalid_credentials') });
    await auth.start();
    expect(await auth.signIn('Asha', 'no')).toEqual(failed('invalid_credentials'));
    expect(auth.status).toBe('signedOut');
  });

  it('signs in after a sign-up only when there is a session', async () => {
    const body = { invite_code: 'x', username: 'Asha', password: 'pw' };
    const without = setup({ signup: async () => made });
    await without.auth.start();
    expect(await without.auth.signUp(body)).toEqual(failed('sign_in_needed'));
    expect(without.auth.status).toBe('signedOut');

    const with_ = setup({ signup: async () => made, session: async () => ok(ASHA) });
    expect(await with_.auth.signUp(body)).toEqual(done);
    expect(with_.auth.user?.username).toBe('Asha');
  });

  it('knows that the account was made on this device, until a sign-in or a sign-out', async () => {
    const body = { invite_code: 'x', username: 'Asha', password: 'pw' };
    const { auth } = setup({
      signup: async () => made,
      session: async () => ok(ASHA),
      login: async () => ok(ASHA),
    });
    await auth.start();
    expect(auth.signedUpHere).toBe(false);
    await auth.signUp(body);
    expect(auth.signedUpHere).toBe(true);
    await auth.signIn('Asha', 'pw');
    expect(auth.signedUpHere).toBe(false);
    await auth.signUp(body);
    expect(auth.signedUpHere).toBe(true);
    await auth.signOut();
    expect(auth.signedUpHere).toBe(false);
  });

  it('does not say that the account is new after a sign-up that failed', async () => {
    const { auth } = setup({ signup: async () => made });
    await auth.signUp({ invite_code: 'x', username: 'Asha', password: 'pw' });
    expect(auth.signedUpHere).toBe(false);
  });

  it('drops an earlier sign-out after a sign-up with no session', async () => {
    await writeDevice({ pendingLogout: true });
    const { auth, api } = setup({ signup: async () => made });
    await auth.signUp({ invite_code: 'x', username: 'Asha', password: 'pw' });
    // The server answered the sign-up with a new session cookie. A late sign-out would end it.
    expect((await readDevice()).pendingLogout).toBe(false);
    expect(api.logout).toHaveBeenCalledOnce();
  });

  it('sends no sign-out while a sign-in runs', async () => {
    let answer: (result: Result<SessionInfo>) => void = () => {};
    const login = vi.fn(() => new Promise<Result<SessionInfo>>((resolve) => (answer = resolve)));
    const { auth, api } = setup({ login });
    const signingIn = auth.signIn('Asha', 'pw');
    await vi.waitFor(() => expect(login).toHaveBeenCalled());
    await writeDevice({ pendingLogout: true });
    await auth.flushLogout();
    expect(api.logout).not.toHaveBeenCalled();
    answer(ok(ASHA));
    await signingIn;
    expect((await readDevice()).pendingLogout).toBe(false);
  });

  it('tries to clear the earlier user again at the next start', async () => {
    const login = vi.fn().mockResolvedValueOnce(ok(ASHA)).mockResolvedValue(ok(RAVI));
    const { auth } = setup({ login });
    await auth.signIn('Asha', 'pw');
    const fail = vi.spyOn(userData, 'keepOnlyUnsent').mockRejectedValue(new Error('blocked'));
    vi.spyOn(console, 'warn').mockImplementation(() => undefined);
    expect(await auth.signIn('రవి', 'pw')).toEqual(done);
    expect((await readDevice()).cleanUps).toEqual([{ userId: ASHA.user_id, keepUnsent: true }]);

    fail.mockRestore();
    await setEventLogUser(null);
    await setup().auth.start();
    await vi.waitFor(async () => expect((await readDevice()).cleanUps).toEqual([]));
    expect(await userDbs()).toEqual([userDbName(RAVI.user_id)]);
  });

  it('does not clear a user who signed in again', async () => {
    const login = vi.fn().mockResolvedValueOnce(ok(ASHA)).mockResolvedValue(ok(ASHA));
    const { auth } = setup({ login });
    await writeDevice({ cleanUp: [{ userId: ASHA.user_id, keepUnsent: false }] });
    await auth.signIn('Asha', 'pw');
    expect((await readDevice()).cleanUps).toEqual([]);
    expect(await userDbs()).toEqual([userDbName(ASHA.user_id)]);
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

describe('a new set of recovery codes', () => {
  /** Signed in as Asha, with a request for new codes that waits for `finish`. */
  async function waiting(options: { reload?: () => void } = {}) {
    let finish!: (result: Result<string[]>) => void;
    const answer = new Promise<Result<string[]>>((resolve) => (finish = resolve));
    const app = setup({ renewCodes: vi.fn(() => answer), login: async () => ok(ASHA) }, options);
    await app.auth.signIn('Asha', 'pw');
    return { ...app, finish };
  }

  it('keeps the new codes until the learner leaves them', async () => {
    const { auth, api } = setup({ login: async () => ok(ASHA), renewCodes: async () => made });
    await auth.signIn('Asha', 'pw');
    expect(await auth.renewCodes('pw')).toEqual(done);
    expect(auth.newAccount).toEqual({ username: 'Asha', codes: CODES, renewed: true });
    auth.dismissCodes();
    expect(auth.newAccount).toBeNull();
    expect(api.logout).not.toHaveBeenCalled();
  });

  it('gives the failure and has no codes screen', async () => {
    const { auth } = setup({
      login: async () => ok(ASHA),
      renewCodes: async () => failed('step_up_failed'),
    });
    await auth.signIn('Asha', 'pw');
    expect(await auth.renewCodes('pw')).toEqual(failed('step_up_failed'));
    expect(auth.newAccount).toBeNull();
  });

  // With two requests, the answer that arrives last can hold the set that the server replaced.
  it('sends one request at a time', async () => {
    const { auth, api, finish } = await waiting();
    const first = auth.renewCodes('pw');
    const second = auth.renewCodes('pw');
    finish(made);
    expect(await first).toEqual(done);
    expect(await second).toEqual(done);
    expect(api.renewCodes).toHaveBeenCalledExactlyOnceWith('pw');
  });

  it('sends a new request after the one before ended', async () => {
    const { auth, api } = setup({ login: async () => ok(ASHA) });
    await auth.signIn('Asha', 'pw');
    await auth.renewCodes('pw');
    await auth.renewCodes('pw');
    expect(api.renewCodes).toHaveBeenCalledTimes(2);
  });

  it('drops codes that arrive after a sign-out', async () => {
    const { auth, finish } = await waiting();
    const result = auth.renewCodes('pw');
    await auth.signOut();
    finish(made);
    expect(await result).toEqual(failed('unknown'));
    expect(auth.newAccount).toBeNull();
  });

  it('drops codes that arrive after a user change in another tab', async () => {
    const reload = vi.fn();
    const { auth, finish } = await waiting({ reload });
    const result = auth.renewCodes('pw');
    auth.hear('user');
    expect(reload).toHaveBeenCalledOnce();
    finish(made);
    expect(await result).toEqual(failed('unknown'));
    expect(auth.newAccount).toBeNull();
  });

  // The codes of that request could not show, and the old set would be gone.
  it('sends nothing after a user change in another tab, and loads again', async () => {
    const reload = vi.fn();
    const { auth, api } = await waiting({ reload });
    auth.hear('user');
    expect(await auth.renewCodes('pw')).toEqual(failed('stale'));
    expect(api.renewCodes).not.toHaveBeenCalled();
    expect(reload).toHaveBeenCalledTimes(2);
  });

  it('says that a request runs until it ends', async () => {
    const { auth, finish } = await waiting();
    expect(auth.renewingCodes).toBe(false);
    expect(auth.unseenRenewal).toBeUndefined();
    const result = auth.renewCodes('pw');
    expect(auth.renewingCodes).toBe(true);
    expect(auth.unseenRenewal).toBe(result);
    finish(made);
    await result;
    expect(auth.renewingCodes).toBe(false);
    expect(auth.unseenRenewal).toBeUndefined();
  });

  it('keeps a failure until a form shows it, a new request or a sign-out', async () => {
    const renewCodes = async () => failed('internal');
    const { auth } = setup({ login: async () => ok(ASHA), renewCodes });
    await auth.signIn('Asha', 'pw');
    await auth.renewCodes('pw');
    expect(await auth.unseenRenewal).toEqual(failed('internal'));
    auth.renewalShown();
    expect(auth.unseenRenewal).toBeUndefined();

    await auth.renewCodes('pw');
    await auth.signIn('Asha', 'pw');
    expect(await auth.unseenRenewal).toEqual(failed('internal'));
    await auth.signOut();
    expect(auth.unseenRenewal).toBeUndefined();
  });

  it('does not keep the failure of an ended session', async () => {
    const renewCodes = async () => failed('unauthenticated');
    const { auth } = setup({ login: async () => ok(ASHA), renewCodes });
    await auth.signIn('Asha', 'pw');
    await auth.renewCodes('pw');
    expect(auth.unseenRenewal).toBeUndefined();
  });

  it('does not keep a failure for the user who signed in after', async () => {
    let user = ASHA;
    const renewCodes = async () => failed('internal');
    const { auth } = setup({ login: async () => ok(user), renewCodes });
    await auth.signIn('Asha', 'pw');
    await auth.renewCodes('pw');
    user = RAVI;
    await auth.signIn('రవి', 'pw');
    expect(auth.unseenRenewal).toBeUndefined();
  });

  it('asks for no codes with no user', async () => {
    const { auth, api } = setup();
    await auth.start();
    expect(await auth.renewCodes('pw')).toEqual(failed('unauthenticated'));
    expect(api.renewCodes).not.toHaveBeenCalled();
  });
});

describe('recovery codes and password reset', () => {
  const body = { invite_code: 'x', username: ' Asha ', password: 'pw' };
  const account = { username: 'Asha', codes: CODES };

  it('keeps the codes of a new account until the learner leaves them', async () => {
    const { auth } = setup({ signup: async () => made, session: async () => ok(ASHA) });
    await auth.start();
    expect(await auth.signUp(body)).toEqual(done);
    expect(auth.status).toBe('signedIn');
    expect(auth.newAccount).toEqual(account);
    auth.dismissCodes();
    expect(auth.newAccount).toBeNull();
  });

  // The account exists, and no later response shows its codes.
  it('keeps the codes and the reason when the new account got no session', async () => {
    const { auth } = setup({ signup: async () => made });
    await auth.start();
    await auth.signUp(body);
    expect(auth.status).toBe('signedOut');
    expect(auth.newAccount).toEqual({ ...account, problem: { code: 'sign_in_needed' } });
  });

  it('loads the page for a user change in another tab only after the codes', async () => {
    const reload = vi.fn();
    const { auth } = setup({ signup: async () => made, session: async () => ok(ASHA) }, { reload });
    await auth.start();
    await auth.signUp(body);
    auth.hear('user');
    expect(reload).not.toHaveBeenCalled();
    expect(auth.newAccount).toEqual(account);
    auth.dismissCodes();
    expect(reload).toHaveBeenCalledOnce();
  });

  it('loads the page at once for a user change with no codes, not for a session', async () => {
    const reload = vi.fn();
    const { auth } = setup({}, { reload });
    await auth.start();
    auth.hear('session');
    expect(reload).not.toHaveBeenCalled();
    auth.hear('user');
    expect(reload).toHaveBeenCalledOnce();
    auth.dismissCodes();
    expect(reload).toHaveBeenCalledOnce();
  });

  it('has no codes screen after a failed sign-up, a sign-in or a sign-out', async () => {
    const failing = setup({ signup: async () => failed('username_taken') });
    await failing.auth.signUp(body);
    expect(failing.auth.newAccount).toBeNull();

    const { auth } = setup({
      signup: async () => made,
      session: async () => ok(ASHA),
      login: async () => ok(ASHA),
    });
    await auth.signUp(body);
    await auth.signIn('Asha', 'pw');
    expect(auth.newAccount).toBeNull();
    await auth.signUp(body);
    await auth.signOut();
    expect(auth.newAccount).toBeNull();
  });

  it.each([
    ['a recovery code', 'recover'],
    ['a mailed link', 'resetPassword'],
  ] as const)('signs in with a new password from %s', async (_name, method) => {
    const { auth } = setup({
      recover: async () => ok(ASHA),
      resetConfirm: async () => ok(ASHA),
    });
    await auth.start();
    const reset = { username: 'Asha', code: 'c', token: 't', new_password: 'pw' };
    expect(await auth[method](reset)).toEqual(done);
    expect(auth.user?.userId).toBe(ASHA.user_id);
    expect((await readDevice()).userId).toBe(ASHA.user_id);
  });

  it('stays signed out when the code is wrong', async () => {
    const { auth } = setup({ recover: async () => failed('invalid_recovery') });
    await auth.start();
    expect(await auth.recover({ username: 'Asha', code: 'c', new_password: 'pw' })).toEqual(
      failed('invalid_recovery'),
    );
    expect(auth.status).toBe('signedOut');
  });
});

/** Databases of this device, by name. */
const databases = async () => (await indexedDB.databases()).map((db) => db.name);

/** The progress of Alpha 0: one event of `local` (docs/specs/progress.md section 10). */
async function addAlpha0() {
  const db = await openUserDb('local');
  await db.events.add({
    id: '01890a5d-ac96-774b-bcce-b302099a8057',
    userId: 'local',
    deviceId: 'd',
    type: 'lesson.completed',
    v: 1,
    occurredAt: '2026-12-01T00:00:00.000Z',
    payload: { lessonId: 'l1' },
  });
  db.close();
}

// The 6 cases of the table in docs/specs/progress.md section 10.
describe('Alpha 0 progress', () => {
  const login = async () => ok(ASHA);

  it('goes away at a sign-in, and the account gets none of it', async () => {
    await addAlpha0();
    const { auth } = setup({ login });
    await auth.start();
    await auth.signIn('Asha', 'pw');
    await vi.waitFor(async () => expect(await databases()).not.toContain('ot-user-local'));
    expect(await stored(ASHA.user_id)).toEqual({ events: [], outbox: [] });
  });

  it('stays while no user has signed in', async () => {
    await addAlpha0();
    const { auth } = setup();
    await auth.start();
    expect(await databases()).toContain('ot-user-local');
    // Nor can the app write a learner event with no current user.
    expect(() => getEventLog()).toThrow();
  });

  it('does not stop a sign-in when the delete fails, and the next start tries again', async () => {
    await addAlpha0();
    const fail = vi.spyOn(userData, 'removeAlpha0').mockRejectedValue(new Error('blocked'));
    vi.spyOn(console, 'warn').mockImplementation(() => {});
    const { auth } = setup({ login });
    expect(await auth.signIn('Asha', 'pw')).toEqual(done);
    expect(await getEventLog().events()).toEqual([]);
    expect(await databases()).toContain('ot-user-local');

    fail.mockRestore();
    await setEventLogUser(null);
    await setup().auth.start();
    await vi.waitFor(async () => expect(await databases()).not.toContain('ot-user-local'));
  });

  it('makes no database for the delete', async () => {
    const { auth } = setup({ login });
    await auth.signIn('Asha', 'pw');
    await userData.removeAlpha0();
    expect(await databases()).not.toContain('ot-user-local');
  });

  it('does not make the app start wait for the delete', async () => {
    await setup({ login }).auth.signIn('Asha', 'pw');
    await setEventLogUser(null);
    await addAlpha0();
    const hang = vi.spyOn(userData, 'removeAlpha0').mockReturnValue(new Promise(() => undefined));
    const { auth } = setup();
    await auth.start();
    expect(auth.status).toBe('signedIn');
    expect(hang).toHaveBeenCalledOnce();
  });
});

describe('waiting databases', () => {
  async function leaveUnsent() {
    const first = setup({ login: async () => ok(ASHA) });
    await first.auth.signIn('Asha', 'pw');
    await getEventLog().appendEvent(started);
    const second = setup({ login: async () => ok(RAVI) });
    await second.auth.start();
    await second.auth.signIn('Ravi', 'pw');
    await setEventLogUser(null);
  }

  const since = async () => (await readDevice()).waiting;

  it('records when a database starts to wait, and ends the wait at the next sign-in', async () => {
    await leaveUnsent();
    expect(await since()).toEqual([{ userId: ASHA.user_id, since: expect.any(String) }]);

    const again = setup({ login: async () => ok(ASHA) });
    await again.auth.start();
    await again.auth.signIn('Asha', 'pw');
    expect(await since()).toEqual([]);
  });

  it.each([
    ['2028-06-12T23:59:59.999Z', false],
    ['2028-06-13T00:00:00.000Z', true],
  ])('is too old at %s: %s, 18 months after it started to wait', (now, old) => {
    expect(tooOld('2026-12-13T00:00:00.000Z', new Date(now))).toBe(old);
  });

  it.each([
    [17, true],
    [19, false],
  ])('after %i months, the database is still there: %s', async (months, kept) => {
    await leaveUnsent();
    const ago = (n: number) => {
      const then = new Date();
      then.setUTCMonth(then.getUTCMonth() - n);
      return then.toISOString();
    };
    // The clean-up takes the waiting databases in the order of their user IDs. So when this
    // later one is gone, the clean-up is done with Asha's.
    const last = session(9).user_id;
    (await openUserDb(last)).close();
    await writeDevice({ waiting: { userId: ASHA.user_id, since: ago(months) } });
    await writeDevice({ waiting: { userId: last, since: ago(40) } });

    await setup().auth.start();
    await setEventLogUser(null);
    await vi.waitFor(async () => expect(await userDbs()).not.toContain(userDbName(last)));
    expect((await userDbs()).includes(userDbName(ASHA.user_id))).toBe(kept);
  });
});

describe('a deleted account', () => {
  it('deletes the database, with its outbox, and signs out', async () => {
    const { auth } = setup({ login: async () => ok(ASHA), logout: async () => done });
    await auth.signIn('Asha', 'pw');
    await getEventLog().appendEvent(started);

    await auth.accountDeleted(RAVI.user_id);
    expect(auth.status).toBe('signedIn');

    await auth.accountDeleted(ASHA.user_id);
    expect(auth.status).toBe('signedOut');
    expect(await userDbs()).not.toContain(userDbName(ASHA.user_id));
  });
});

describe('the unsent review answers', () => {
  function review() {
    const held = {
      unsent: { answers: 0, comments: 0 },
      resume: vi.fn(),
      sendAll: vi.fn(async () => ({ answers: 0, comments: 0 })),
      seeUser: vi.fn(),
      clear: vi.fn(),
    };
    holdReview(held);
    return held;
  }

  it('learn the user of each session', async () => {
    const held = review();
    const { auth, api } = setup({ login: async () => ok(ASHA) });
    await auth.signIn('Asha', 'pw');
    expect(held.seeUser).toHaveBeenLastCalledWith(ASHA.user_id);
    // Another tab signed in as another user.
    api.session.mockResolvedValue(ok(RAVI));
    await auth.refresh();
    expect(held.seeUser).toHaveBeenLastCalledWith(RAVI.user_id);
    expect(held.clear).not.toHaveBeenCalled();
  });

  it('go again when the ended session of the same user is back', async () => {
    const held = review();
    const { auth, api } = setup({ login: async () => ok(ASHA) });
    await auth.signIn('Asha', 'pw');
    held.resume.mockClear();
    api.session.mockResolvedValue(ok(ASHA));
    await auth.refresh();
    expect(held.resume).not.toHaveBeenCalled();
    api.session.mockResolvedValue(failed('unauthenticated'));
    await auth.refresh();
    api.session.mockResolvedValue(ok(RAVI));
    await auth.refresh();
    expect(held.resume).not.toHaveBeenCalled();
    api.session.mockResolvedValue(ok(ASHA));
    await auth.refresh();
    expect(held.resume).toHaveBeenCalledOnce();
    await auth.signIn('Asha', 'pw');
    expect(held.resume).toHaveBeenCalledTimes(2);
  });

  // The browser asks before a close while there are entries, and that stops the load.
  it('go before the page loads for a user change in another tab', async () => {
    const held = review();
    const reload = vi.fn();
    const { auth } = setup({}, { reload });
    await auth.start();
    auth.hear('session');
    expect(held.clear).not.toHaveBeenCalled();
    auth.hear('user');
    expect(held.clear).toHaveBeenCalledBefore(reload);
    expect(reload).toHaveBeenCalledOnce();
  });

  it('go before the load that waited for the recovery codes', async () => {
    const held = review();
    const reload = vi.fn();
    const { auth } = setup({ signup: async () => made, session: async () => ok(ASHA) }, { reload });
    await auth.start();
    await auth.signUp({ invite_code: 'x', username: 'Asha', password: 'pw' });
    auth.hear('user');
    expect(held.clear).not.toHaveBeenCalled();
    auth.dismissCodes();
    expect(held.clear).toHaveBeenCalledBefore(reload);
  });

  it('go at a sign-out', async () => {
    const held = review();
    const { auth } = setup({ login: async () => ok(ASHA) });
    await auth.signIn('Asha', 'pw');
    await auth.signOut();
    expect(held.clear).toHaveBeenCalledOnce();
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
      expect(await readDevice()).toEqual({
        userId: null,
        guestId: null,
        pendingLogout: false,
        cleanUps: [],
        waiting: [],
        moves: [],
      }),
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

  it('signs out when the data cannot be deleted, and deletes it at the next start', async () => {
    const { auth } = setup({ login: async () => ok(ASHA) });
    await auth.signIn('Asha', 'pw');
    const fail = vi.spyOn(userData, 'removeUser').mockRejectedValue(new Error('blocked'));
    vi.spyOn(console, 'warn').mockImplementation(() => undefined);
    expect(await auth.signOut()).toBe(true);
    // Never a signed-in state with no data.
    expect(auth.status).toBe('signedOut');
    expect((await readDevice()).userId).toBeNull();

    fail.mockRestore();
    await setup().auth.start();
    await vi.waitFor(async () => expect(await userDbs()).toEqual([]));
  });

  it('does not wait for ever for the delete', async () => {
    const { auth } = setup({ login: async () => ok(ASHA) });
    await auth.signIn('Asha', 'pw');
    const hang = vi.spyOn(userData, 'removeUser').mockReturnValue(new Promise(() => undefined));
    vi.spyOn(console, 'warn').mockImplementation(() => undefined);
    vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] });
    const signingOut = auth.signOut();
    await vi.waitFor(() => expect(hang).toHaveBeenCalled());
    await vi.advanceTimersByTimeAsync(OPEN_TIMEOUT_MS);
    expect(await signingOut).toBe(true);
    expect(auth.status).toBe('signedOut');
  });

  it('keeps the user signed in when the sign-out cannot be saved', async () => {
    const write = vi.fn(writeDevice);
    const auth = createAuth({
      api: { ...setup().api, login: async () => ok(ASHA) },
      device: { read: readDevice, write },
      users: userData,
      announce: () => undefined,
      reload: () => undefined,
    });
    await auth.signIn('Asha', 'pw');
    await getEventLog().appendEvent(started);
    write.mockRejectedValue(new Error('full'));
    vi.spyOn(console, 'warn').mockImplementation(() => undefined);
    expect(await auth.signOut()).toBe(false);
    expect(auth.status).toBe('signedIn');
    expect((await stored(ASHA.user_id)).events).toHaveLength(1);
    expect((await getEventLog().appendEvent(started)).userId).toBe(ASHA.user_id);
  });

  it('tries the sign-out again while the app is open', async () => {
    const logout = vi.fn(async (): Promise<Result<true>> => failed('network'));
    const { auth } = setup({ login: async () => ok(ASHA), logout });
    await auth.signIn('Asha', 'pw');
    vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] });
    await auth.signOut();
    await auth.flushLogout();
    const tries = logout.mock.calls.length;

    logout.mockResolvedValue(done);
    // The wait doubles after each failure.
    await vi.advanceTimersByTimeAsync(RETRY_MS * 2 ** tries);
    await vi.waitFor(async () => expect((await readDevice()).pendingLogout).toBe(false));
    expect(logout).toHaveBeenCalledTimes(tries + 1);
  });
});

describe('a verified email address', () => {
  it('ends the deletion notice and tells the other tabs', async () => {
    const { auth, api, announce } = setup({ login: async () => ok(ASHA) });
    await auth.signIn('Asha', 'pw');
    expect(auth.deletionNotice).toBe(true);

    api.session.mockResolvedValue(ok({ ...ASHA, deletion_notice: false }));
    await auth.emailVerified();
    expect(auth.deletionNotice).toBe(false);
    expect(announce).toHaveBeenLastCalledWith('session');
  });

  it('keeps the notice while the session says so, or with no answer', async () => {
    const { auth, api } = setup({ login: async () => ok(ASHA) });
    await auth.signIn('Asha', 'pw');
    await auth.emailVerified();
    api.session.mockResolvedValue(ok(ASHA));
    await auth.emailVerified();
    expect(auth.deletionNotice).toBe(true);
  });

  it('asks the server nothing with nobody signed in', async () => {
    const { auth, api } = setup();
    await auth.start();
    await auth.emailVerified();
    expect(api.session).not.toHaveBeenCalled();
  });
});
