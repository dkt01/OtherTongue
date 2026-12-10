import type { Dexie, Table } from 'dexie';
import { loadDexie } from '../db/dexie';

export interface Asset {
  path: string;
  byteLength: number;
  sha256: string;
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
}
export type ContentDb = Dexie & {
  packs: Table<PackRow, [string, number]>;
  packItems: Table<ItemRow, [string, number, string]>;
  activePacks: Table<ActiveRow, string>;
};

export async function openContentDb(name = 'ot-content'): Promise<ContentDb> {
  const Dexie = await loadDexie();
  const db = new Dexie(name) as ContentDb;
  db.version(1).stores({
    packs: '[packId+version], state',
    packItems: '[packId+version+itemId], [packId+version]',
    activePacks: 'packId',
  });
  await db.open();
  return db;
}
