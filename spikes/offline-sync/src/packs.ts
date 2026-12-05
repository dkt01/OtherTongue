import type { AppDB, PackItem, PackRecord } from './db.ts';
import { sha256Hex } from './hash.ts';

/** Small JSON file. The client fetches it first. */
export interface PackManifest {
  packId: string;
  version: number; // integer, strictly increasing per packId
  byteLength: number;
  sha256: string; // of the exact pack file bytes
  itemCount: number;
}

/** The pack file (JSON). Items carry stable IDs across versions. */
export interface PackFile {
  packId: string;
  version: number;
  items: { itemId: string; kind: string; data: unknown }[];
}

export class IntegrityError extends Error {}
export class DowngradeError extends Error {}

export interface InstallOptions {
  chunkSize?: number;
  /** Test hook. Runs after each chunk transaction commits. Throw to simulate a killed tab. */
  afterChunk?: (storedCount: number) => void | Promise<void>;
  /** Test hook. Runs inside the activation transaction. Throw to force an abort. */
  beforeActivate?: () => void;
}

const now = () => new Date().toISOString();

/**
 * Install one pack version.
 *
 * Steps:
 * 1. Verify size and SHA-256 of the raw bytes. No write happens before this.
 * 2. Write items in chunks into rows marked `staging`. Readers do not see them,
 *    because readers go through the `activePacks` pointer.
 * 3. In ONE transaction: count stored items, mark the new version `ready`,
 *    mark the old version `retired`, flip the pointer.
 *
 * If the process stops at any point before step 3 commits, the old version stays
 * active and complete. `recoverPacks` removes the staging rows on the next start.
 */
export async function installPack(
  db: AppDB,
  manifest: PackManifest,
  bytes: Uint8Array,
  opts: InstallOptions = {},
): Promise<'installed' | 'already-installed'> {
  const { packId, version } = manifest;
  const active = await db.activePacks.get(packId);
  if (active && active.version === version) return 'already-installed';
  if (active && active.version > version) {
    throw new DowngradeError(`${packId}: active v${active.version}, refused v${version}`);
  }

  // 1. Integrity before any write.
  if (bytes.byteLength !== manifest.byteLength) {
    throw new IntegrityError(`${packId} v${version}: size ${bytes.byteLength} != ${manifest.byteLength}`);
  }
  const actual = await sha256Hex(bytes);
  if (actual !== manifest.sha256) {
    throw new IntegrityError(`${packId} v${version}: sha256 mismatch`);
  }
  const file = JSON.parse(new TextDecoder().decode(bytes)) as PackFile;
  if (file.packId !== packId || file.version !== version || file.items.length !== manifest.itemCount) {
    throw new IntegrityError(`${packId} v${version}: manifest and file disagree`);
  }

  // 2. Staging. Clear leftovers from an earlier interrupted attempt first.
  const key: [string, number] = [packId, version];
  await db.transaction('rw', db.packs, db.packItems, async () => {
    await db.packItems.where('[packId+version]').equals(key).delete();
    await db.packs.put({
      packId,
      version,
      sha256: manifest.sha256,
      itemCount: manifest.itemCount,
      state: 'staging',
      storedCount: 0,
      updatedAt: now(),
    });
  });

  const chunkSize = opts.chunkSize ?? 500;
  for (let i = 0; i < file.items.length; i += chunkSize) {
    const chunk: PackItem[] = file.items
      .slice(i, i + chunkSize)
      .map((it) => ({ packId, version, itemId: it.itemId, kind: it.kind, data: it.data }));
    const storedCount = i + chunk.length;
    await db.transaction('rw', db.packs, db.packItems, async () => {
      await db.packItems.bulkPut(chunk);
      await db.packs.update(key, { storedCount, updatedAt: now() });
    });
    await opts.afterChunk?.(storedCount);
  }

  // 3. Atomic activation.
  await db.transaction('rw', db.packs, db.packItems, db.activePacks, async () => {
    const rec = await db.packs.get(key);
    const stored = await db.packItems.where('[packId+version]').equals(key).count();
    if (!rec || rec.state !== 'staging' || stored !== manifest.itemCount) {
      throw new IntegrityError(`${packId} v${version}: stored ${stored}/${manifest.itemCount}, not activated`);
    }
    opts.beforeActivate?.();
    const prev = await db.activePacks.get(packId);
    if (prev) await db.packs.update([prev.packId, prev.version], { state: 'retired', updatedAt: now() });
    await db.packs.update(key, { state: 'ready', updatedAt: now() });
    await db.activePacks.put({ packId, version });
  });
  return 'installed';
}

/** Run at app start. Removes staging rows left by an interrupted install. */
export async function recoverPacks(db: AppDB): Promise<number> {
  return db.transaction('rw', db.packs, db.packItems, async () => {
    const staging = await db.packs.where('state').equals('staging').toArray();
    for (const p of staging) {
      await db.packItems.where('[packId+version]').equals([p.packId, p.version]).delete();
      await db.packs.delete([p.packId, p.version]);
    }
    return staging.length;
  });
}

/** Delete retired versions. Call only when no screen still reads an old version (e.g. at app start). */
export async function gcRetiredPacks(db: AppDB): Promise<number> {
  return db.transaction('rw', db.packs, db.packItems, async () => {
    const retired = await db.packs.where('state').equals('retired').toArray();
    for (const p of retired) {
      await db.packItems.where('[packId+version]').equals([p.packId, p.version]).delete();
      await db.packs.delete([p.packId, p.version]);
    }
    return retired.length;
  });
}

/** Read one item from the active version. One read transaction gives a consistent snapshot. */
export async function getActiveItem(db: AppDB, packId: string, itemId: string): Promise<PackItem | undefined> {
  return db.transaction('r', db.activePacks, db.packItems, async () => {
    const active = await db.activePacks.get(packId);
    if (!active) return undefined;
    return db.packItems.get([packId, active.version, itemId]);
  });
}

export async function listPacks(db: AppDB): Promise<PackRecord[]> {
  return db.packs.toArray();
}

/** Test/build helper: serialize a pack and compute its manifest. */
export async function buildPack(file: PackFile): Promise<{ manifest: PackManifest; bytes: Uint8Array }> {
  const bytes = new TextEncoder().encode(JSON.stringify(file));
  return {
    bytes,
    manifest: {
      packId: file.packId,
      version: file.version,
      byteLength: bytes.byteLength,
      sha256: await sha256Hex(bytes),
      itemCount: file.items.length,
    },
  };
}
