/** The `device` table of `ot-content` (ADR-0002, "Local databases", rules 1 and 2). */
import { openContentDb } from '../packs/db';

export interface DeviceState {
  /** The user who last signed in on this device. `null` after a sign-out. */
  userId: string | null;
  /** A sign-out that the server did not get yet. */
  pendingLogout: boolean;
}

export async function readDevice(): Promise<DeviceState> {
  const db = await openContentDb();
  try {
    const [user, logout] = await db.device.bulkGet(['currentUserId', 'pendingLogout']);
    return {
      userId: typeof user?.value === 'string' ? user.value : null,
      pendingLogout: logout?.value === true,
    };
  } finally {
    db.close();
  }
}

export async function writeDevice(change: Partial<DeviceState>): Promise<void> {
  const db = await openContentDb();
  try {
    const rows = [];
    if (change.userId !== undefined) rows.push({ key: 'currentUserId', value: change.userId });
    if (change.pendingLogout !== undefined) {
      rows.push({ key: 'pendingLogout', value: change.pendingLogout });
    }
    await db.device.bulkPut(rows);
  } finally {
    db.close();
  }
}

export type DeviceStore = { read: typeof readDevice; write: typeof writeDevice };
