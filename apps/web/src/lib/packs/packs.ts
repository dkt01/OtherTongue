import {
  openContentDb,
  type ActiveRow,
  type Asset,
  type ContentDb,
  type ItemRow,
  type Manifest,
  type PackRow,
} from './db';
import { version as appVersion } from '../../../package.json';
import { supportsApp } from './version';
import { ASSETS_LIMIT, FILES_LIMIT, MANIFEST_LIMIT } from './limits';
import { APP_TRUST, SIGNATURE_BYTES, signedByListedKey, type PackTrust } from './signature';
import type { Clip } from './clip';

/** The folder of the packs on the server. */
const PACKS_BASE = '/packs/';
const PREFIX = 'ot-pack-';
const FONT_CACHE = 'ot-pack-fonts';
/** A request fails when it gets no data for this long. */
const STALL_TIMEOUT_MS = 30_000;
// A request also has a total deadline that grows with its size limit. So a response that sends a
// few bytes now and then cannot hold the pack lock without end.
const BASE_DEADLINE_MS = 60_000;
const MIN_BYTES_PER_SECOND = 1024;
/**
 * Requests for pack files that run at the same time. Each one holds one file in memory. A browser
 * opens at most 6 HTTP/1.1 connections to an origin, so this leaves room for the app.
 */
const DOWNLOAD_LIMIT = 4;
const cacheName = (id: string, version: number) => `${PREFIX}${id}-v${version}`;
const fontKey = (hash: string) => new URL(`/__ot-font/${hash}`, location.origin).href;
const isFont = (path: string) => /\.(woff2?|ttf|otf)$/i.test(path);
/** Where a pack file is cached. Fonts share one cache, keyed by hash. */
const assetSlot = (file: Asset, packCache: string, folder: URL) =>
  isFont(file.path)
    ? { cache: FONT_CACHE, key: fontKey(file.sha256) }
    : { cache: packCache, key: new URL(file.path, folder).href };
const lock = <T>(fn: () => Promise<T>) => navigator.locks.request('packs', fn);
/**
 * A build with keys treats a version that no signature check passed as not installed (ADR-0012
 * section 8, item 6). A build with no keys accepts each version.
 */
const trusted = (row: PackRow | undefined, trust: PackTrust) =>
  trust.keys.length === 0 || row?.signed === true;
const validId = (id: unknown): id is string =>
  typeof id === 'string' && /^[a-z0-9-]{1,64}$/.test(id);
const positive = (n: unknown): n is number => Number.isSafeInteger(n) && Number(n) > 0;
const hashPattern = /^[a-f0-9]{64}$/;
/**
 * The lists of a pack next to `items`. Their records are stored as items, tagged with this type.
 * The names are also the reader revision (ADR-0002, "Content packs", rule 14). So a list that you
 * add here installs the active version again on each device, with no other change.
 */
const PACK_LISTS = {
  tracks: 'track',
  units: 'unit',
  lessons: 'lesson',
  notes: 'note',
  festivals: 'festival',
} as const;
type PackLists = Partial<Record<keyof typeof PACK_LISTS, Record<string, unknown>[]>>;
const READER_LISTS = Object.keys(PACK_LISTS);
/** False if an app that stored fewer lists installed this version. */
const storesAllLists = (row: ActiveRow) => READER_LISTS.every((list) => row.lists?.includes(list));
/** The paths and hashes of a file list, in one order. */
const fileSet = (files: Asset[]) =>
  files
    .map((file) => `${file.path} ${file.sha256}`)
    .sort()
    .join('\n');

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
  /** Requests that share the link. Each one gets that many times longer. */
  shares = 1,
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
  const total = setTimeout(
    expire,
    BASE_DEADLINE_MS + ((limit * shares) / MIN_BYTES_PER_SECOND) * 1000,
  );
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
  shares?: number,
): Promise<{ bytes: Uint8Array<ArrayBuffer>; headers: Headers }> {
  const { bytes, headers } = await readBounded(url, size, shares);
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

type Slot = ReturnType<typeof assetSlot>;
/** A version whose cache can hold files that the new version also has. */
interface Source {
  row: PackRow;
  folder: URL;
}

/**
 * Put into the cache of a version every file that this device has already. A file that an earlier
 * try of this version put there stays. A file with the same SHA-256 as one of a source (the active
 * version, or another interrupted install) is copied, and so is a font that is cached already
 * (ADR-0002, "Service worker caching"). Each file passes the hash check again, one at a time.
 * A file that an earlier try stored, but that the manifest does not list, goes. The shared font
 * cache has its own rule (`cleanCaches`).
 * Returns the files that the network must give.
 */
async function copyFiles(
  files: Asset[],
  packCache: string,
  folder: URL,
  sources: Source[],
): Promise<{ file: Asset; slot: Slot }[]> {
  const local = new Map<string, Slot[]>();
  for (const { row, folder: from } of sources)
    for (const file of row.files) {
      if (isFont(file.path)) continue;
      const slot = assetSlot(file, cacheName(row.packId, row.version), from);
      local.set(file.sha256, [...(local.get(file.sha256) ?? []), slot]);
    }
  // Every version gets its own cache, also when it has no files of its own.
  const cache = await caches.open(packCache);
  const listed = new Set(files.map((file) => assetSlot(file, packCache, folder).key));
  for (const request of await cache.keys())
    if (!listed.has(request.url)) await cache.delete(request);
  // Two fonts with the same bytes have one slot, so they need one request.
  const missing = new Map<string, { file: Asset; slot: Slot }>();
  for (const file of files) {
    const slot = assetSlot(file, packCache, folder);
    if (await cachedCopy(slot, file)) continue;
    let response: Response | undefined;
    for (const source of local.get(file.sha256) ?? [])
      if ((response = await cachedCopy(source, file))) break;
    if (response) await (await caches.open(slot.cache)).put(slot.key, response);
    else missing.set(`${slot.cache} ${slot.key}`, { file, slot });
  }
  return [...missing.values()];
}

/** The device has no room. Dexie puts the browser error in `inner`. */
function isQuotaError(error: unknown): boolean {
  const { name, inner } = (error ?? {}) as { name?: string; inner?: { name?: string } };
  return name === 'QuotaExceededError' || inner?.name === 'QuotaExceededError';
}

/**
 * Download files with at most `DOWNLOAD_LIMIT` requests at a time. A request puts its file into
 * the cache before its worker takes the next one. After a failure, no new request starts. The
 * others finish first, so that nothing writes to a cache after this function ends.
 */
async function downloadFiles(queue: { file: Asset; slot: Slot }[], folder: URL): Promise<void> {
  const workers = Math.min(DOWNLOAD_LIMIT, queue.length);
  let next = 0;
  let failure: { error: unknown } | undefined;
  await Promise.all(
    Array.from({ length: workers }, async () => {
      while (!failure && next < queue.length) {
        const { file, slot } = queue[next++]!;
        try {
          const url = new URL(file.path, folder);
          const asset = await verified(url, file.byteLength, file.sha256, workers);
          await (
            await caches.open(slot.cache)
          ).put(slot.key, cacheable(asset.bytes, asset.headers));
        } catch (error) {
          // A quota error wins: it decides what stays on the device.
          if (!failure || isQuotaError(error)) failure = { error };
        }
      }
    }),
  );
  if (failure) throw failure.error;
}

/** The records of the pack file of a version, after the checks against its manifest. */
async function fetchRecords(folder: URL, manifest: Manifest): Promise<Record<string, unknown>[]> {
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
  } & PackLists;
  const lists = Object.entries(PACK_LISTS) as [keyof PackLists, string][];
  if (
    pack.packId !== manifest.packId ||
    pack.version !== manifest.version ||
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
  return records;
}

/** Write the item rows of a version in chunks of 500. */
async function putItems(
  db: ContentDb,
  [packId, version]: [string, number],
  records: Record<string, unknown>[],
  afterChunk?: () => Promise<void>,
): Promise<void> {
  for (let i = 0; i < records.length; i += 500) {
    await db.packItems.bulkPut(
      records
        .slice(i, i + 500)
        .map((data) => ({ packId, version, itemId: data.id as string, data })),
    );
    // Only a test gives `afterChunk`. A caller that runs this in a transaction must not pass it,
    // because the transaction commits early if it waits for work outside the database.
    if (afterChunk) await afterChunk();
  }
}

/**
 * Store the items of an installed version again, because an older app dropped a list (ADR-0002,
 * "Content packs", rule 14). The files are all there, so only the items change. A manifest with
 * other files waits for a new version.
 */
async function reinstallItems(
  db: ContentDb,
  row: PackRow,
  folder: URL,
  manifest: Manifest,
  signed: boolean,
): Promise<'installed' | 'already-installed'> {
  if (fileSet(manifest.files) !== fileSet(row.files)) return 'already-installed';
  const records = await fetchRecords(folder, manifest);
  const key: [string, number] = [row.packId, row.version];
  // One transaction: a failure keeps the old rows, and a reader sees one of the two sets.
  await db.transaction('rw', db.packs, db.packItems, db.activePacks, async () => {
    await db.packItems.where('[packId+version]').equals(key).delete();
    await putItems(db, key, records);
    // A build with no keys checked no signature for these rows.
    await db.packs.update(key, { signed });
    await db.activePacks.update(row.packId, { lists: READER_LISTS });
  });
  return 'installed';
}

/** Install a version under the shared lock. */
export async function installPack(
  packId: string,
  version: number,
  base = PACKS_BASE,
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
      const activeRow = active && (await db.packs.get([packId, active.version]));
      // The installed version that this build accepts. Without one, the same version installs again.
      const current = active && trusted(activeRow, trust) ? active : undefined;
      const stale = current !== undefined && !storesAllLists(current);
      if (requestedVersion !== undefined && current?.version === requestedVersion && !stale)
        return 'already-installed';
      if (requestedVersion !== undefined && requestedVersion < (active?.highestVersion ?? 0))
        throw new Error('Pack downgrade refused');
      const root = new URL(`${packId}/`, new URL(base, location.href));
      const manifestBytes = await readBounded(new URL('manifest.json', root), MANIFEST_LIMIT);
      const signed = trust.keys.length > 0;
      const manifestSha256 = signed ? await sha256Hex(manifestBytes.bytes) : undefined;
      // Verify the raw bytes before the app parses them. The signature of the last verified
      // manifest of the active version passed already, and the check costs much CPU time on a slow
      // phone, so the same bytes do not get it again. A reinstall writes new rows, so it checks the
      // signature with the current key list.
      if (signed && (stale || current?.manifestSha256 !== manifestSha256)) {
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
      if (current?.version === version) {
        // The server offers the installed version, so an interrupted newer one was withdrawn.
        await dropStaging(db, packId);
        // An install from before this field, or the same version with a new manifest.
        if (manifestSha256 !== current.manifestSha256)
          await db.activePacks.update(packId, { manifestSha256 });
        if (!stale) return 'already-installed';
        return await reinstallItems(db, activeRow!, new URL(`${version}/`, root), manifest, signed);
      }
      if (version < (active?.highestVersion ?? 0)) throw new Error('Pack downgrade refused');
      const folder = new URL(`${version}/`, root);
      const records = await fetchRecords(folder, manifest);
      const key: [string, number] = [packId, version];
      const others = (await stagingRows(db, packId)).filter((row) => row.version !== version);
      const sources = [...(activeRow ? [activeRow] : []), ...others].map((row) => ({
        row,
        folder: new URL(`${row.version}/`, root),
      }));
      try {
        await db.transaction('rw', db.packs, db.packItems, async () => {
          await db.packItems.where('[packId+version]').equals(key).delete();
          // This row can replace the active version when that one has no checked signature.
          // Readers ignore it until the final transaction sets `signed`.
          await db.packs.put({ packId, version, state: 'staging', files: manifest.files });
        });
        await putItems(db, key, records, afterChunk);
        const packCache = cacheName(packId, version);
        const missing = await copyFiles(manifest.files, packCache, folder, sources);
        // What another interrupted install had is copied now, so only this one stays.
        if (others.length > 0) await removeRows(db, others).then(() => cleanCaches(db));
        await downloadFiles(missing, folder);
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
          await db.packs.update(key, { state: 'ready', signed });
          await db.activePacks.put({
            packId,
            version,
            highestVersion: Math.max(previous?.highestVersion ?? 0, version),
            manifestSha256,
            lists: READER_LISTS,
          });
        });
      } catch (error) {
        // If this fails too, the next start tidies what stays.
        await afterFailure(db, packId, error).catch(() => {});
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
  base = PACKS_BASE,
  trust?: PackTrust,
): Promise<'installed' | 'already-installed'> {
  return install(packId, undefined, base, undefined, trust);
}

/**
 * Keep the verified files of a failed install for the next try. With no room left, remove every
 * incomplete version: its files would take space that the user data needs.
 */
async function afterFailure(db: ContentDb, packId: string, error: unknown): Promise<void> {
  if (isQuotaError(error)) await removeRows(db, await stagingRows(db));
  else await tidyStaging(db, await stagingRows(db, packId));
  await cleanCaches(db);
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

const stagingRows = async (db: ContentDb, packId?: string) =>
  (await db.packs.where('state').equals('staging').toArray()).filter(
    (row) => packId === undefined || row.packId === packId,
  );

async function dropStaging(db: ContentDb, packId: string): Promise<void> {
  const rows = await stagingRows(db, packId);
  if (rows.length === 0) return;
  await removeRows(db, rows);
  await cleanCaches(db);
}

/** True if the cache holds at least one file of an interrupted install. */
async function hasFiles(row: PackRow): Promise<boolean> {
  if ((await (await caches.open(cacheName(row.packId, row.version))).keys()).length > 0)
    return true;
  const fonts = row.files.filter((file) => isFont(file.path));
  if (fonts.length === 0) return false;
  const cache = await caches.open(FONT_CACHE);
  for (const font of fonts) if (await cache.match(fontKey(font.sha256))) return true;
  return false;
}

/**
 * Keep an interrupted install only if the next try can use its files: its version is not older than
 * each installed one, and it cached a file. An equal version is the signed install of a version
 * that had no signature check. Its items go, because the next try writes them again.
 * The caller removes the orphan caches after this.
 */
async function tidyStaging(db: ContentDb, rows: PackRow[]): Promise<void> {
  for (const row of rows) {
    const highest = (await db.activePacks.get(row.packId))?.highestVersion ?? 0;
    if (row.version >= highest && (await hasFiles(row)))
      await db.packItems.where('[packId+version]').equals([row.packId, row.version]).delete();
    else await removeRows(db, [row]);
  }
}

async function recover(db: ContentDb): Promise<void> {
  await tidyStaging(db, await stagingRows(db));
  await cleanCaches(db);
}

async function cleanup(db: ContentDb): Promise<void> {
  await removeRows(db, await db.packs.where('state').equals('retired').toArray());
  await cleanCaches(db);
}

async function withDb(task: (db: ContentDb) => Promise<void>): Promise<void> {
  const db = await openContentDb();
  try {
    await task(db);
  } finally {
    db.close();
  }
}

/** Only tests call this. The app runs the same work in `initializePacks`. */
export async function recoverPacks(): Promise<void> {
  await lock(() => withDb(recover));
}

/**
 * Only tests call this. The app runs the same work in `initializePacks`. Call only when no screen
 * holds a retired version.
 */
export async function cleanupPacks(): Promise<void> {
  await lock(() => withDb(cleanup));
}

/**
 * Run at startup while no production screen retains a pack version. It does not wait for the lock:
 * another tab can hold it for a whole download, and this tab must read the installed pack now.
 * Then it does nothing, and a later start does the work.
 */
export async function initializePacks(): Promise<void> {
  await navigator.locks.request('packs', { ifAvailable: true }, async (held) => {
    if (!held) return;
    await withDb(async (db) => {
      await recover(db);
      await cleanup(db);
    });
  });
}

/** The version of the installed pack, or undefined if none is installed. */
export async function readActiveVersion(
  packId: string,
  trust: PackTrust = APP_TRUST,
): Promise<number | undefined> {
  const db = await openContentDb();
  try {
    const active = await db.activePacks.get(packId);
    if (!active || !trusted(await db.packs.get([packId, active.version]), trust)) return undefined;
    return active.version;
  } finally {
    db.close();
  }
}

/**
 * A name for the rows of the installed pack: the version, with the reader revision of its
 * installer. Undefined if none is installed. The rows of one version can change once, when a newer
 * app installs it again, and the name then changes too (ADR-0002, "Content packs", rule 14). So a
 * reader that keeps rows in memory keeps them by this name, not by the version.
 */
export async function readActiveRevision(
  packId: string,
  trust: PackTrust = APP_TRUST,
): Promise<string | undefined> {
  const db = await openContentDb();
  try {
    const active = await db.activePacks.get(packId);
    if (!active || !trusted(await db.packs.get([packId, active.version]), trust)) return undefined;
    return `${active.version} ${[...(active.lists ?? [])].sort().join()}`;
  } finally {
    db.close();
  }
}

/**
 * The bytes of a lesson font of the installed version, from the shared font cache. Undefined if the
 * version does not list the font, or if the cache has no copy with the right hash. It needs no
 * network.
 */
export async function readPackFont(
  packId: string,
  id: string,
  trust: PackTrust = APP_TRUST,
): Promise<ArrayBuffer | undefined> {
  const db = await openContentDb();
  try {
    const active = await db.activePacks.get(packId);
    const row = active && (await db.packs.get([packId, active.version]));
    if (!row || !trusted(row, trust)) return undefined;
    const file = row.files.find(({ path }) => path === `fonts/${id}/${id}.woff2`);
    if (!file) return undefined;
    const copy = await cachedCopy({ cache: FONT_CACHE, key: fontKey(file.sha256) }, file);
    return await copy?.arrayBuffer();
  } finally {
    db.close();
  }
}

/**
 * Gives an item, or a form, a `clip` if the version lists the file that its `audio` field names.
 * The URL holds the version, so it names one file for all time.
 */
function addClip(record: Record<string, unknown>, folder: string, files: Map<string, Asset>): void {
  const file = typeof record.audio === 'string' ? files.get(record.audio) : undefined;
  if (file)
    record.clip = {
      url: folder + file.path,
      synthetic: file.synthetic !== false,
    } satisfies Clip;
  if (Array.isArray(record.forms))
    for (const form of record.forms as Record<string, unknown>[]) addClip(form, folder, files);
}

/** The most item rows that one request of `readActivePack` gives. */
export const READ_PART = 150;

/**
 * The item rows of one version, in the order of their IDs. In parts: the browser unpacks the rows
 * of one request in one task, and a task of the whole pack blocks a slow phone.
 */
async function readRows(db: ContentDb, [packId, version]: [string, number]): Promise<ItemRow[]> {
  const rows: ItemRow[] = [];
  let part: ItemRow[];
  do {
    part = await db.packItems
      .where('[packId+version+itemId]')
      // An item ID is ASCII (`validId`), so it sorts before U+FFFF.
      .between([packId, version, rows.at(-1)?.itemId ?? ''], [packId, version, '\uffff'], false)
      .limit(READ_PART)
      .toArray();
    rows.push(...part);
  } while (part.length === READ_PART);
  return rows;
}

/**
 * A single transaction pins the pointer and all items to one snapshot. An item or a form with a
 * clip in the pack has a `clip` field (`Clip`).
 */
export async function readActivePack(
  packId: string,
  trust: PackTrust = APP_TRUST,
): Promise<Record<string, unknown>[] | undefined> {
  const db = await openContentDb();
  try {
    return await db.transaction('r', db.activePacks, db.packs, db.packItems, async () => {
      const active = await db.activePacks.get(packId);
      if (!active) return undefined;
      const key: [string, number] = [packId, active.version];
      const row = await db.packs.get(key);
      if (!trusted(row, trust)) return undefined;
      const files = new Map(row?.files.map((file) => [file.path, file]));
      const folder = `${PACKS_BASE}${packId}/${active.version}/`;
      const rows = await readRows(db, key);
      return rows.map(({ data }) => {
        addClip(data, folder, files);
        return data;
      });
    });
  } finally {
    db.close();
  }
}
