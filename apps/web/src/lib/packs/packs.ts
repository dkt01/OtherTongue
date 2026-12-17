import { openContentDb, type Asset, type ContentDb, type Manifest, type PackRow } from './db';
import { version as appVersion } from '../../../package.json';
import { supportsApp } from './version';
import { ASSETS_LIMIT, FILES_LIMIT, MANIFEST_LIMIT } from './limits';
import { APP_TRUST, SIGNATURE_BYTES, signedByListedKey, type PackTrust } from './signature';

const PREFIX = 'ot-pack-';
const FONT_CACHE = 'ot-pack-fonts';
/** A request fails when it gets no data for this long. */
const STALL_TIMEOUT_MS = 30_000;
// A request also has a total deadline that grows with its size limit. So a response that sends a
// few bytes now and then cannot hold the pack lock without end.
const BASE_DEADLINE_MS = 60_000;
const MIN_BYTES_PER_SECOND = 1024;
const cacheName = (id: string, version: number) => `${PREFIX}${id}-v${version}`;
const fontKey = (hash: string) => new URL(`/__ot-font/${hash}`, location.origin).href;
const isFont = (path: string) => /\.(woff2?|ttf|otf)$/i.test(path);
/** Where a pack file is cached. Fonts share one cache, keyed by hash. */
const assetSlot = (file: Asset, packCache: string, folder: URL) =>
  isFont(file.path)
    ? { cache: FONT_CACHE, key: fontKey(file.sha256) }
    : { cache: packCache, key: new URL(file.path, folder).href };
const lock = <T>(fn: () => Promise<T>) => navigator.locks.request('packs', fn);
const validId = (id: unknown): id is string =>
  typeof id === 'string' && /^[a-z0-9-]{1,64}$/.test(id);
const positive = (n: unknown): n is number => Number.isSafeInteger(n) && Number(n) > 0;
const hashPattern = /^[a-f0-9]{64}$/;
/** The lists of a pack next to `items`. Their records are stored as items, tagged with this type. */
const COURSE_LISTS = { tracks: 'track', units: 'unit', lessons: 'lesson', notes: 'note' } as const;
type CourseLists = Partial<Record<keyof typeof COURSE_LISTS, Record<string, unknown>[]>>;

/** A relative path inside the version folder. The file name must not start with a dot. */
function safePath(path: string): boolean {
  const segments = path.split('/');
  return (
    path !== 'pack.json' &&
    segments.every((s) => /^[a-zA-Z0-9._-]+$/.test(s) && s !== '.' && s !== '..') &&
    !segments.at(-1)!.startsWith('.')
  );
}

function validAsset(a: Asset): boolean {
  return (
    typeof a.path === 'string' &&
    safePath(a.path) &&
    Number.isSafeInteger(a.byteLength) &&
    a.byteLength >= 0 &&
    hashPattern.test(a.sha256)
  );
}

function validateManifest(m: Manifest, packId: string, version: number): void {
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
    !supportsApp(m.minAppVersion, appVersion) ||
    !Array.isArray(m.files) ||
    m.files.length > FILES_LIMIT ||
    !m.files.every(validAsset) ||
    m.files.reduce((total, file) => total + file.byteLength, 0) > ASSETS_LIMIT ||
    new Set(m.files.map((f) => f.path)).size !== m.files.length
  )
    throw new Error('Invalid or incompatible pack manifest');
}

async function readBounded(
  url: URL,
  limit: number,
): Promise<{ bytes: Uint8Array<ArrayBuffer>; headers: Headers }> {
  if (url.origin !== location.origin) throw new Error('Pack URL must be same-origin');
  const controller = new AbortController();
  let reader: ReadableStreamDefaultReader<Uint8Array> | undefined;
  let expire = () => {};
  const deadline = new Promise<never>((_, reject) => {
    expire = () => {
      controller.abort();
      void reader?.cancel().catch(() => {});
      reject(new Error('Pack fetch timed out'));
    };
  });
  const total = setTimeout(expire, BASE_DEADLINE_MS + (limit / MIN_BYTES_PER_SECOND) * 1000);
  let stall = setTimeout(expire, STALL_TIMEOUT_MS);
  const progress = () => {
    clearTimeout(stall);
    stall = setTimeout(expire, STALL_TIMEOUT_MS);
  };
  try {
    return await Promise.race([
      deadline,
      (async () => {
        const response = await fetch(url, {
          cache: 'no-store',
          redirect: 'error',
          signal: controller.signal,
        });
        if (!response.ok) throw new Error(`Pack fetch failed: ${response.status}`);
        if (
          response.redirected ||
          (response.url && new URL(response.url).origin !== location.origin)
        )
          throw new Error('Pack redirect refused');
        progress();
        reader = response.body?.getReader();
        const chunks: Uint8Array[] = [];
        let length = 0;
        if (reader) {
          for (;;) {
            const result = await reader.read();
            if (result.done) break;
            if (result.value.byteLength > 0) progress();
            length += result.value.byteLength;
            if (length > limit) {
              controller.abort();
              void reader.cancel().catch(() => {});
              throw new Error('Pack size mismatch');
            }
            chunks.push(result.value);
          }
        }
        const bytes = new Uint8Array(length);
        let offset = 0;
        for (const chunk of chunks) {
          bytes.set(chunk, offset);
          offset += chunk.byteLength;
        }
        return { bytes, headers: response.headers };
      })(),
    ]);
  } finally {
    clearTimeout(total);
    clearTimeout(stall);
  }
}

async function sha256Hex(bytes: Uint8Array<ArrayBuffer>): Promise<string> {
  const digest = await crypto.subtle.digest('SHA-256', bytes);
  return Array.from(new Uint8Array(digest), (b) => b.toString(16).padStart(2, '0')).join('');
}

async function verified(
  url: URL,
  size: number,
  hash: string,
): Promise<{ bytes: Uint8Array<ArrayBuffer>; headers: Headers }> {
  const { bytes, headers } = await readBounded(url, size);
  if (bytes.byteLength !== size) throw new Error('Pack size mismatch');
  if ((await sha256Hex(bytes)) !== hash) throw new Error('Pack hash mismatch');
  return { bytes, headers };
}

/**
 * The response to cache. The other server headers describe the transfer, not these decoded
 * bytes: `Content-Encoding` and `Content-Length` would be wrong.
 */
function cacheable(bytes: Uint8Array<ArrayBuffer>, served: Headers): Response {
  const headers = new Headers({ 'Content-Length': String(bytes.byteLength) });
  const type = served.get('Content-Type');
  if (type) headers.set('Content-Type', type);
  return new Response(bytes, { headers });
}

/**
 * The response to cache for a file that this device already has. `undefined` if the slot does not
 * hold it, or if the cached bytes do not match: the installer then downloads the file.
 */
async function cachedCopy(
  slot: { cache: string; key: string },
  file: Asset,
): Promise<Response | undefined> {
  try {
    const hit = await (await caches.open(slot.cache)).match(slot.key);
    if (!hit) return undefined;
    const bytes = new Uint8Array(await hit.arrayBuffer());
    if (bytes.byteLength !== file.byteLength || (await sha256Hex(bytes)) !== file.sha256)
      return undefined;
    return cacheable(bytes, hit.headers);
  } catch {
    return undefined;
  }
}

/**
 * Put every file of a version into its cache, one at a time, so that only one file is in memory.
 * A file with the same SHA-256 as one of the active version (or a font that is cached already)
 * comes from the cache, not from the network (ADR-0002, "Service worker caching").
 */
async function cacheFiles(
  files: Asset[],
  packCache: string,
  folder: URL,
  old: { row: PackRow; folder: URL } | undefined,
): Promise<void> {
  const oldByHash = new Map(old?.row.files.map((file) => [file.sha256, file]));
  // Every version gets its own cache, also when it has no files of its own.
  await caches.open(packCache);
  for (const file of files) {
    const slot = assetSlot(file, packCache, folder);
    const same = oldByHash.get(file.sha256);
    const source = isFont(file.path)
      ? slot
      : old && same && assetSlot(same, cacheName(old.row.packId, old.row.version), old.folder);
    let response = source && (await cachedCopy(source, file));
    if (!response) {
      const asset = await verified(new URL(file.path, folder), file.byteLength, file.sha256);
      response = cacheable(asset.bytes, asset.headers);
    }
    await (await caches.open(slot.cache)).put(slot.key, response);
  }
}

/** Install a version under the shared lock. */
export async function installPack(
  packId: string,
  version: number,
  base = '/packs/',
  afterChunk?: () => Promise<void>,
  trust?: PackTrust,
): Promise<'installed' | 'already-installed'> {
  return install(packId, version, base, afterChunk, trust);
}

async function install(
  packId: string,
  requestedVersion: number | undefined,
  base: string,
  afterChunk?: () => Promise<void>,
  trust: PackTrust = APP_TRUST,
): Promise<'installed' | 'already-installed'> {
  return lock(async () => {
    const db = await openContentDb();
    try {
      const active = await db.activePacks.get(packId);
      if (!validId(packId) || (requestedVersion !== undefined && !positive(requestedVersion)))
        throw new Error('Invalid pack identity');
      if (requestedVersion !== undefined && active?.version === requestedVersion)
        return 'already-installed';
      if (requestedVersion !== undefined && requestedVersion < (active?.highestVersion ?? 0))
        throw new Error('Pack downgrade refused');
      const root = new URL(`${packId}/`, new URL(base, location.href));
      const manifestBytes = await readBounded(new URL('manifest.json', root), MANIFEST_LIMIT);
      // Verify the raw bytes before the app parses them.
      if (trust.keys.length > 0) {
        const signature = await readBounded(new URL('manifest.sig', root), SIGNATURE_BYTES);
        if (!signedByListedKey(manifestBytes.bytes, signature.bytes, trust.keys))
          throw new Error('Pack signature refused');
      }
      const manifest = JSON.parse(
        new TextDecoder('utf-8', { fatal: true }).decode(manifestBytes.bytes),
      ) as Manifest;
      const version = requestedVersion ?? manifest.version;
      validateManifest(manifest, packId, version);
      if (version < (trust.minVersions[packId] ?? 0))
        throw new Error('Pack is older than this app accepts');
      if (active?.version === version) return 'already-installed';
      if (version < (active?.highestVersion ?? 0)) throw new Error('Pack downgrade refused');
      const folder = new URL(`${version}/`, root);
      const { bytes } = await verified(
        new URL('pack.json', folder),
        manifest.byteLength,
        manifest.sha256,
      );
      const pack = JSON.parse(new TextDecoder('utf-8', { fatal: true }).decode(bytes)) as {
        packId: string;
        version: number;
        schemaVersion: number;
        items: Record<string, unknown>[];
      } & CourseLists;
      const lists = Object.entries(COURSE_LISTS) as [keyof CourseLists, string][];
      if (
        pack.packId !== packId ||
        pack.version !== version ||
        pack.schemaVersion !== manifest.schemaVersion ||
        !Array.isArray(pack.items) ||
        pack.items.length !== manifest.itemCount ||
        !lists.every(([list]) => pack[list] === undefined || Array.isArray(pack[list]))
      )
        throw new Error('Pack content disagrees with manifest');
      const records: Record<string, unknown>[] = [
        ...pack.items,
        // A `null` entry stays `null`, so that the ID check below refuses the pack.
        ...lists.flatMap(([list, type]) => (pack[list] ?? []).map((r) => r && { ...r, type })),
      ];
      // One key space for all records, so a repeated ID would overwrite a row.
      if (
        !records.every((record) => record && validId(record.id)) ||
        new Set(records.map((record) => record.id)).size !== records.length
      )
        throw new Error('Pack content disagrees with manifest');
      const key: [string, number] = [packId, version];
      const oldRow = active && (await db.packs.get([packId, active.version]));
      const old = oldRow && { row: oldRow, folder: new URL(`${oldRow.version}/`, root) };
      try {
        await db.transaction('rw', db.packs, db.packItems, async () => {
          await db.packItems.where('[packId+version]').equals(key).delete();
          await db.packs.put({ packId, version, state: 'staging', files: manifest.files });
        });
        for (let i = 0; i < records.length; i += 500) {
          await db.packItems.bulkPut(
            records
              .slice(i, i + 500)
              .map((data) => ({ packId, version, itemId: data.id as string, data })),
          );
          await afterChunk?.();
        }
        const packCache = cacheName(packId, version);
        await cacheFiles(manifest.files, packCache, folder, old);
        for (const file of manifest.files) {
          const slot = assetSlot(file, packCache, folder);
          if (!(await (await caches.open(slot.cache)).match(slot.key)))
            throw new Error('Pack file missing from cache');
        }
        await db.transaction('rw', db.packs, db.packItems, db.activePacks, async () => {
          if (
            (await db.packs.get(key))?.state !== 'staging' ||
            (await db.packItems.where('[packId+version]').equals(key).count()) !== records.length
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
      } catch (error) {
        // Remove what this try wrote, so that it takes no space. If this fails too, the next
        // start does it (`recoverPacks`).
        await removeRows(db, [{ packId, version }])
          .then(() => cleanCaches(db))
          .catch(() => {});
        throw error;
      }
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
  trust?: PackTrust,
): Promise<'installed' | 'already-installed'> {
  return install(packId, undefined, base, undefined, trust);
}

async function removeRows(
  db: ContentDb,
  rows: Pick<PackRow, 'packId' | 'version'>[],
): Promise<void> {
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

/** Run at startup while no production screen retains a pack version. */
export async function initializePacks(): Promise<void> {
  await recoverPacks();
  await cleanupPacks();
}

/** The version of the installed pack, or undefined if none is installed. */
export async function readActiveVersion(packId: string): Promise<number | undefined> {
  const db = await openContentDb();
  try {
    return (await db.activePacks.get(packId))?.version;
  } finally {
    db.close();
  }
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
