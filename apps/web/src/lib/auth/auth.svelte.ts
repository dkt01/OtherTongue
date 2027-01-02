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
import type {
  RecoverRequest,
  ResetConfirmRequest,
  SessionInfo,
  SignupRequest,
} from '../api/client';
import { authApi, failed, type AuthApi, type Failure, type Result } from './api';
import { readDevice, tooOld, utcNow, writeDevice, type DeviceStore, type Move } from './device';
import type * as GuestData from './guest-data';
import { withGuestLock } from './guest-lock';
import type { GuestHost, GuestQuestion, SignOutChange } from './guest-move';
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

/**
 * What another tab must learn: the user of the device changed, only the session, or only the
 * guest that waits for the signed-in user.
 */
export type Change = 'user' | 'session' | 'guest';

export interface AuthDeps {
  api: AuthApi;
  device: DeviceStore;
  /** A test can also replace a function of the guest databases (guest-data.ts). */
  users: UserData & Partial<typeof GuestData>;
  /** Tells the other tabs. */
  announce: (change: Change) => void;
  /** Loads the page again, after another tab changed the user. */
  reload: () => void;
  /** Guest progress went into the account of this user. With none, the app tells the sync. */
  moved?: (userId: string) => void;
}

/** Wait before the next try of a sign-out that the server did not get. It doubles each time. */
export const RETRY_MS = 30_000;
const RETRY_MAX_MS = 10 * 60_000;

export function createAuth({ api, device, users, announce, reload, moved }: AuthDeps) {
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
  /** The question about guest progress, for a signed-in user. */
  let question = $state.raw<GuestQuestion | null>(null);
  /** The number of checks of the guest that run. */
  let checking = $state(0);
  let checks = Promise.resolve();

  /** The user and the guest that this tab knows. */
  const known = () => ({ userId: user?.userId ?? null, guestId });
  /** True if the check of the guest has work for this user (guest-mode.md section 3). */
  const guestWaits = (userId: string, moves: Move[] = []) =>
    guestId !== null || moves.some((move) => move.accountId === userId);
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
    let state = await device.read();
    if (state.moves.length) {
      // With no code of the guest, the other clean-ups run all the same.
      await withActions((guest) => guest.endOldMoves(state, warn), undefined);
      state = await device.read();
    }
    const { userId, guestId: deviceGuestId, cleanUps, waiting } = state;
    // A write that does not match leaves its row for the next pass: the tab that changed the user
    // or the guest tells this one to load again.
    const expect = { userId, guestId: deviceGuestId };
    for (const due of cleanUps) {
      try {
        let left = 0;
        // Keep the data of the current user and guest. A listed user can have signed in again.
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
        await finishEndedGuest();
        if (guestId) await useGuestLog(guestId);
        status = guestId ? 'guest' : 'signedOut';
        // The one request of a guest that needs a session: a sign-out that the server did not get.
        void flushLogout();
      } else {
        const username = await withTimeout(users.readUsername(userId)).catch(() => '');
        await setEventLogUser(userId);
        user = { userId, username };
        // Before the status, so that no page shows before the question.
        if (guestWaits(userId, found.moves)) void checkGuest();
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
        cleanUp: other ? [{ userId: other, keepUnsent: true }] : undefined,
      });
    } catch (error) {
      console.warn('auth: cannot save the current user', error);
      if (user) await setEventLogUser(user.userId);
      return failed('storage');
    }
    // Another tab can have made a guest since the read.
    const after = await withTimeout(device.read()).catch(() => undefined);
    guestId = after ? after.guestId : guest;
    question = null;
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
    const checked = guestWaits(userId, after?.moves) ? checkGuest() : undefined;
    status = 'signedIn';
    announce(previous === userId ? 'session' : 'user');
    dropAlpha0();
    await checked;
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
   * The press on "use without an account" (guest-mode.md section 1). Until the app stores
   * `currentGuestId`, the new ID is on the clean-up list. Thus the app deletes the database after a
   * failure or a close between the two steps. False: there is no new guest.
   */
  const startGuest = () => withActions((guest) => guest.start(), false);

  /** What the lazy module of the guest reads and changes here. */
  const host: GuestHost = {
    device,
    users,
    known,
    get user() {
      return user;
    },
    get status() {
      return status;
    },
    set status(value) {
      status = value;
    },
    get guestId() {
      return guestId;
    },
    set guestId(value) {
      guestId = value;
    },
    get question() {
      return question;
    },
    set question(value) {
      question = value;
    },
    announce,
    moved,
    outdated,
    cleanUp,
    saveSignOut,
    leave,
    checkGuest,
  };
  // The code of the guest is not in the initial load, which has a size limit.
  const actions = async () => (await import('./guest-move')).guestActions(host);
  type Actions = Awaited<ReturnType<typeof actions>>;

  /**
   * `failure`: the code of the guest did not load, or the action threw. After an `answer`, the
   * question then shows with an error.
   */
  const withActions = <T>(work: (guest: Actions) => Promise<T>, failure: T, answer = false) =>
    actions()
      .then(work)
      .catch((error: unknown) => {
        console.warn('auth: guest failed', error);
        if (answer) question &&= { ...question, failed: true };
        return failure;
      });

  /** Completes a discard that did not end, before a start with no user and before a sign-out. */
  const finishEndedGuest = async () => {
    if (guestId) await withActions((guest) => guest.finishEndedGuest(), undefined);
  };

  /**
   * Completes each "add" of the signed-in user, and finds the question about guest progress
   * (guest-mode.md section 3). The app calls it at each start and sign-in.
   */
  function checkGuest(skip?: string): Promise<void> {
    checking += 1;
    checks = checks
      .then(() => withActions((guest) => guest.check(skip), undefined))
      .finally(() => (checking -= 1));
    return checks;
  }

  /**
   * The answer "add". `'added'`: the account has the progress. `'failed'`: the question shows with
   * an error. `'outdated'`: nothing changed, and the state loads again.
   */
  const addGuest = (asked: GuestQuestion) =>
    withActions((guest) => guest.add(asked), 'failed' as const, true);

  /**
   * Discards a guest and its data (guest-mode.md sections 3 and 4): the answer "discard", and
   * "Delete my progress". The database goes on the clean-up list, so a failed delete is tried
   * again. False: nothing changed.
   */
  const discardGuest = (asked: GuestQuestion | null = question) =>
    withActions((guest) => guest.discard(asked), false, true);

  /** The number of unsynced changes, or `null` if the app cannot read it. */
  async function unsynced(): Promise<number | null> {
    if (!user) return 0;
    return withTimeout(users.unsentCount(user.userId)).catch((error: unknown) => {
      console.warn('auth: cannot count the unsynced changes', error);
      return null;
    });
  }

  /**
   * Saves the sign-out of `current`, with the other changes of `change`. The log of the user
   * closes first, and opens again if nothing is saved.
   */
  async function saveSignOut(current: CurrentUser, change: SignOutChange): Promise<boolean> {
    try {
      // The caller can hold the lock of the guest, which a slow close must not keep.
      await withTimeout(setEventLogUser(null)).catch(() => undefined);
      const saved = await device.write({
        ...change,
        userId: null,
        pendingLogout: true,
        cleanUp: [{ userId: current.userId, keepUnsent: false }, ...(change.cleanUp ?? [])],
      });
      if (saved) return true;
      await setEventLogUser(current.userId);
      outdated();
    } catch (error) {
      console.warn('auth: cannot sign out', error);
      await setEventLogUser(current.userId);
    }
    return false;
  }

  /** The state after a saved sign-out. */
  async function leave(): Promise<void> {
    heldReview()?.clear();
    await cleanUp();
    user = null;
    question = null;
    expired = false;
    deletionNotice = false;
    reviewer = false;
    newAccount = null;
    signedUpHere = false;
    renewFailure = undefined;
    // A guest that waited for an answer is the guest of the device again. Its log is in place
    // before the status says so.
    if (guestId) void useGuestLog(guestId);
    status = guestId ? 'guest' : 'signedOut';
    announce('user');
    void flushLogout();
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
    await finishEndedGuest();
    if (!(await saveSignOut(current, { expect: known() }))) return false;
    await leave();
    return true;
  }

  /**
   * "Sign out" on the question (guest-mode.md section 3, "Sign out"). It gives the guest back and
   * sends nothing of it. After a failed copy, it cancels the "add". False: the person stays signed
   * in.
   */
  const signOutFromQuestion = (asked: GuestQuestion) =>
    withActions((guest) => guest.signOut(asked), false, true);

  /**
   * The server deleted the account (HTTP 410): the data of this user goes away (ADR-0002,
   * "Account deletion"). The unsent events go too: no server can take them. A guest that waits for
   * this account goes too. A guest with no answer is the guest of the device again.
   */
  async function accountDeleted(userId: string): Promise<void> {
    if (user?.userId !== userId) return;
    // After a failure, the account stays as it is: the next `410` tries again.
    await withActions((guest) => guest.deleteAccount(userId), undefined);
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
    // A signed-in tab reads the guest again with no new load, so new recovery codes stay.
    if (change === 'guest' && user) return void checkGuest();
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
    addGuest,
    signOutFromQuestion,
    checkGuest,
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
    /** The question about guest progress, or `null`: no question (guest-mode.md section 3). */
    get guestQuestion() {
      return question;
    },
    /** True while the app completes a move or finds the question. No other page shows yet. */
    get checkingGuest() {
      return checking > 0;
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
