import { Dexie, type Table } from 'dexie';
import type { UserEvent } from './events.ts';

// ---------- Content packs ----------

export type PackState = 'staging' | 'ready' | 'retired';

/** One row per (packId, version). */
export interface PackRecord {
  packId: string;
  version: number;
  sha256: string;
  itemCount: number;
  state: PackState;
  storedCount: number; // items written so far (staging progress)
  updatedAt: string;
}

/** One content item (lexeme, lesson, ...) inside one pack version. */
export interface PackItem {
  packId: string;
  version: number;
  itemId: string; // stable across pack versions
  kind: string;
  data: unknown;
}

/** Pointer: which version of a pack the app reads. Flipped in one transaction. */
export interface ActivePack {
  packId: string;
  version: number;
}

// ---------- User event log ----------

/** Outbox row: an event that the server has not acknowledged yet. */
export interface OutboxRow {
  id: string; // same as UserEvent.id
  attempts: number;
  lastError?: string;
  rejected?: string; // server rejected it permanently; do not retry
}

export interface KV {
  key: string;
  value: unknown;
}

export type AppDB = Dexie & {
  packs: Table<PackRecord, [string, number]>;
  packItems: Table<PackItem, [string, number, string]>;
  activePacks: Table<ActivePack, string>;
  events: Table<UserEvent, string>;
  outbox: Table<OutboxRow, string>;
  kv: Table<KV, string>;
};

export interface DbDeps {
  indexedDB: IDBFactory;
  IDBKeyRange: typeof IDBKeyRange;
}

/**
 * Open the app database. Pass `deps` to bind one fake-indexeddb factory per
 * simulated device. Open a second instance with the same name and factory to
 * simulate an app restart.
 */
export function openDb(name: string, deps?: DbDeps): AppDB {
  const db = (deps ? new Dexie(name, deps) : new Dexie(name)) as AppDB;
  db.version(1).stores({
    packs: '[packId+version], packId, state',
    packItems: '[packId+version+itemId], [packId+version]',
    activePacks: 'packId',
    events: 'id, type, occurredAt, serverSeq',
    outbox: 'id',
    kv: 'key',
  });
  return db;
}
