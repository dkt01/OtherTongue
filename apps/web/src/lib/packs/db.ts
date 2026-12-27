import type { Dexie, Table } from 'dexie';
import { loadDexie } from '../db/dexie';
import type { KvRow } from '../db/kv';
import { CONTENT_DB } from '../db/names';

export interface Asset {
  path: string;
  byteLength: number;
  sha256: string;
  /** On an audio file. False only for a human recording (ADR-0006 D10 rule 3). */
  synthetic?: boolean;
}
export interface Manifest {
  packId: string;
  version: number;
  byteLength: number;
  sha256: string;
  itemCount: number;
  schemaVersion: number;
  minAppVersion: string;
  files: Asset[];
}
export interface PackRow {
  packId: string;
  version: number;
  state: 'staging' | 'ready' | 'retired';
  files: Asset[];
  /** True if the signature of the manifest passed for this install (ADR-0012 section 8). */
  signed?: boolean;
}
export interface ItemRow {
  packId: string;
  version: number;
  itemId: string;
  data: Record<string, unknown>;
}
export interface ActiveRow {
  packId: string;
  version: number;
  highestVersion: number;
  /** The SHA-256 of the last manifest of this version number whose signature passed. */
  manifestSha256?: string;
  /**
   * The reader revision: the pack lists that the installer of this version stored (ADR-0002,
   * "Content packs", rule 14). Absent on a row from an app before this field.
   */
  lists?: string[];
}
export type ContentDb = Dexie & {
  packs: Table<PackRow, [string, number]>;
  packItems: Table<ItemRow, [string, number, string]>;
  activePacks: Table<ActiveRow, string>;
  /** State of the device, not of one user: the current user (ADR-0002, "Local databases"). */
  device: Table<KvRow, string>;
};

export async function openContentDb(name = CONTENT_DB): Promise<ContentDb> {
  const Dexie = await loadDexie();
  const db = new Dexie(name) as ContentDb;
  db.version(1).stores({
    packs: '[packId+version], state',
    packItems: '[packId+version+itemId], [packId+version]',
    activePacks: 'packId',
  });
  db.version(2).stores({ device: 'key' });
  await db.open();
  return db;
}
