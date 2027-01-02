/** The `device` table of `ot-content` (ADR-0002, "Local databases", rules 1 and 2). */
import { databaseExists } from '../db/exists';
import type { KvRow } from '../db/kv';
import { CONTENT_DB } from '../db/names';
import { openContentDb } from '../packs/db';

export interface DeviceState {
  /** The user who last signed in on this device. `null` after a sign-out. */
  userId: string | null;
  /** The guest of this device (docs/specs/guest-mode.md section 2), or `null`. */
  guestId: string | null;
  /** A sign-out that the server did not get yet. */
  pendingLogout: boolean;
  /** Data of earlier users that the app did not delete yet. */
  cleanUps: CleanUp[];
  /** Databases that keep unsent events until their user signs in again. */
  waiting: Waiting[];
  /** Guests whose "add" is not complete (docs/specs/guest-mode.md section 3). */
  moves: Move[];
}

export interface Move {
  guestId: string;
  accountId: string;
  /** The time of the answer "add". ISO 8601 UTC. */
  since: string;
}

export interface Waiting {
  userId: string;
  /** When the database started to wait. ISO 8601 UTC. */
  since: string;
}

export interface CleanUp {
  userId: string;
  /** Keep the events that the server did not get (another user signed in, ADR-0002). */
  keepUnsent: boolean;
}

export interface DeviceChange {
  userId?: string | null;
  pendingLogout?: boolean;
  /** `null` removes the row. */
  guestId?: string | null;
  /**
   * What the tab knows. If the table has another value, nothing changes (guest-mode.md section 2,
   * rule 3). `move`: the row of this guest must exist, for `userId`. A change for a session that
   * the server accepted has no `expect`.
   */
  expect?: { userId: string | null; guestId?: string | null; move?: string };
  /** Adds the row of a move. */
  move?: Move;
  /** The guest IDs of the move rows to remove. */
  endMoves?: string[];
  /** Adds clean-ups to the list. */
  cleanUp?: CleanUp[];
  /** The user ID of a clean-up to take off the list. */
  cleaned?: string;
  /** Starts the wait of a database, or ends it with `since: null`. */
  waiting?: { userId: string; since: string | null };
}

const USER = 'currentUserId';
const GUEST = 'currentGuestId';
const asId = (row?: KvRow) => (typeof row?.value === 'string' ? row.value : null);
/** One row for each clean-up: `cleanUp:<userId>`, also with the ID of a guest. */
const CLEAN_UP = 'cleanUp:';
/** One row for each waiting database: `waiting:<userId>`. */
const WAITING = 'waiting:';
/** One row for each move that is not complete: `guestMove:<guestId>`. */
const MOVE = 'guestMove:';
const asMove = ({ key, value }: KvRow) =>
  ({ ...(value as object), guestId: key.slice(MOVE.length) }) as Move;

/** A database that waits for its user is deleted after this (ADR-0002, Q6). */
export const MAX_WAIT_MONTHS = 18;

export const utcNow = () => new Date().toISOString();

export function tooOld(since: string, now = new Date()): boolean {
  const end = new Date(since);
  end.setUTCMonth(end.getUTCMonth() + MAX_WAIT_MONTHS);
  return end <= now;
}

export async function readDevice(): Promise<DeviceState> {
  // A first visit: no user, and no need to load Dexie before the sign-in form.
  if (!(await databaseExists(CONTENT_DB)))
    return {
      userId: null,
      guestId: null,
      pendingLogout: false,
      cleanUps: [],
      waiting: [],
      moves: [],
    };
  const db = await openContentDb();
  try {
    const [user, guest, logout] = await db.device.bulkGet([USER, GUEST, 'pendingLogout']);
    const cleanUps = await db.device.where('key').startsWith(CLEAN_UP).toArray();
    const waiting = await db.device.where('key').startsWith(WAITING).toArray();
    const moves = await db.device.where('key').startsWith(MOVE).toArray();
    return {
      userId: asId(user),
      guestId: asId(guest),
      pendingLogout: logout?.value === true,
      cleanUps: cleanUps.map((row) => ({
        userId: row.key.slice(CLEAN_UP.length),
        keepUnsent: row.value === true,
      })),
      waiting: waiting.map((row) => ({
        userId: row.key.slice(WAITING.length),
        since: String(row.value),
      })),
      moves: moves.map(asMove),
    };
  } finally {
    db.close();
  }
}

/** All of the change is written, or none of it. False: `expect` did not match. */
export async function writeDevice(change: DeviceChange): Promise<boolean> {
  const db = await openContentDb();
  try {
    const rows: KvRow[] = [];
    if (change.userId !== undefined) rows.push({ key: USER, value: change.userId });
    if (change.guestId) rows.push({ key: GUEST, value: change.guestId });
    if (change.pendingLogout !== undefined) {
      rows.push({ key: 'pendingLogout', value: change.pendingLogout });
    }
    for (const due of change.cleanUp ?? []) {
      rows.push({ key: CLEAN_UP + due.userId, value: due.keepUnsent });
    }
    if (change.move) {
      const { guestId, ...value } = change.move;
      rows.push({ key: MOVE + guestId, value });
    }
    const wait = change.waiting;
    if (wait?.since) rows.push({ key: WAITING + wait.userId, value: wait.since });
    return await db.transaction('rw', db.device, async () => {
      const { expect } = change;
      if (expect) {
        const [user, guest] = await db.device.bulkGet([USER, GUEST]);
        if (asId(user) !== expect.userId) return false;
        if (expect.guestId !== undefined && asId(guest) !== expect.guestId) return false;
        if (expect.move !== undefined) {
          const row = await db.device.get(MOVE + expect.move);
          if (!row || asMove(row).accountId !== expect.userId) return false;
        }
      }
      await db.device.bulkPut(rows);
      if (change.guestId === null) await db.device.delete(GUEST);
      await db.device.bulkDelete((change.endMoves ?? []).map((id) => MOVE + id));
      if (change.cleaned !== undefined) await db.device.delete(CLEAN_UP + change.cleaned);
      if (wait && !wait.since) await db.device.delete(WAITING + wait.userId);
      return true;
    });
  } finally {
    db.close();
  }
}

export type DeviceStore = { read: typeof readDevice; write: typeof writeDevice };
