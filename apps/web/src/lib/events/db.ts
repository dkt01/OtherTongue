import type { Dexie, EntityTable } from 'dexie';
import { loadDexie } from '../db/dexie';
import type { KvRow } from '../db/kv';
import type { OutboxRow, UserEvent } from './types';
import { uuidv4 } from './uuid';

export type UserDb = Dexie & {
  events: EntityTable<UserEvent, 'id'>;
  outbox: EntityTable<OutboxRow, 'id'>;
  kv: EntityTable<KvRow, 'key'>;
};

export const userDbName = (userId: string) => `ot-user-${userId}`;

/** `kv` key of the end mark of a guest database (docs/specs/guest-mode.md section 3). */
export const ENDED_KEY = 'guestEnded';

/**
 * Opens `ot-user-<userId>` (ADR-0002, "Local databases"). With `create: false`, it never makes the
 * database: the open fails if it is gone (docs/specs/guest-mode.md section 2, rule 2).
 */
export async function openUserDb(userId: string, { create = true } = {}): Promise<UserDb> {
  const Dexie = await loadDexie();
  const db = new Dexie(userDbName(userId)) as UserDb;
  db.version(1).stores({
    events: 'id, type, occurredAt, serverSeq',
    outbox: 'id',
    kv: 'key',
  });
  // A delete from another tab (sign-out): close for good. By default Dexie opens again at the
  // next call, which would make the deleted database again.
  db.on('versionchange', (change) => {
    if (change.newVersion) return;
    db.close();
    return false;
  });
  // A throw here stops the upgrade that makes the database, so none stays.
  if (!create) {
    db.on('populate', () => {
      throw new Error('event log: the database is gone');
    });
  }
  await db.open();
  return db;
}

/** The ID of this install. Made once; the transaction stops two tabs from making two. */
export function getDeviceId(db: UserDb): Promise<string> {
  return db.transaction('rw', db.kv, async () => {
    const row = await db.kv.get('deviceId');
    if (typeof row?.value === 'string') return row.value;
    const id = uuidv4();
    await db.kv.put({ key: 'deviceId', value: id });
    return id;
  });
}
