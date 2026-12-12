/** The `device` table of `ot-content` (ADR-0002, "Local databases", rules 1 and 2). */
import type { KvRow } from '../db/kv';
import { openContentDb } from '../packs/db';

export interface DeviceState {
  /** The user who last signed in on this device. `null` after a sign-out. */
  userId: string | null;
  /** A sign-out that the server did not get yet. */
  pendingLogout: boolean;
  /** Data of earlier users that the app did not delete yet. */
  cleanUps: CleanUp[];
}

export interface CleanUp {
  userId: string;
  /** Keep the events that the server did not get (another user signed in, ADR-0002). */
  keepUnsent: boolean;
}

export interface DeviceChange {
  userId?: string | null;
  pendingLogout?: boolean;
  /** Adds a clean-up to the list. */
  cleanUp?: CleanUp;
  /** The user ID of a clean-up to take off the list. */
  cleaned?: string;
}

/** One row for each clean-up: `cleanUp:<userId>`. */
const CLEAN_UP = 'cleanUp:';

export async function readDevice(): Promise<DeviceState> {
  const db = await openContentDb();
  try {
    const [user, logout] = await db.device.bulkGet(['currentUserId', 'pendingLogout']);
    const cleanUps = await db.device.where('key').startsWith(CLEAN_UP).toArray();
    return {
      userId: typeof user?.value === 'string' ? user.value : null,
      pendingLogout: logout?.value === true,
      cleanUps: cleanUps.map((row) => ({
        userId: row.key.slice(CLEAN_UP.length),
        keepUnsent: row.value === true,
      })),
    };
  } finally {
    db.close();
  }
}

/** All of the change is written, or none of it. */
export async function writeDevice(change: DeviceChange): Promise<void> {
  const db = await openContentDb();
  try {
    const rows: KvRow[] = [];
    if (change.userId !== undefined) rows.push({ key: 'currentUserId', value: change.userId });
    if (change.pendingLogout !== undefined) {
      rows.push({ key: 'pendingLogout', value: change.pendingLogout });
    }
    if (change.cleanUp) {
      rows.push({ key: CLEAN_UP + change.cleanUp.userId, value: change.cleanUp.keepUnsent });
    }
    await db.transaction('rw', db.device, async () => {
      await db.device.bulkPut(rows);
      if (change.cleaned !== undefined) await db.device.delete(CLEAN_UP + change.cleaned);
    });
  } finally {
    db.close();
  }
}

export type DeviceStore = { read: typeof readDevice; write: typeof writeDevice };
