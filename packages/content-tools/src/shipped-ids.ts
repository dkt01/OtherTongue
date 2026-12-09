import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

export interface ShippedId {
  id: string;
  first_pack: { packId: string; version: number };
}

export const SHIPPED_FILE = 'shipped-ids.json';

export function readShippedIds(root: string): ShippedId[] {
  const path = join(root, SHIPPED_FILE);
  if (!existsSync(path)) return [];
  let data: unknown;
  try {
    data = JSON.parse(readFileSync(path, 'utf8'));
  } catch (e) {
    throw new Error(`invalid JSON: ${(e as Error).message}`, { cause: e });
  }
  if (!Array.isArray(data)) throw new Error('must be an array');
  const seen = new Set<string>();
  for (const item of data) {
    if (
      !item ||
      typeof item !== 'object' ||
      Array.isArray(item) ||
      Object.keys(item).sort().join(',') !== 'first_pack,id' ||
      typeof item.id !== 'string' ||
      !/^[a-z0-9-]{1,64}$/.test(item.id) ||
      !item.first_pack ||
      typeof item.first_pack !== 'object' ||
      Array.isArray(item.first_pack) ||
      Object.keys(item.first_pack).sort().join(',') !== 'packId,version' ||
      typeof item.first_pack.packId !== 'string' ||
      !/^[a-z]{2,3}-core$/.test(item.first_pack.packId) ||
      !Number.isSafeInteger(item.first_pack.version) ||
      item.first_pack.version < 1
    ) {
      throw new Error('each entry needs an ID and first_pack with a packId and positive version');
    }
    if (seen.has(item.id)) throw new Error(`duplicate ID "${item.id}"`);
    seen.add(item.id);
  }
  return data as ShippedId[];
}

export function writeShippedIds(root: string, ids: ShippedId[]): void {
  const sorted = [...ids].sort((a, b) => (a.id < b.id ? -1 : a.id > b.id ? 1 : 0));
  writeFileSync(join(root, SHIPPED_FILE), `${JSON.stringify(sorted, null, 2)}\n`);
}
