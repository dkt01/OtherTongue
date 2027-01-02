/**
 * The move of guest progress into an account (docs/specs/guest-mode.md section 3, and section 4,
 * rule 3). The sign-in state loads this module when it needs it.
 */
import { notifyAppended, setEventLogUser, withTimeout } from '../events/log';
import { uuidv4 } from '../events/uuid';
import { syncHooks } from '../sync/hooks';
import type { CurrentUser, Status } from './auth.svelte';
import {
  tooOld,
  utcNow,
  type CleanUp,
  type DeviceChange,
  type DeviceState,
  type DeviceStore,
  type Move,
} from './device';
import { withGuestLock } from './guest-lock';
import * as guestData from './guest-data';
import type { GuestCounts } from './guest-data';
import type { UserData } from './user-data';

/** What the question is about. The caller gives it back with the answer. */
export interface GuestQuestion {
  guestId: string;
  /** The row of the guest that the tab knows: `currentGuestId`, or `guestMove:<guestId>`. */
  row: 'current' | 'move';
  /** `null`: the app cannot read the guest log. The question is still necessary. */
  counts: GuestCounts | null;
  /** The last answer or sign-out failed: the question shows with an error. */
  failed: boolean;
}

export interface MoveDeps {
  device: DeviceStore;
  users: UserData & Partial<typeof guestData>;
}

/** The functions of the guest databases. A test can replace one of them in `users`. */
const dataOf = ({ users }: MoveDeps) => ({ ...guestData, ...users });

const warn = (text: string) => (error: unknown) => console.warn(`auth: ${text}`, error);

/** True if the row of the guest is still as the tab knows it ("One at a time"). */
function hasRow(
  state: DeviceState,
  accountId: string | null,
  { guestId, row }: Pick<GuestQuestion, 'guestId' | 'row'>,
): boolean {
  if (row === 'current') return state.guestId === guestId;
  return state.moves.some((move) => move.guestId === guestId && move.accountId === accountId);
}

/**
 * Steps 2 to 4 of "add". `'done'`: the account has the progress, also if the write of step 4
 * failed. `'outdated'`: the user or the row changed, so the row stays.
 */
async function copy(
  deps: MoveDeps,
  accountId: string,
  guestId: string,
): Promise<'done' | 'failed' | 'outdated'> {
  const { device } = deps;
  const users = dataOf(deps);
  try {
    await users.endGuest(guestId);
    await users.copyGuestEvents(guestId, accountId);
  } catch (error) {
    warn('cannot move the guest progress')(error);
    return 'failed';
  }
  try {
    const ended = await device.write({
      endMoves: [guestId],
      cleanUp: [{ userId: guestId, keepUnsent: false }],
      expect: { userId: accountId, move: guestId },
    });
    return ended ? 'done' : 'outdated';
  } catch (error) {
    warn('cannot end the move')(error);
    return 'done';
  }
}

type AddResult = 'done' | 'failed' | 'outdated' | 'notStarted';

/** The answer "add". `'notStarted'`: step 1 failed, so the guest is as before the answer. */
async function addLocked(
  deps: MoveDeps,
  accountId: string,
  question: GuestQuestion,
): Promise<AddResult> {
  const { guestId, row } = question;
  try {
    const now = await deps.device.read();
    // After a sign-out in another tab, a copy would make the database of the account again.
    if (now.userId !== accountId || !hasRow(now, accountId, question)) return 'outdated';
    if (row === 'current') {
      const stored = await deps.device.write({
        guestId: null,
        move: { guestId, accountId, since: utcNow() },
        expect: { userId: accountId, guestId },
      });
      if (!stored) return 'outdated';
    }
  } catch (error) {
    warn('cannot start the move')(error);
    return 'notStarted';
  }
  return copy(deps, accountId, guestId);
}

interface Found {
  /** `currentGuestId` after the check. */
  guestId: string | null;
  question: GuestQuestion | null;
  /** Events went to the account. */
  added: boolean;
  /** A guest database went on the clean-up list. */
  due: boolean;
}

const oldestFirst = (a: Move, b: Move) =>
  a.since.localeCompare(b.since) || a.guestId.localeCompare(b.guestId);

/**
 * What the app does after each way to get a session, and at each start of a signed-in user: it
 * completes each "add" of this account, discards a guest with no lesson progress, and gives the
 * question, if one is necessary. A failed copy comes first, the oldest first. `skip`: the guest
 * that the tab answered just now.
 */
async function checkLocked(
  deps: MoveDeps,
  accountId: string,
  skip?: string,
): Promise<Found | 'outdated'> {
  const { device } = deps;
  const users = dataOf(deps);
  const now = await device.read();
  if (now.userId !== accountId) return 'outdated';
  let added = false;
  let due = false;
  let stuck: string | undefined;
  const moves = now.moves.filter((move) => move.accountId === accountId).sort(oldestFirst);
  for (const { guestId } of moves) {
    if (guestId === skip) continue;
    const result = await copy(deps, accountId, guestId);
    if (result === 'outdated') return 'outdated';
    if (result === 'failed') stuck ??= guestId;
    else added = due = true;
  }

  let guestId = now.guestId;
  let current: GuestCounts | null | undefined;
  if (guestId !== null && guestId !== skip) {
    let read: GuestCounts | 'ended' | null;
    try {
      read = await users.endGuestWithNoLessons(guestId);
    } catch (error) {
      warn('cannot read the guest log')(error);
      read = null;
    }
    if (read !== 'ended') current = read;
    else {
      try {
        const discarded = await device.write({
          guestId: null,
          cleanUp: [{ userId: guestId, keepUnsent: false }],
          expect: { userId: accountId, guestId },
        });
        if (!discarded) return 'outdated';
        guestId = null;
        due = true;
      } catch (error) {
        // The end mark is set: the next start or sign-out completes the discard.
        warn('cannot discard the guest')(error);
      }
    }
  }

  let question: GuestQuestion | null = null;
  if (stuck !== undefined) {
    const counts = await users.readGuestCounts(stuck).catch(() => null);
    question = { guestId: stuck, row: 'move', counts, failed: true };
  } else if (current !== undefined) {
    question = { guestId: guestId!, row: 'current', counts: current, failed: false };
  }
  return { guestId, question, added, due };
}

/** What a sign-out changes on the device, besides the user. */
export type SignOutChange = Pick<DeviceChange, 'expect' | 'guestId' | 'endMoves'> & {
  cleanUp?: CleanUp[];
};

/** What the actions read and change in the sign-in state (auth.svelte.ts). */
export interface GuestHost extends MoveDeps {
  readonly user: CurrentUser | null;
  status: Status;
  guestId: string | null;
  question: GuestQuestion | null;
  /** The user and the guest that the tab knows. */
  known(): { userId: string | null; guestId: string | null };
  announce(change: 'user' | 'guest'): void;
  moved?: (userId: string) => void;
  outdated(): void;
  cleanUp(): Promise<void>;
  saveSignOut(current: CurrentUser, change: SignOutChange): Promise<boolean>;
  /** The state after a saved sign-out. */
  leave(): Promise<void>;
  checkGuest(skip?: string): Promise<void>;
}

/** One run at a time: a second press gets the answer of the first one. */
function once<A extends unknown[], T>(run: (...args: A) => Promise<T>) {
  let running: Promise<T> | undefined;
  return (...args: A) => (running ??= run(...args).finally(() => (running = undefined)));
}

const made = new WeakMap<GuestHost, ReturnType<typeof makeActions>>();

/** One set of actions for each sign-in state, so that `once` holds for all its calls. */
export function guestActions(host: GuestHost) {
  const actions = made.get(host) ?? makeActions(host);
  made.set(host, actions);
  return actions;
}

function makeActions(host: GuestHost) {
  const { device } = host;
  const users = dataOf(host);
  const useGuestLog = (id: string) => setEventLogUser(id, { guest: true });
  /** Starts the sync of the events that the move added. */
  const moved =
    host.moved ??
    ((userId: string) => {
      notifyAppended(userId);
      void syncHooks.syncNow();
    });

  /**
   * The discard, for a caller that holds `withGuestLock`. The lock is not re-entrant, so the
   * caller runs `cleanUp` after it releases the lock. `expect`: the user and the row of the guest
   * that the tab knew. False: nothing changed.
   */
  async function discardLocked(
    id: string,
    row: GuestQuestion['row'],
    expect: NonNullable<DeviceChange['expect']>,
  ) {
    let closed = false;
    try {
      // A sign-in can end during the wait for the lock. Then the log is that of the user.
      const now = await withTimeout(device.read());
      const kept = now.userId === expect.userId;
      if (!kept || !hasRow(now, now.userId, { guestId: id, row })) {
        host.outdated();
        return false;
      }
      if (host.status === 'guest') {
        closed = true;
        // No write of this tab goes to the database after this. A slow close must not keep the lock.
        await withTimeout(setEventLogUser(null)).catch(warn('cannot close the guest log'));
      }
      const cleanUp = [{ userId: id, keepUnsent: false }];
      const remove = row === 'current' ? { guestId: null } : { endMoves: [id] };
      if (await device.write({ ...remove, cleanUp, expect })) return true;
      host.outdated();
    } catch (error) {
      warn('cannot discard the guest')(error);
    }
    if (closed) await useGuestLog(id);
    return false;
  }

  /**
   * Completes the discard of a current guest whose database has the end mark (guest-mode.md
   * section 3, "Unfinished discard"). For a caller that holds `withGuestLock`.
   */
  async function finishEndedLocked(): Promise<void> {
    try {
      const now = await withTimeout(device.read());
      const id = now.guestId;
      if (!id || !(await users.isGuestEnded(id))) return;
      if (!(await discardLocked(id, 'current', { userId: now.userId, guestId: id }))) return;
      if (host.guestId === id) host.guestId = null;
    } catch (error) {
      warn('cannot read the end mark')(error);
    }
  }

  /** After an answer: the next guest that waits, if there is one. */
  function answered(id: string) {
    host.question = null;
    host.announce('guest');
    void host.checkGuest(id);
  }

  const actions = {
    /**
     * A guest that waits for another account goes away after 18 months (guest-mode.md section 4,
     * rule 3). It goes on the clean-up list, for the pass of the clean-up that runs.
     */
    async endOldMoves(
      { userId, guestId, moves }: DeviceState,
      failed: (error: unknown) => void,
    ): Promise<void> {
      for (const old of moves) {
        if (old.accountId === userId || !tooOld(old.since)) continue;
        try {
          await device.write({
            expect: { userId, guestId },
            endMoves: [old.guestId],
            cleanUp: [{ userId: old.guestId, keepUnsent: false }],
          });
        } catch (error) {
          failed(error);
        }
      }
    },

    /** The press on "use without an account" (auth.svelte.ts, `startGuest`). */
    async start(): Promise<boolean> {
      if (host.status !== 'signedOut') return false;
      const expect = { userId: null, guestId: null };
      const id = uuidv4();
      const started = await withGuestLock(async () => {
        try {
          const now = await withTimeout(device.read());
          if (now.userId !== null || now.guestId !== null) return 'outdated';
          const due = { userId: id, keepUnsent: false };
          if (!(await device.write({ cleanUp: [due], expect }))) return 'outdated';
          await withTimeout(users.createGuest(id));
          const stored = await device.write({ guestId: id, cleaned: id, expect });
          return stored ? 'done' : 'outdated';
        } catch (error) {
          warn('cannot start a guest')(error);
          return 'failed';
        }
      });
      if (started !== 'done') {
        await host.cleanUp();
        if (started === 'outdated') host.outdated();
        return false;
      }
      await useGuestLog(id);
      host.guestId = id;
      host.status = 'guest';
      host.announce('user');
      return true;
    },

    async finishEndedGuest(): Promise<void> {
      // No clean-up here: the start and the sign-out run one after this, and no screen waits.
      await withGuestLock(finishEndedLocked);
    },

    /** The check of `checkGuest`. A change of the user during the check drops its result. */
    async check(skip?: string): Promise<void> {
      const asked = host.user?.userId;
      if (!asked) return;
      const found = await withGuestLock(() => checkLocked(host, asked, skip));
      if (host.user?.userId !== asked) return;
      if (found === 'outdated') return host.outdated();
      host.guestId = found.guestId;
      host.question = found.question;
      if (found.added) moved(asked);
      if (found.due) await host.cleanUp();
    },

    async add(asked: GuestQuestion): Promise<'added' | 'failed' | 'outdated'> {
      const userId = host.user?.userId;
      if (!userId) return 'outdated';
      const result = await withGuestLock(() => addLocked(host, userId, asked));
      if (host.user?.userId !== userId || result === 'outdated') {
        host.outdated();
        return 'outdated';
      }
      if (result === 'notStarted') {
        host.question = { ...asked, failed: true };
        return 'failed';
      }
      // The row is a move now, or it is gone.
      if (asked.row === 'current') host.guestId = null;
      if (result === 'failed') {
        host.question = { ...asked, row: 'move', failed: true };
        return 'failed';
      }
      await host.cleanUp();
      moved(userId);
      answered(asked.guestId);
      return 'added';
    },

    async discard(asked: GuestQuestion | null): Promise<boolean> {
      const id = asked?.guestId ?? host.guestId;
      if (!id) return false;
      const row = asked?.row ?? 'current';
      const { userId } = host.known();
      const expect = row === 'current' ? { userId, guestId: id } : { userId, move: id };
      if (!(await withGuestLock(() => discardLocked(id, row, expect)))) {
        if (asked && host.question) host.question = { ...host.question, failed: true };
        return false;
      }
      // Before the clean-up: a sign-out during it must know the guest of the device.
      if (row === 'current') host.guestId = null;
      const wasGuest = host.status === 'guest';
      if (wasGuest) host.status = 'signedOut';
      await host.cleanUp();
      if (wasGuest) host.announce('user');
      else answered(id);
      return true;
    },

    /** "Sign out" on the question. True: the person is signed out. */
    async signOut(asked: GuestQuestion): Promise<boolean> {
      const current = host.user;
      if (!current) return false;
      const { userId } = current;
      const result = await withGuestLock(async () => {
        try {
          if (!hasRow(await withTimeout(device.read()), userId, asked)) return 'outdated';
          await finishEndedLocked();
          const now = await withTimeout(device.read());
          if (now.userId !== userId) return 'outdated';
          // With a newer guest, the "add" stays: that guest is the guest again.
          const cancel = asked.row === 'move' && now.guestId === null;
          // First the end mark: after the write, the guest must be able to store events.
          if (cancel) await users.reopenGuest(asked.guestId);
          const back = cancel ? { guestId: asked.guestId, endMoves: [asked.guestId] } : {};
          const row = asked.row === 'move' ? { move: asked.guestId } : {};
          const expect = { userId, guestId: now.guestId, ...row };
          if (!(await host.saveSignOut(current, { ...back, expect }))) return 'failed';
          host.guestId = back.guestId ?? now.guestId;
          return 'saved';
        } catch (error) {
          warn('cannot sign out')(error);
          return 'failed';
        }
      });
      if (result === 'outdated') host.outdated();
      if (result === 'failed' && host.question) host.question = { ...host.question, failed: true };
      if (result !== 'saved') return false;
      await host.leave();
      return true;
    },

    /** HTTP 410 for the current user: the sign-out also ends each move of the account. */
    async deleteAccount(userId: string): Promise<void> {
      if (host.guestId) await withGuestLock(finishEndedLocked);
      const saved = await withGuestLock(async () => {
        const current = host.user;
        if (current?.userId !== userId) return false;
        const { moves } = await withTimeout(device.read());
        const mine = moves.filter((move) => move.accountId === userId).map((move) => move.guestId);
        return host.saveSignOut(current, {
          expect: host.known(),
          endMoves: mine,
          cleanUp: mine.map((id) => ({ userId: id, keepUnsent: false })),
        });
      });
      // The clean-up of `leave` also deletes a guest that `finishEndedLocked` discarded.
      if (saved) await host.leave();
    },
  };
  const { start, add, discard, signOut } = actions;
  return {
    ...actions,
    start: once(start),
    add: once(add),
    discard: once(discard),
    signOut: once(signOut),
  };
}
