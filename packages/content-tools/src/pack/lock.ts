/**
 * `content/pack-version.json`: the version of each pack and the hash of what that version ships.
 * The build refuses contents that the file does not record, so a change needs a new number.
 */
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { PackError } from './build.ts';

export const LOCK_FILE = 'pack-version.json';

export interface LockEntry {
  version: number;
  sha256: string;
  alphaSha256?: string;
}
export type Lock = Record<string, LockEntry>;

export function readLock(root: string): Lock {
  const path = join(root, LOCK_FILE);
  if (!existsSync(path)) return {};
  let data: unknown;
  try {
    data = JSON.parse(readFileSync(path, 'utf8'));
  } catch (e) {
    throw new PackError(`${LOCK_FILE} is not valid JSON: ${(e as Error).message}`);
  }
  return parseLock(data);
}

/** Check the shape of parsed lock data. */
export function parseLock(data: unknown): Lock {
  if (typeof data !== 'object' || data === null || Array.isArray(data)) {
    throw new PackError(`${LOCK_FILE} must be an object with one entry for each pack ID`);
  }
  for (const [packId, entry] of Object.entries(data)) {
    const { version, sha256, alphaSha256 } = (entry ?? {}) as Partial<LockEntry>;
    if (!Number.isSafeInteger(version) || (version as number) < 1) {
      throw new PackError(`${LOCK_FILE}: ${packId}.version must be a positive integer`);
    }
    if (typeof sha256 !== 'string' || !/^[a-f0-9]{64}$/.test(sha256)) {
      throw new PackError(`${LOCK_FILE}: ${packId}.sha256 must be 64 hex characters`);
    }
    if (
      alphaSha256 !== undefined &&
      (typeof alphaSha256 !== 'string' || !/^[a-f0-9]{64}$/.test(alphaSha256))
    ) {
      throw new PackError(`${LOCK_FILE}: ${packId}.alphaSha256 must be 64 hex characters`);
    }
  }
  return data as Lock;
}

/** Entries of packs that no longer exist stay, so that a number is never used again. */
export function writeLock(root: string, lock: Lock): void {
  const sorted = Object.fromEntries(Object.entries(lock).sort(([a], [b]) => (a < b ? -1 : 1)));
  writeFileSync(join(root, LOCK_FILE), `${JSON.stringify(sorted, null, 2)}\n`);
}

/** The reason why a pack does not agree with the lock, or null if it does. */
export function lockProblem(
  entry: LockEntry | undefined,
  packId: string,
  contentSha256: string,
  alphaSha256: string,
): string | null {
  if (entry === undefined) return `${LOCK_FILE} has no entry for pack "${packId}"`;
  if (entry.sha256 !== contentSha256 || entry.alphaSha256 !== alphaSha256) {
    return `the contents of pack "${packId}" changed since version ${entry.version}`;
  }
  return null;
}
