/**
 * Who is signed in on this device (ADR-0002 "Local databases" and "Shared devices and
 * sign-out"; docs/specs/auth.md section 5).
 *
 * The device keeps the current user, so a start with no network keeps that user. The server
 * then confirms the session when it can. A `401` does not sign the user out: it sets `expired`,
 * and the app asks for a new sign-in. The local data stays.
 *
 * With no user, the device can have a guest (docs/specs/guest-mode.md). A guest has no session.
 */
import { setEventLogUser, withTimeout } from '../events/log';
import { uuidv4 } from '../events/uuid';
import type {
  RecoverRequest,
  ResetConfirmRequest,
  SessionInfo,
  SignupRequest,
} from '../api/client';
import { authApi, failed, type AuthApi, type Failure, type Result } from './api';
import { readDevice, tooOld, utcNow, writeDevice, type DeviceStore } from './device';
import { withGuestLock } from './guest-lock';
import { heldReview } from './review-unsent';
import { userData, type UserData } from './user-data';

export interface CurrentUser {
  userId: string;
  username: string;
}

/** Recovery codes that the learner did not leave yet: of a sign-up, or a new set. */
export interface NewAccount {
  username: string;
  /** The recovery codes. No later response shows them again. */
  codes: readonly string[];
  /** Why the new account got no session. The sign-in page says it after the codes. */
  problem?: Failure;
  /** A new set for an account that had codes: the old ones do not work any more. */
  renewed?: boolean;
}

export type Status = 'loading' | 'error' | 'signedOut' | 'guest' | 'signedIn';

/** What another tab must learn: the user of the device changed, or only the session. */
export type Change = 'user' | 'session';

export interface AuthDeps {
  api: AuthApi;
  device: DeviceStore;
  users: UserData;
  /** Tells the other tabs. */
  announce: (change: Change) => void;
  /** Loads the page again, after another tab changed the user. */
  reload: () => void;
}

/** Wait before the next try of a sign-out that the server did not get. It doubles each time. */
export const RETRY_MS = 30_000;
const RETRY_MAX_MS = 10 * 60_000;

export function createAuth({ api, device, users, announce, reload }: AuthDeps) {
  let status = $state<Status>('loading');
  let user = $state.raw<CurrentUser | null>(null);
  /** `currentGuestId` of the device. With a user, this guest waits for an answer. */
  let guestId = $state<string | null>(null);
  let expired = $state(false);
  let deletionNotice = $state(false);
  /** In memory only: from the last session answer of the user. With no answer, it is false. */
  let reviewer = $state(false);
  /** In memory only, until the learner leaves the screen of the recovery codes. */
  let newAccount = $state.raw<NewAccount | null>(null);
  /** The account was made on this device in this page load, so it has nothing to pull. */
  let signedUpHere = $state(false);
  /** Another tab changed the user: this page must load again, after any codes that show. */
  let stale = false;
  /** The request for a new set of codes that runs now. It goes on after the learner leaves. */
  let renewing = $state.raw<Promise<Result<true>> | undefined>(undefined);
  /** A failure of that request that no form showed yet. */
  let renewFailure = $state.raw<Failure | undefined>(undefined);
  /** One sign-out request at a time, and a sign-in waits for it. */
  let flushing = Promise.resolve();
  /** True during a sign-in or a sign-up. Then no sign-out goes to the server. */
  let entering = false;
  let retry: ReturnType<typeof setTimeout> | undefined;
  let wait = RETRY_MS;
  /** One clean-up of earlier users at a time. */
  let cleaning = Promise.resolve();
  /** The start and the discard of a guest that run now. A second press gets the same answer. */
  let starting: Promise<boolean> | undefined;
  let discarding: Promise<boolean> | undefined;

  /** The user and the guest that this tab knows. */
  const known = () => ({ userId: user?.userId ?? null, guestId });
  const useGuestLog = (id: string) => setEventLogUser(id, { guest: true });

  const isReviewer = (session: SessionInfo) => session.roles?.includes('reviewer') === true;

  function retryLater() {
    clearTimeout(retry);
    retry = setTimeout(() => void flushLogout(), wait);
    wait = Math.min(wait * 2, RETRY_MAX_MS);
  }

  async function sendLogout(): Promise<void> {
    try {
      const { userId, guestId: deviceGuestId, pendingLogout } = await device.read();
      if (pendingLogout) {
        const result = await api.logout();
        // `401`: the server has no such session any more.
        if (!result.ok && result.failure.code !== 'unauthenticated') return retryLater();
        const expect = { userId, guestId: deviceGuestId };
        if (!(await device.write({ pendingLogout: false, expect }))) return retryLater();
      }
      wait = RETRY_MS;
    } catch (error) {
      console.warn('auth: cannot send the sign-out', error);
      retryLater();
    }
  }

  /** Sends a sign-out that the server did not get, for example after a sign-out offline. */
  function flushLogout(): Promise<void> {
    if (!entering) {
      clearTimeout(retry);
      flushing = flushing.then(sendLogout);
    }
    return flushing;
  }

  /**
   * Runs a sign-in or a sign-up. A sign-out that waits goes first. None goes during the request:
   * its answer would remove the cookie of the new session.
   */
  async function enter(work: () => Promise<Result<true>>): Promise<Result<true>> {
    void flushLogout();
    entering = true;
    try {
      await flushing;
      // A failed send just set a timer.
      clearTimeout(retry);
      const result = await work();
      if (!result.ok) retryLater();
      return result;
    } finally {
      entering = false;
      // Another tab changed the user or the guest during the request. With codes,
      // `dismissCodes` loads the page.
      if (stale && !newAccount) loadAgain();
    }
  }

  /**
   * Deletes what earlier users and guests left on the device (ADR-0002, "Shared devices and
   * sign-out"). A failure stays on the list, for the next start, sign-in or sign-out. It runs in
   * the lock of the guest, so it never deletes the database of a start that runs now.
   */
  function cleanUp(): Promise<void> {
    const warn = (error: unknown) => console.warn('auth: cannot clear an earlier user', error);
    cleaning = cleaning.then(() => withGuestLock(() => cleanNow(warn))).catch(warn);
    return cleaning;
  }

  /** One pass of `cleanUp`, for a caller that holds `withGuestLock`. */
  async function cleanNow(warn: (error: unknown) => void) {
    const { userId, guestId: deviceGuestId, cleanUps, waiting } = await device.read();
    // A write that does not match leaves its row for the next pass: the tab that changed the user
    // or the guest tells this one to load again.
    const expect = { userId, guestId: deviceGuestId };
    for (const due of cleanUps) {
      try {
        let left = 0;
        // The data of the current user and guest stays: the user signed in again.
        if (due.userId !== userId && due.userId !== deviceGuestId) {
          if (due.keepUnsent) left = await withTimeout(users.keepOnlyUnsent(due.userId));
          else await withTimeout(users.removeUser(due.userId));
        }
        await device.write({
          expect,
          cleaned: due.userId,
          waiting: { userId: due.userId, since: left ? utcNow() : null },
        });
      } catch (error) {
        warn(error);
      }
    }
    for (const old of waiting) {
      if (old.userId === userId || !tooOld(old.since)) continue;
      try {
        await withTimeout(users.removeUser(old.userId));
        await device.write({ expect, waiting: { userId: old.userId, since: null } });
      } catch (error) {
        warn(error);
      }
    }
  }

  /**
   * Alpha 0 progress goes away when the device has a current user (docs/specs/progress.md
   * section 10). Nothing waits for it. A failed delete is tried again at the next start.
   */
  function dropAlpha0() {
    void users
      .removeAlpha0()
      .catch((error: unknown) => console.warn('auth: cannot delete the Alpha 0 progress', error));
  }

  /** Asks the server about the session of the current user. With no answer, nothing changes. */
  async function refresh(): Promise<boolean> {
    const asked = user;
    if (!asked) return false;
    const result = await api.session();
    if (user !== asked) return false;
    if (!result.ok) {
      if (result.failure.code === 'unauthenticated') expired = true;
      return false;
    }
    // Unsent review answers never go out with the session of another user.
    heldReview()?.seeUser(result.value.user_id);
    // A session of another user is not a session of this one (ADR-0002, rule 3).
    const ended = expired;
    expired = result.value.user_id !== asked.userId;
    if (expired) return true;
    // Only after an ended session: a `401` with a good session must not send again and again.
    if (ended) heldReview()?.resume();
    // A verified address ends the notice. Only a sign-in shows it.
    if (result.value.deletion_notice === false) deletionNotice = false;
    reviewer = isReviewer(result.value);
    if (result.value.username === asked.username) return true;
    user = { userId: asked.userId, username: result.value.username };
    await users.saveUsername(asked.userId, result.value.username).catch(() => undefined);
    return true;
  }

  /** `prepare` runs first. Only the end-to-end build uses it. */
  async function start(prepare?: () => Promise<void>): Promise<void> {
    status = 'loading';
    try {
      await prepare?.();
      const found = await withTimeout(device.read());
      const { userId } = found;
      guestId = found.guestId;
      if (userId === null) {
        if (guestId) await useGuestLog(guestId);
        status = guestId ? 'guest' : 'signedOut';
        // The one request of a guest that needs a session: a sign-out that the server did not get.
        void flushLogout();
      } else {
        const username = await withTimeout(users.readUsername(userId)).catch(() => '');
        await setEventLogUser(userId);
        user = { userId, username };
        status = 'signedIn';
        void refresh();
        dropAlpha0();
      }
      void cleanUp();
    } catch (error) {
      console.warn('auth: cannot read the current user', error);
      status = 'error';
    }
  }

  /** A mailed link verified an address: maybe of this user, also in another tab. */
  async function emailVerified(): Promise<void> {
    announce('session');
    await refresh();
  }

  /** Makes the user of a session the current user of the device. `made`: by a sign-up. */
  async function adopt(
    session: SessionInfo,
    made: NewAccount | null = null,
  ): Promise<Result<true>> {
    const userId = session.user_id;
    // Before the first request of this user (portal spec section 8, rule 4).
    heldReview()?.seeUser(userId);
    let previous: string | null;
    let guest: string | null;
    try {
      // A running clean-up can be of this user.
      await cleaning;
      ({ userId: previous, guestId: guest } = await withTimeout(device.read()));
      const other = previous !== null && previous !== userId ? previous : null;
      if (other) await setEventLogUser(null);
      await withTimeout(users.saveUsername(userId, session.username));
      // No `expect`: the server accepted the session, so it counts also if another tab
      // made a guest.
      await device.write({
        userId,
        pendingLogout: false,
        cleaned: userId,
        waiting: { userId, since: null },
        cleanUp: other ? { userId: other, keepUnsent: true } : undefined,
      });
    } catch (error) {
      console.warn('auth: cannot save the current user', error);
      if (user) await setEventLogUser(user.userId);
      return failed('storage');
    }
    // Another tab can have made a guest since the read.
    guestId = await withTimeout(device.read()).then(
      (after) => after.guestId,
      () => guest,
    );
    await cleanUp();
    await setEventLogUser(userId);
    if (user?.userId !== userId) renewFailure = undefined;
    user = { userId, username: session.username };
    expired = false;
    heldReview()?.resume();
    deletionNotice = session.deletion_notice === true;
    reviewer = isReviewer(session);
    // With the status, so that no other page shows first.
    newAccount = made;
    status = 'signedIn';
    announce(previous === userId ? 'session' : 'user');
    dropAlpha0();
    return { ok: true, value: true };
  }

  /** Runs a route that answers with a new session. */
  function open(send: () => Promise<Result<SessionInfo>>): Promise<Result<true>> {
    return enter(async () => {
      signedUpHere = false;
      const result = await send();
      return result.ok ? adopt(result.value) : result;
    });
  }

  /** The app is signed in only when the server says that there is a session. */
  function signUp(body: SignupRequest): Promise<Result<true>> {
    return enter(async () => {
      const result = await api.signup(body);
      if (!result.ok) return result;
      // The answer set a new session cookie. An earlier sign-out would now end this session.
      await device
        .write({ pendingLogout: false })
        .catch((error: unknown) => console.warn('auth: cannot save the sign-up', error));
      const codes = result.value;
      const made = codes.length ? { username: body.username.trim(), codes } : null;
      const session = await api.session();
      const done = session.ok ? await adopt(session.value, made) : failed('sign_in_needed');
      // The account exists also with no session, so its codes show all the same.
      if (!done.ok) newAccount = made && { ...made, problem: done.failure };
      signedUpHere = done.ok;
      return done;
    });
  }

  async function sendRenew(password: string): Promise<Result<true>> {
    const asked = user;
    if (!asked) return failed('unauthenticated');
    // The page must load again, so it would drop the codes that replace the old set.
    if (stale) {
      loadAgain();
      return failed('stale');
    }
    const result = await api.renewCodes(password);
    if (!result.ok) return result;
    // The codes of a user who is not the user of this page any more must not show.
    if (stale || user?.userId !== asked.userId) return failed('unknown');
    newAccount = { username: user.username, codes: result.value, renewed: true };
    return { ok: true, value: true };
  }

  /**
   * Replaces the recovery codes, and keeps the new ones as `newAccount`. One request at a time:
   * with two, the answer that arrives last can hold the set that the server replaced.
   */
  function renewCodes(password: string): Promise<Result<true>> {
    if (renewing) return renewing;
    renewFailure = undefined;
    const asked = user?.userId;
    const request = sendRenew(password)
      .then((result) => {
        // An ended session asks for a new sign-in, and another user must not see the failure.
        const keep = user?.userId === asked && !result.ok;
        if (keep && result.failure.code !== 'unauthenticated') renewFailure = result.failure;
        return result;
      })
      .finally(() => (renewing = undefined));
    renewing = request;
    return request;
  }

  /** Another tab changed the user or the guest: this one loads the state again. */
  function outdated() {
    hear('user');
  }

  /**
   * The press on "use without an account" (guest-mode.md section 1). The new ID waits on the
   * clean-up list while the database has no `currentGuestId`, so a failure or a close between the
   * two steps leaves a database that the app deletes. False: there is no new guest.
   */
  function startGuest(): Promise<boolean> {
    starting ??= makeGuest().finally(() => (starting = undefined));
    return starting;
  }

  async function makeGuest(): Promise<boolean> {
    if (status !== 'signedOut') return false;
    const expect = { userId: null, guestId: null };
    const id = uuidv4();
    const started = await withGuestLock(async () => {
      try {
        const now = await withTimeout(device.read());
        if (now.userId !== null || now.guestId !== null) return 'outdated';
        const due = { userId: id, keepUnsent: false };
        if (!(await device.write({ cleanUp: due, expect }))) return 'outdated';
        await withTimeout(users.createGuest(id));
        const stored = await device.write({ guestId: id, cleaned: id, expect });
        return stored ? 'done' : 'outdated';
      } catch (error) {
        console.warn('auth: cannot start a guest', error);
        return 'failed';
      }
    });
    if (started !== 'done') {
      await cleanUp();
      if (started === 'outdated') outdated();
      return false;
    }
    await useGuestLog(id);
    guestId = id;
    status = 'guest';
    announce('user');
    return true;
  }

  /**
   * The discard, for a caller that holds `withGuestLock`, which is not re-entrant. `expect`: the
   * user and the guest that the tab knew when the caller decided. The caller runs `cleanUp` after
   * it releases the lock. False: nothing changed.
   */
  async function discardLocked(expect: { userId: string | null; guestId: string }) {
    const id = expect.guestId;
    let closed = false;
    try {
      // A sign-in can end during the wait for the lock. Then the log is that of the user.
      const now = await withTimeout(device.read());
      if (now.userId !== expect.userId || now.guestId !== id) {
        outdated();
        return false;
      }
      if (status === 'guest') {
        closed = true;
        // No write of this tab goes to the database after this. A slow close must not keep the lock.
        await withTimeout(setEventLogUser(null)).catch((error: unknown) =>
          console.warn('auth: cannot close the guest log', error),
        );
      }
      const due = { userId: id, keepUnsent: false };
      if (await device.write({ guestId: null, cleanUp: due, expect })) return true;
      outdated();
    } catch (error) {
      console.warn('auth: cannot discard the guest', error);
    }
    if (closed) await useGuestLog(id);
    return false;
  }

  async function removeGuest(): Promise<boolean> {
    const id = guestId;
    if (!id) return false;
    const expect = { ...known(), guestId: id };
    if (!(await withGuestLock(() => discardLocked(expect)))) return false;
    await cleanUp();
    guestId = null;
    if (status === 'guest') status = 'signedOut';
    announce('user');
    return true;
  }

  /**
   * Discards the current guest and its data (guest-mode.md sections 3 and 4): the answer "discard",
   * and "Delete my progress". The database goes on the clean-up list, so a failed delete is tried
   * again. False: nothing changed.
   */
  function discardGuest(): Promise<boolean> {
    discarding ??= removeGuest().finally(() => (discarding = undefined));
    return discarding;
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
   * Signs out and deletes the data of the user on this device. The caller asks first if the
   * outbox is not empty. The sign-out is saved before the delete, so a failure or a closed tab
   * cannot leave a signed-in app with no data: the delete then runs later. False if the sign-out
   * cannot be saved: the user stays signed in.
   */
  async function signOut(): Promise<boolean> {
    const current = user;
    if (!current) return true;
    try {
      const expect = known();
      await setEventLogUser(null);
      const saved = await device.write({
        userId: null,
        pendingLogout: true,
        cleanUp: { userId: current.userId, keepUnsent: false },
        expect,
      });
      if (!saved) {
        await setEventLogUser(current.userId);
        outdated();
        return false;
      }
    } catch (error) {
      console.warn('auth: cannot sign out', error);
      await setEventLogUser(current.userId);
      return false;
    }
    heldReview()?.clear();
    await cleanUp();
    user = null;
    expired = false;
    deletionNotice = false;
    reviewer = false;
    newAccount = null;
    signedUpHere = false;
    renewFailure = undefined;
    // A guest that waited for an answer is the guest of the device again.
    // No wait before the status: the new log is in place at once.
    if (guestId) void useGuestLog(guestId);
    status = guestId ? 'guest' : 'signedOut';
    announce('user');
    void flushLogout();
    return true;
  }

  /**
   * The server deleted the account (HTTP 410): the data of this user goes away (ADR-0002,
   * "Account deletion"). The unsent events go too: no server can take them.
   */
  async function accountDeleted(userId: string): Promise<void> {
    if (user?.userId === userId) await signOut();
  }

  /**
   * Loads the page after another tab changed the user. The unsent review entries go first: the
   * question of the browser before a close must not keep the old user in this tab.
   */
  function loadAgain() {
    heldReview()?.clear();
    reload();
  }

  /** A change in another tab. A new session of the same user needs no new load. */
  function hear(change: Change) {
    if (change === 'session') return void refresh();
    stale = true;
    // A load now would lose the codes, or the answer of a sign-up or sign-in that runs.
    if (!newAccount && !entering) loadAgain();
  }

  /** The codes are gone after this: nothing stores them. */
  function dismissCodes() {
    // With no codes, `hear` loaded the page already.
    const load = stale && newAccount !== null;
    newAccount = null;
    if (load) loadAgain();
  }

  return {
    start,
    hear,
    refresh,
    flushLogout,
    signIn: (username: string, password: string) => open(() => api.login(username, password)),
    signUp,
    startGuest,
    discardGuest,
    renewCodes,
    /** A form showed the failure of the request for new codes. */
    renewalShown: () => (renewFailure = undefined),
    /** A new password with a recovery code. */
    recover: (body: RecoverRequest) => open(() => api.recover(body)),
    /** A new password with the token of a mailed link. */
    resetPassword: (body: ResetConfirmRequest) => open(() => api.resetConfirm(body)),
    unsynced,
    emailVerified,
    signOut,
    accountDeleted,
    dismissNotice: () => (deletionNotice = false),
    dismissCodes,
    get newAccount() {
      return newAccount;
    },
    /** The learner made this account on this device, since the page loaded. */
    get signedUpHere() {
      return signedUpHere;
    },
    /** True while a request for new codes runs. The server can have replaced the old set. */
    get renewingCodes() {
      return renewing !== undefined;
    },
    /** The request for new codes that runs, or its failure that no form showed yet. */
    get unseenRenewal(): Promise<Result<true>> | undefined {
      return renewing ?? (renewFailure && Promise.resolve({ ok: false, failure: renewFailure }));
    },
    get status() {
      return status;
    },
    get user() {
      return user;
    },
    /** `currentGuestId`. With a signed-in user, this guest waits for an answer. */
    get guestId() {
      return guestId;
    },
    /** Whose data the app shows: the user, or the guest. A key for what is in memory. */
    get ownerId(): string | undefined {
      return user?.userId ?? (status === 'guest' ? (guestId ?? undefined) : undefined);
    },
    /**
     * The device has all the data with no sync: of a guest, or of an account that was made here
     * (docs/specs/guest-mode.md section 6, rule 1).
     */
    get dataHere() {
      return status === 'guest' || signedUpHere;
    },
    /** The server has no session for the current user. */
    get expired() {
      return expired;
    },
    /** The session of the current user has the role `reviewer`. The API checks each request. */
    get reviewer() {
      return reviewer;
    },
    /** True after a sign-in of an account with no verified email address (ADR-0004 section 9). */
    get deletionNotice() {
      return deletionNotice;
    },
  };
}

export type Auth = ReturnType<typeof createAuth>;

let shared: Auth | undefined;

/** The app-wide state. A change of the user in another tab loads this one again. */
export function getAuth(): Auth {
  if (shared) return shared;
  const channel = 'BroadcastChannel' in globalThis ? new BroadcastChannel('ot-auth') : undefined;
  const auth = createAuth({
    api: authApi,
    device: { read: readDevice, write: writeDevice },
    users: userData,
    announce: (change) => channel?.postMessage(change),
    reload: () => location.reload(),
  });
  if (channel) channel.onmessage = ({ data }) => auth.hear(data as Change);
  shared = auth;
  return auth;
}
