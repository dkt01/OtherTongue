/**
 * Who is signed in on this device (ADR-0002 "Local databases" and "Shared devices and
 * sign-out"; docs/specs/auth.md section 5).
 *
 * The device keeps the current user, so a start with no network keeps that user. The server
 * then confirms the session when it can. A `401` does not sign the user out: it sets `expired`,
 * and the app asks for a new sign-in. The local data stays.
 */
import { setEventLogUser, withTimeout } from '../events/log';
import type { SessionInfo, SignupRequest } from '../api/client';
import { authApi, failed, type AuthApi, type Result } from './api';
import { readDevice, writeDevice, type DeviceStore } from './device';
import { userData, type UserData } from './user-data';

export interface CurrentUser {
  userId: string;
  username: string;
}

export type Status = 'loading' | 'error' | 'signedOut' | 'signedIn';

export interface AuthDeps {
  api: AuthApi;
  device: DeviceStore;
  users: UserData;
  /** Tells the other tabs that the user of the device changed. */
  announce: () => void;
}

export function createAuth({ api, device, users, announce }: AuthDeps) {
  let status = $state<Status>('loading');
  let user = $state.raw<CurrentUser | null>(null);
  let expired = $state(false);
  let deletionNotice = $state(false);
  let settle = () => {};
  /** Ends when the first `start` knows the status. */
  const ready = new Promise<void>((resolve) => (settle = resolve));
  /** One sign-out request at a time, and a sign-in waits for it. */
  let flushing = Promise.resolve();

  /** Sends a sign-out that the server did not get, for example after a sign-out offline. */
  function flushLogout(): Promise<void> {
    flushing = flushing.then(async () => {
      try {
        if (!(await device.read()).pendingLogout) return;
        const result = await api.logout();
        // `401`: the server has no such session any more.
        if (result.ok || result.failure.code === 'unauthenticated') {
          await device.write({ pendingLogout: false });
        }
      } catch (error) {
        console.warn('auth: cannot send the sign-out', error);
      }
    });
    return flushing;
  }

  /** Asks the server about the session of the current user. With no answer, nothing changes. */
  async function refresh(): Promise<void> {
    const asked = user;
    if (!asked) return;
    const result = await api.session();
    if (user !== asked) return;
    if (!result.ok) {
      if (result.failure.code === 'unauthenticated') expired = true;
      return;
    }
    // A session of another user is not a session of this one (ADR-0002, rule 3).
    expired = result.value.user_id !== asked.userId;
    if (expired || result.value.username === asked.username) return;
    user = { userId: asked.userId, username: result.value.username };
    await users.saveUsername(asked.userId, result.value.username).catch(() => undefined);
  }

  /** `prepare` runs first. Only the end-to-end build uses it. */
  async function start(prepare?: () => Promise<void>): Promise<void> {
    status = 'loading';
    try {
      await prepare?.();
      const { userId } = await withTimeout(device.read());
      if (userId === null) {
        status = 'signedOut';
        void flushLogout();
      } else {
        const username = await withTimeout(users.readUsername(userId)).catch(() => '');
        await setEventLogUser(userId);
        user = { userId, username };
        status = 'signedIn';
        void refresh();
      }
    } catch (error) {
      console.warn('auth: cannot read the current user', error);
      status = 'error';
    }
    settle();
  }

  /** Makes the user of a session the current user of the device. */
  async function adopt(session: SessionInfo): Promise<Result<true>> {
    const userId = session.user_id;
    try {
      const previous = (await device.read()).userId;
      if (previous !== null && previous !== userId) {
        await setEventLogUser(null);
        await users
          .keepOnlyUnsent(previous)
          .catch((error: unknown) => console.warn('auth: cannot clear the earlier user', error));
      }
      await users.saveUsername(userId, session.username);
      await device.write({ userId, pendingLogout: false });
    } catch (error) {
      console.warn('auth: cannot save the current user', error);
      if (user) await setEventLogUser(user.userId);
      return failed('storage');
    }
    await setEventLogUser(userId);
    user = { userId, username: session.username };
    expired = false;
    deletionNotice = session.deletion_notice === true;
    status = 'signedIn';
    announce();
    return { ok: true, value: true };
  }

  async function signIn(username: string, password: string): Promise<Result<true>> {
    await flushLogout();
    const result = await api.login(username, password);
    return result.ok ? adopt(result.value) : result;
  }

  /** The app is signed in only when the server says that there is a session. */
  async function signUp(body: SignupRequest): Promise<Result<true>> {
    await flushLogout();
    const result = await api.signup(body);
    if (!result.ok) return result;
    const session = await api.session();
    return session.ok ? adopt(session.value) : failed('sign_in_needed');
  }

  /** The number of unsynced changes, or `null` if the app cannot read it. */
  async function unsynced(): Promise<number | null> {
    if (!user) return 0;
    return withTimeout(users.unsentCount(user.userId)).catch((error: unknown) => {
      console.warn('auth: cannot count the unsynced changes', error);
      return null;
    });
  }

  /**
   * Deletes the data of the user on this device, then signs out. The caller asks first if the
   * outbox is not empty. False if the data is still there: the user stays signed in.
   */
  async function signOut(): Promise<boolean> {
    const current = user;
    if (!current) return true;
    try {
      await setEventLogUser(null);
      await users.removeUser(current.userId);
      await device.write({ userId: null, pendingLogout: true });
    } catch (error) {
      console.warn('auth: cannot sign out', error);
      await setEventLogUser(current.userId);
      return false;
    }
    user = null;
    expired = false;
    deletionNotice = false;
    status = 'signedOut';
    announce();
    void flushLogout();
    return true;
  }

  return {
    ready,
    start,
    refresh,
    flushLogout,
    signIn,
    signUp,
    unsynced,
    signOut,
    dismissNotice: () => (deletionNotice = false),
    get status() {
      return status;
    },
    get user() {
      return user;
    },
    /** The server has no session for the current user. */
    get expired() {
      return expired;
    },
    /** True after a sign-in of an account with no verified email address (ADR-0004 section 9). */
    get deletionNotice() {
      return deletionNotice;
    },
  };
}

export type Auth = ReturnType<typeof createAuth>;

let shared: Auth | undefined;

/** The app-wide state. A change in another tab loads this one again. */
export function getAuth(): Auth {
  if (shared) return shared;
  const channel = 'BroadcastChannel' in globalThis ? new BroadcastChannel('ot-auth') : undefined;
  if (channel) channel.onmessage = () => location.reload();
  shared = createAuth({
    api: authApi,
    device: { read: readDevice, write: writeDevice },
    users: userData,
    announce: () => channel?.postMessage('changed'),
  });
  return shared;
}
