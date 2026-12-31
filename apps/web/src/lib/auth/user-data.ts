/** What the sign-in state needs from `ot-user-<userId>` (ADR-0002). */
import { loadDexie } from '../db/dexie';
import { openUserDb, userDbName, type UserDb } from '../events/db';

async function withDb<T>(userId: string, work: (db: UserDb) => Promise<T>): Promise<T> {
  const db = await openUserDb(userId);
  try {
    return await work(db);
  } finally {
    db.close();
  }
}

/** The empty database of a new guest (docs/specs/guest-mode.md section 2, rule 2). */
export const createGuest = (guestId: string) => withDb(guestId, async () => {});

export const saveUsername = (userId: string, username: string) =>
  withDb(userId, async (db) => void (await db.kv.put({ key: 'username', value: username })));

export const readUsername = (userId: string) =>
  withDb(userId, async (db) => {
    const row = await db.kv.get('username');
    return typeof row?.value === 'string' ? row.value : '';
  });

/** The number of events that the server has not acknowledged. */
export const unsentCount = (userId: string) => withDb(userId, (db) => db.outbox.count());

/** Deletes the database of the user (sign-out, ADR-0002 "Shared devices and sign-out"). */
export async function removeUser(userId: string): Promise<void> {
  const Dexie = await loadDexie();
  await Dexie.delete(userDbName(userId));
}

/**
 * Another user signs in while this one did not sign out (ADR-0002, "Shared devices and
 * sign-out", rule 1). With an empty outbox, the database goes away. If not, only the events of
 * the outbox and the device ID stay. It returns the number of events that stay.
 */
export async function keepOnlyUnsent(userId: string): Promise<number> {
  const left = await withDb(userId, (db) =>
    db.transaction('rw', db.events, db.outbox, db.kv, async () => {
      const unsent = new Set(await db.outbox.toCollection().primaryKeys());
      await db.events.filter((event) => !unsent.has(event.id)).delete();
      await db.kv.where('key').notEqual('deviceId').delete();
      return unsent.size;
    }),
  );
  if (left === 0) await removeUser(userId);
  return left;
}

/**
 * Deletes the progress of Alpha 0, which had no accounts (docs/specs/progress.md section 10).
 * With no such database, it does nothing and makes none.
 */
export async function removeAlpha0(): Promise<void> {
  const Dexie = await loadDexie();
  await Dexie.delete(userDbName('local'));
}

export const userData = {
  createGuest,
  saveUsername,
  readUsername,
  unsentCount,
  removeUser,
  keepOnlyUnsent,
  removeAlpha0,
};
export type UserData = typeof userData;
