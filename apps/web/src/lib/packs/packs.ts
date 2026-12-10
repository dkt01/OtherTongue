import { openContentDb, type Asset, type ContentDb, type Manifest, type PackRow } from './db';

const PREFIX = 'ot-pack-';
const FONT_CACHE = 'ot-pack-fonts';
const APP_VERSION = [0, 1, 0];
const cacheName = (id: string, version: number) => `${PREFIX}${id}-v${version}`;
const fontKey = (hash: string) => new URL(`/__ot-font/${hash}`, location.origin).href;
const isFont = (path: string) => /\.(woff2?|ttf|otf)$/i.test(path);
const lock = <T>(fn: () => Promise<T>) => navigator.locks.request('packs', fn);
const validId = (id: unknown): id is string =>
  typeof id === 'string' && /^[a-z0-9-]{1,64}$/.test(id);
const positive = (n: unknown): n is number => Number.isSafeInteger(n) && Number(n) > 0;
const hashPattern = /^[a-f0-9]{64}$/;

function validAsset(a: Asset): boolean {
  return (
    typeof a.path === 'string' &&
    /^(?!\/)(?!.*(?:^|\/)\.\.?\/(?:|.*))([a-zA-Z0-9._-]+\/)*[a-zA-Z0-9_-][a-zA-Z0-9._-]*$/.test(
      a.path,
    ) &&
    a.path !== 'pack.json' &&
    Number.isSafeInteger(a.byteLength) &&
    a.byteLength >= 0 &&
    hashPattern.test(a.sha256)
  );
}

function validateManifest(m: Manifest, packId: string, version: number): void {
  const v =
    typeof m.minAppVersion === 'string' &&
    /^(0|[1-9]\d*)\.(0|[1-9]\d*)\.(0|[1-9]\d*)$/.test(m.minAppVersion)
      ? m.minAppVersion.split('.').map(Number)
      : [];
  const supported =
    v.length === 3 &&
    v.every(Number.isSafeInteger) &&
    (v[0]! < APP_VERSION[0]! ||
      (v[0] === APP_VERSION[0] &&
        (v[1]! < APP_VERSION[1]! || (v[1] === APP_VERSION[1] && v[2]! <= APP_VERSION[2]!))));
  if (
    m.packId !== packId ||
    m.version !== version ||
    !validId(packId) ||
    !positive(version) ||
    !Number.isSafeInteger(m.byteLength) ||
    m.byteLength < 0 ||
    m.byteLength >= 2 * 1024 * 1024 ||
    !hashPattern.test(m.sha256) ||
    !Number.isSafeInteger(m.itemCount) ||
    m.itemCount < 0 ||
    m.schemaVersion !== 1 ||
    !supported ||
    !Array.isArray(m.files) ||
    !m.files.every(validAsset) ||
    new Set(m.files.map((f) => f.path)).size !== m.files.length
  )
    throw new Error('Invalid or incompatible pack manifest');
}

async function verified(
  response: Response,
  size: number,
  hash: string,
): Promise<Uint8Array<ArrayBuffer>> {
  if (!response.ok) throw new Error(`Pack fetch failed: ${response.status}`);
  const bytes = new Uint8Array(await response.arrayBuffer());
  if (bytes.byteLength !== size) throw new Error('Pack size mismatch');
  const digest = await crypto.subtle.digest('SHA-256', bytes);
  const actual = Array.from(new Uint8Array(digest), (b) => b.toString(16).padStart(2, '0')).join(
    '',
  );
  if (actual !== hash) throw new Error('Pack hash mismatch');
  return bytes;
}

/** Install a version under the shared lock. Signatures are added in Alpha 1. */
export async function installPack(
  packId: string,
  version: number,
  base = '/packs/',
  afterChunk?: () => Promise<void>,
): Promise<'installed' | 'already-installed'> {
  return lock(async () => {
    const db = await openContentDb();
    try {
      const active = await db.activePacks.get(packId);
      if (active?.version === version) return 'already-installed';
      if (version < (active?.highestVersion ?? 0)) throw new Error('Pack downgrade refused');
      if (!validId(packId) || !positive(version)) throw new Error('Invalid pack identity');
      const root = new URL(`${packId}/`, new URL(base, location.href));
      const manifestResponse = await fetch(new URL('manifest.json', root), { cache: 'no-store' });
      if (!manifestResponse.ok) throw new Error('Pack manifest fetch failed');
      const manifest = (await manifestResponse.json()) as Manifest;
      validateManifest(manifest, packId, version);
      const folder = new URL(`${version}/`, root);
      const bytes = await verified(
        await fetch(new URL('pack.json', folder), { cache: 'no-store' }),
        manifest.byteLength,
        manifest.sha256,
      );
      const pack = JSON.parse(new TextDecoder('utf-8', { fatal: true }).decode(bytes)) as {
        packId: string;
        version: number;
        schemaVersion: number;
        items: Record<string, unknown>[];
      };
      if (
        pack.packId !== packId ||
        pack.version !== version ||
        pack.schemaVersion !== manifest.schemaVersion ||
        !Array.isArray(pack.items) ||
        pack.items.length !== manifest.itemCount ||
        !pack.items.every((item) => item && validId(item.id)) ||
        new Set(pack.items.map((item) => item.id)).size !== pack.items.length
      )
        throw new Error('Pack content disagrees with manifest');
      // Check every byte before changing IndexedDB or Cache Storage. A bad later
      // asset must not leave earlier assets or staging rows behind.
      const assets: { file: Asset; url: string; response: Response }[] = [];
      for (const file of manifest.files) {
        const url = new URL(file.path, folder).href;
        const response = await fetch(url, { cache: 'no-store' });
        await verified(response.clone(), file.byteLength, file.sha256);
        assets.push({ file, url, response });
      }
      const key: [string, number] = [packId, version];
      await db.transaction('rw', db.packs, db.packItems, async () => {
        await db.packItems.where('[packId+version]').equals(key).delete();
        await db.packs.put({ packId, version, state: 'staging', files: manifest.files });
      });
      for (let i = 0; i < pack.items.length; i += 500) {
        await db.packItems.bulkPut(
          pack.items
            .slice(i, i + 500)
            .map((data) => ({ packId, version, itemId: data.id as string, data })),
        );
        await afterChunk?.();
      }
      const cache = await caches.open(cacheName(packId, version));
      for (const { file, url, response } of assets) {
        const target = isFont(file.path) ? await caches.open(FONT_CACHE) : cache;
        await target.put(isFont(file.path) ? fontKey(file.sha256) : url, response);
      }
      for (const file of manifest.files) {
        const target = isFont(file.path) ? await caches.open(FONT_CACHE) : cache;
        if (
          !(await target.match(
            isFont(file.path) ? fontKey(file.sha256) : new URL(file.path, folder).href,
          ))
        )
          throw new Error('Pack file missing from cache');
      }
      await db.transaction('rw', db.packs, db.packItems, db.activePacks, async () => {
        if (
          (await db.packs.get(key))?.state !== 'staging' ||
          (await db.packItems.where('[packId+version]').equals(key).count()) !== manifest.itemCount
        )
          throw new Error('Staged pack incomplete');
        const previous = await db.activePacks.get(packId);
        if (previous) await db.packs.update([packId, previous.version], { state: 'retired' });
        await db.packs.update(key, { state: 'ready' });
        await db.activePacks.put({
          packId,
          version,
          highestVersion: Math.max(previous?.highestVersion ?? 0, version),
        });
      });
      return 'installed';
    } finally {
      db.close();
    }
  });
}

/** Look up the current release, then install it with the normal version checks. */
export async function installLatestPack(
  packId: string,
  base = '/packs/',
): Promise<'installed' | 'already-installed'> {
  if (!validId(packId)) throw new Error('Invalid pack identity');
  const root = new URL(`${packId}/`, new URL(base, location.href));
  const response = await fetch(new URL('manifest.json', root), { cache: 'no-store' });
  if (!response.ok) throw new Error('Pack manifest fetch failed');
  const manifest = (await response.json()) as Manifest;
  if (!positive(manifest.version)) throw new Error('Invalid pack version');
  return installPack(packId, manifest.version, base);
}

async function removeRows(db: ContentDb, rows: PackRow[]): Promise<void> {
  await db.transaction('rw', db.packs, db.packItems, async () => {
    for (const row of rows) {
      await db.packItems.where('[packId+version]').equals([row.packId, row.version]).delete();
      await db.packs.delete([row.packId, row.version]);
    }
  });
}

async function cleanCaches(db: ContentDb): Promise<void> {
  const rows = await db.packs.toArray();
  const keep = new Set(rows.map((row) => cacheName(row.packId, row.version)));
  for (const name of await caches.keys())
    if (name.startsWith(PREFIX) && name !== FONT_CACHE && !keep.has(name))
      await caches.delete(name);
  if ((await caches.keys()).includes(FONT_CACHE)) {
    const fonts = await caches.open(FONT_CACHE);
    const hashes = new Set(
      rows.flatMap((r) => r.files.filter((f) => isFont(f.path)).map((f) => fontKey(f.sha256))),
    );
    for (const request of await fonts.keys())
      if (!hashes.has(request.url)) await fonts.delete(request);
  }
}

export async function recoverPacks(): Promise<void> {
  await lock(async () => {
    const db = await openContentDb();
    try {
      await removeRows(db, await db.packs.where('state').equals('staging').toArray());
      await cleanCaches(db);
    } finally {
      db.close();
    }
  });
}

/** Call only when no screen holds a retired version. */
export async function cleanupPacks(): Promise<void> {
  await lock(async () => {
    const db = await openContentDb();
    try {
      await removeRows(db, await db.packs.where('state').equals('retired').toArray());
      await cleanCaches(db);
    } finally {
      db.close();
    }
  });
}

/** A single transaction pins the pointer and all items to one snapshot. */
export async function readActivePack(
  packId: string,
): Promise<Record<string, unknown>[] | undefined> {
  const db = await openContentDb();
  try {
    return await db.transaction('r', db.activePacks, db.packItems, async () => {
      const active = await db.activePacks.get(packId);
      return active
        ? (
            await db.packItems.where('[packId+version]').equals([packId, active.version]).toArray()
          ).map((row) => row.data)
        : undefined;
    });
  } finally {
    db.close();
  }
}
