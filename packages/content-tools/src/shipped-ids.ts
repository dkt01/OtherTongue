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
  return parseShippedIds(data);
}

const isRecord = (x: unknown): x is Record<string, unknown> =>
  !!x && typeof x === 'object' && !Array.isArray(x);
const hasKeys = (x: Record<string, unknown>, keys: string) =>
  Object.keys(x).sort().join(',') === keys;

/** True if `x` is `{ packId, version }` with a pack ID like `te-core` and a positive integer. */
function isFirstPack(x: unknown): boolean {
  return (
    isRecord(x) &&
    hasKeys(x, 'packId,version') &&
    typeof x.packId === 'string' &&
    /^[a-z]{2,3}-core$/.test(x.packId) &&
    Number.isSafeInteger(x.version) &&
    (x.version as number) >= 1
  );
}

/** True if `x` is `{ id, first_pack }` with a valid ID and first pack. */
function isShippedEntry(x: unknown): x is ShippedId {
  return (
    isRecord(x) &&
    hasKeys(x, 'first_pack,id') &&
    typeof x.id === 'string' &&
    /^[a-z0-9-]{1,64}$/.test(x.id) &&
    isFirstPack(x.first_pack)
  );
}

/** Check parsed JSON for the shipped ID file. Throws on a wrong shape or a duplicate ID. */
export function parseShippedIds(data: unknown): ShippedId[] {
  if (!Array.isArray(data)) throw new Error('must be an array');
  const seen = new Set<string>();
  for (const item of data) {
    if (!isShippedEntry(item)) {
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
