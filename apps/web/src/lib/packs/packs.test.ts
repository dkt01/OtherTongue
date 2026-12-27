import 'fake-indexeddb/auto';
import { generateKeyPairSync, sign, type KeyObject } from 'node:crypto';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { version as appVersion } from '../../../package.json';
import { openContentDb } from './db';
import { ASSETS_LIMIT, FILES_LIMIT, MANIFEST_LIMIT } from './limits';
import {
  cleanupPacks,
  initializePacks,
  installLatestPack,
  installPack,
  readActivePack,
  readActiveRevision,
  readActiveVersion,
  READ_PART,
  readPackFont,
  recoverPacks,
} from './packs';

const store = new Map<string, Map<string, Response>>();
const cacheApi = {
  keys: async () => [...store.keys()],
  delete: async (name: string) => store.delete(name),
  open: async (name: string) => {
    if (!store.has(name)) store.set(name, new Map());
    const entries = store.get(name)!;
    return {
      put: async (url: string, response: Response) => {
        entries.set(url, response);
      },
      // A real cache gives a new response each time, so a read does not use up the entry.
      match: async (url: string) => entries.get(url)?.clone(),
      keys: async () => [...entries.keys()].map((url) => ({ url })),
      delete: async (request: Request) => entries.delete(request.url),
    };
  },
};

/** One exclusive lock: a request waits its turn, or gets `null` with `ifAvailable`. */
function fakeLocks() {
  let held = 0;
  let tail: Promise<unknown> = Promise.resolve();
  type Task = (lock: object | null) => Promise<unknown>;
  return {
    request(name: string, options: LockOptions | Task, task?: Task) {
      const run = task ?? (options as Task);
      if (task && (options as LockOptions).ifAvailable && held > 0) return run(null);
      held += 1;
      const result = tail.then(() => run({ name })).finally(() => (held -= 1));
      tail = result.catch(() => {});
      return result;
    },
  };
}

async function sha(text: string) {
  const digest = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(text));
  return Array.from(new Uint8Array(digest), (b) => b.toString(16).padStart(2, '0')).join('');
}

const entry = async (path: string, body: string) => ({
  path,
  byteLength: new TextEncoder().encode(body).length,
  sha256: await sha(body),
});

async function serve(
  version: number,
  count = 2,
  change?: (manifest: Record<string, unknown>) => void,
  options: {
    pack?: (pack: Record<string, unknown> & { items: unknown[] }) => void;
    /** Bodies of the pack files by path. Any other path gets the pack bytes. */
    files?: Record<string, string>;
    headers?: Record<string, string>;
    /** The body of `manifest.sig`, from the served manifest bytes. Without it, there is none. */
    sign?: (manifest: Uint8Array) => Uint8Array<ArrayBuffer>;
  } = {},
) {
  const items: unknown[] = Array.from({ length: count }, (_, i) => ({
    id: `item-${i}`,
    type: 'lexeme',
    text: `v${version}`,
  }));
  const pack = { packId: 'te-core', version, schemaVersion: 1, items };
  options.pack?.(pack);
  const data = JSON.stringify(pack);
  const bytes = new TextEncoder().encode(data);
  const sha256 = await sha(data);
  const files = options.files ?? {};
  const manifest: Record<string, unknown> = {
    packId: 'te-core',
    version,
    schemaVersion: 1,
    minAppVersion: '0.1.0',
    byteLength: bytes.length,
    sha256,
    itemCount: count,
    files: await Promise.all(Object.entries(files).map(([path, body]) => entry(path, body))),
  };
  change?.(manifest);
  vi.stubGlobal(
    'fetch',
    vi.fn(async (url: URL) => {
      if (String(url).endsWith('manifest.json')) return new Response(JSON.stringify(manifest));
      if (String(url).endsWith('manifest.sig'))
        return options.sign
          ? new Response(options.sign(new TextEncoder().encode(JSON.stringify(manifest))))
          : new Response(null, { status: 404 });
      const path = Object.keys(files).find((p) => String(url).endsWith(`/${version}/${p}`));
      return path
        ? new Response(new TextEncoder().encode(files[path]), { headers: options.headers })
        : new Response(data);
    }),
  );
}

/** Nothing in IndexedDB or Cache Storage. */
async function expectNothingWritten() {
  const db = await openContentDb();
  expect(await db.packs.count()).toBe(0);
  expect(await db.packItems.count()).toBe(0);
  expect(await db.activePacks.count()).toBe(0);
  db.close();
  expect([...store.keys()]).toEqual([]);
}

beforeEach(async () => {
  store.clear();
  vi.stubGlobal('caches', cacheApi);
  Object.defineProperty(navigator, 'locks', { configurable: true, value: fakeLocks() });
  const db = await openContentDb();
  await db.delete();
});
afterEach(() => vi.unstubAllGlobals());

describe('content packs', () => {
  it('rejects a bad hash or size before writing and keeps the old version', async () => {
    await serve(1);
    await installPack('te-core', 1);
    for (const field of ['sha256', 'byteLength']) {
      await serve(2, 2, (m) => {
        m[field] = field === 'sha256' ? '0'.repeat(64) : 1;
      });
      await expect(installPack('te-core', 2)).rejects.toThrow();
      expect((await readActivePack('te-core'))?.map((i) => i.text)).toEqual(['v1', 'v1']);
      const db = await openContentDb();
      expect(await db.packs.count()).toBe(1);
      db.close();
    }
  });
  it('never exposes a partially staged version, and removes it when the install fails', async () => {
    await serve(1);
    await installPack('te-core', 1);
    await serve(2, 501);
    await expect(
      installPack('te-core', 2, '/packs/', async () => {
        expect((await readActivePack('te-core'))?.map((i) => i.text)).toEqual(['v1', 'v1']);
        throw new Error('tab closed');
      }),
    ).rejects.toThrow('tab closed');
    const db = await openContentDb();
    expect(await db.packs.count()).toBe(1);
    expect(await db.packItems.count()).toBe(2);
    db.close();
    expect((await readActivePack('te-core'))?.length).toBe(2);
  });
  it('switches complete versions and retains the high-water mark after cleanup', async () => {
    await serve(1);
    await installPack('te-core', 1);
    await serve(2, 501);
    await installPack('te-core', 2, '/packs/', async () => {
      expect((await readActivePack('te-core'))?.map((i) => i.text)).toEqual(['v1', 'v1']);
    });
    expect((await readActivePack('te-core'))?.every((i) => i.text === 'v2')).toBe(true);
    await cleanupPacks();
    await expect(installPack('te-core', 1)).rejects.toThrow('downgrade');
    expect(await installPack('te-core', 2)).toBe('already-installed');
  });

  it('rejects an invalid later asset and keeps only the verified files', async () => {
    await serve(1);
    await installPack('te-core', 1);
    for (const field of ['size', 'hash']) {
      await serve(2, 2, (m) => {
        m.files = [
          { path: 'audio/first.opus', byteLength: m.byteLength, sha256: m.sha256 },
          {
            path: 'audio/second.opus',
            byteLength: field === 'size' ? 3 : m.byteLength,
            sha256: field === 'hash' ? '0'.repeat(64) : m.sha256,
          },
        ];
      });
      await expect(installPack('te-core', 2)).rejects.toThrow(`${field} mismatch`);
      expect((await readActivePack('te-core'))?.[0]?.text).toBe('v1');
      const db = await openContentDb();
      expect((await db.packs.toArray()).map((row) => row.state)).toEqual(['ready', 'staging']);
      expect(await db.packItems.count()).toBe(2);
      db.close();
      expect([...store.get('ot-pack-te-core-v2')!.keys()]).toEqual([
        new URL('/packs/te-core/2/audio/first.opus', location.origin).href,
      ]);
    }
  });

  it('discovers and installs the current release, then preserves it offline', async () => {
    await serve(1);
    expect(await installLatestPack('te-core')).toBe('installed');
    expect((await readActivePack('te-core'))?.[0]?.text).toBe('v1');
    vi.stubGlobal('fetch', vi.fn().mockRejectedValue(new TypeError('offline')));
    await expect(installLatestPack('te-core')).rejects.toThrow('offline');
    await recoverPacks();
    expect((await readActivePack('te-core'))?.[0]?.text).toBe('v1');
  });

  it('cleans retired versions at startup and keeps the active version', async () => {
    await serve(1);
    await installPack('te-core', 1);
    await serve(2);
    await installPack('te-core', 2);
    await initializePacks();
    const db = await openContentDb();
    expect((await db.packs.toArray()).map((row) => row.version)).toEqual([2]);
    expect((await readActivePack('te-core'))?.[0]?.text).toBe('v2');
    expect([...store.keys()]).toEqual(['ot-pack-te-core-v2']);
    db.close();
  });

  it('enforces the app version from package metadata', async () => {
    await serve(1, 2, (m) => {
      m.minAppVersion = '999.0.0';
    });
    await expect(installPack('te-core', 1)).rejects.toThrow('incompatible');
    await serve(1, 2, (m) => {
      m.minAppVersion = appVersion;
    });
    await expect(installPack('te-core', 1)).resolves.toBe('installed');
  });

  it('refuses oversized manifests, oversized asset sets, and external origins', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn(async () => new Response('x'.repeat(MANIFEST_LIMIT + 1))),
    );
    await expect(installLatestPack('te-core')).rejects.toThrow('size mismatch');
    await serve(1, 2, (m) => {
      m.files = [{ path: 'audio/a.opus', byteLength: ASSETS_LIMIT + 1, sha256: '0'.repeat(64) }];
    });
    await expect(installPack('te-core', 1)).rejects.toThrow('incompatible');
    await expect(installPack('te-core', 1, 'https://example.com/packs/')).rejects.toThrow(
      'same-origin',
    );
  });

  it('uses one manifest snapshot for discovery and requests without redirects', async () => {
    await serve(1);
    await installLatestPack('te-core');
    const calls = vi.mocked(fetch).mock.calls;
    expect(calls.filter(([url]) => String(url).endsWith('manifest.json'))).toHaveLength(1);
    expect(calls.every(([, options]) => options?.redirect === 'error')).toBe(true);
  });

  it('times out and aborts a request that gets no response', async () => {
    vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] });
    try {
      const asked = Promise.withResolvers<void>();
      vi.stubGlobal(
        'fetch',
        vi.fn(() => {
          asked.resolve();
          return new Promise<Response>(() => {});
        }),
      );
      const result = expect(installLatestPack('te-core')).rejects.toThrow('timed out');
      await asked.promise;
      await vi.advanceTimersByTimeAsync(30_000);
      await result;
      expect(vi.mocked(fetch).mock.calls[0]?.[1]?.signal?.aborted).toBe(true);
    } finally {
      vi.useRealTimers();
    }
    await serve(1);
    await expect(installLatestPack('te-core')).resolves.toBe('installed');
  });

  it.each([
    '',
    '/a.opus',
    '../a.opus',
    './a.opus',
    'audio/../a.opus',
    'audio/./a.opus',
    'audio/..',
    'audio//a.opus',
    'audio/',
    'audio/.hidden',
    'audio\\a.opus',
    '%2e%2e/a.opus',
    'a.opus?x=1',
    'https://example.com/a.opus',
    'pack.json',
  ])('refuses the unsafe asset path "%s" and fetches no file', async (path) => {
    await serve(1, 2, (m) => {
      m.files = [{ path, byteLength: m.byteLength, sha256: m.sha256 }];
    });
    await expect(installPack('te-core', 1)).rejects.toThrow('Invalid or incompatible');
    expect(fetch).toHaveBeenCalledTimes(1);
    await expectNothingWritten();
  });

  it.each(['a.opus', 'audio/a.b-c_d.opus', '.well/a.opus', 'a/b/c.opus'])(
    'accepts the asset path "%s"',
    async (path) => {
      await serve(1, 2, undefined, { files: { [path]: 'clip' } });
      await expect(installPack('te-core', 1)).resolves.toBe('installed');
    },
  );

  it.each<[string, (m: Record<string, unknown>) => void]>([
    [
      'a duplicate asset path',
      (m) => {
        const file = { path: 'audio/a.opus', byteLength: m.byteLength, sha256: m.sha256 };
        m.files = [file, { ...file }];
      },
    ],
    [
      'an unknown schemaVersion',
      (m) => {
        m.schemaVersion = 2;
      },
    ],
    [
      'more than 4,096 files',
      (m) => {
        m.files = Array.from({ length: FILES_LIMIT + 1 }, (_, i) => ({
          path: `a/${i}`,
          byteLength: 0,
          sha256: '0'.repeat(64),
        }));
      },
    ],
  ])('refuses a manifest with %s', async (_name, change) => {
    await serve(1, 2, change);
    await expect(installPack('te-core', 1)).rejects.toThrow('Invalid or incompatible');
    expect(fetch).toHaveBeenCalledTimes(1);
    await expectNothingWritten();
  });

  // The check of the manifest comes before the first file request. So an install that fails at
  // that request has accepted the manifest, and the test needs no real files.
  it.each<[string, { byteLength: number; count: number }]>([
    ['4,096 files', { byteLength: 0, count: FILES_LIMIT }],
    ['files of 64 MiB in total', { byteLength: ASSETS_LIMIT, count: 1 }],
    ['the audio set: 3,000 clips of 14 MiB', { byteLength: 4900, count: 3000 }],
  ])('accepts a manifest with %s', async (_name, { byteLength, count }) => {
    await serve(1, 2, (m) => {
      // The fields of an audio entry (ADR-0009 section 10), so that the manifest has its real size.
      m.files = Array.from({ length: count }, (_, i) => ({
        path: `audio/${String(i).padStart(64, '0')}.webm`,
        byteLength,
        sha256: '0'.repeat(64),
        synthetic: true,
        generator:
          'parler-tts:ai4bharat/indic-parler-tts@660bc53c64ae83150613264111708a0465211237:te-lalitha-v1',
      }));
    });
    const served = vi.mocked(fetch).getMockImplementation()!;
    vi.mocked(fetch).mockImplementation(async (url, init) => {
      if (String(url).endsWith('.webm')) throw new TypeError('file request');
      return served(url, init);
    });
    await expect(installPack('te-core', 1)).rejects.toThrow('file request');
    await expectNothingWritten();
  });

  type Served = Record<string, unknown> & { items: unknown[] };
  it.each<[string, (pack: Served) => void]>([
    ['fewer items than the manifest says', (p) => p.items.pop()],
    ['more items than the manifest says', (p) => p.items.push({ id: 'extra' })],
    ['an item ID with a bad character', (p) => (p.items[1] = { id: 'Bad ID' })],
    ['an item ID that is too long', (p) => (p.items[1] = { id: 'a'.repeat(65) })],
    ['an item with no ID', (p) => (p.items[1] = {})],
    ['an item that is null', (p) => (p.items[1] = null)],
    ['a duplicate item ID', (p) => (p.items[1] = { id: 'item-0' })],
    ['another pack ID', (p) => (p.packId = 'other')],
    ['another version', (p) => (p.version = 2)],
    ['another schemaVersion', (p) => (p.schemaVersion = 2)],
    ['lessons that are not a list', (p) => (p.lessons = {})],
    ['a lesson that is null', (p) => (p.lessons = [null])],
    ['a lesson with no ID', (p) => (p.lessons = [{}])],
    ['a note with the ID of an item', (p) => (p.notes = [{ id: 'item-0' }])],
  ])('refuses pack content with %s', async (_name, change) => {
    // The manifest has the hash and size of the changed pack, so only the content check can fail.
    await serve(
      1,
      2,
      (m) => {
        m.itemCount = 2;
      },
      { pack: change },
    );
    await expect(installPack('te-core', 1)).rejects.toThrow('disagrees with manifest');
    await expectNothingWritten();
  });

  it('stores the course records as items, each with its type', async () => {
    await serve(1, 1, undefined, {
      pack: (p) => {
        p.tracks = [{ id: 'track-1' }];
        p.units = [{ id: 'unit-1' }];
        p.lessons = [{ id: 'lesson-1' }];
        p.notes = [{ id: 'note-1' }];
      },
    });
    await installPack('te-core', 1);
    expect((await readActivePack('te-core'))?.map((r) => [r.id, r.type])).toEqual([
      ['item-0', 'lexeme'],
      ['lesson-1', 'lesson'],
      ['note-1', 'note'],
      ['track-1', 'track'],
      ['unit-1', 'unit'],
    ]);
  });

  it('shares a font between versions by hash and evicts it after the last one', async () => {
    const files = { 'fonts/sign.woff2': 'font bytes' };
    const key = new URL(`/__ot-font/${await sha('font bytes')}`, location.origin).href;
    const fonts = () => [...(store.get('ot-pack-fonts')?.keys() ?? [])];

    await serve(1, 2, undefined, { files });
    await installPack('te-core', 1);
    expect(fonts()).toEqual([key]);
    expect([...store.get('ot-pack-te-core-v1')!.keys()]).toEqual([]);

    await serve(2, 2, undefined, { files });
    await installPack('te-core', 2);
    await cleanupPacks();
    expect(fonts()).toEqual([key]);
    expect([...store.keys()].sort()).toEqual(['ot-pack-fonts', 'ot-pack-te-core-v2']);

    await serve(3);
    await installPack('te-core', 3);
    // The retired version 2 still refers to the font.
    await recoverPacks();
    expect(fonts()).toEqual([key]);
    await cleanupPacks();
    expect(fonts()).toEqual([]);
  });

  it('caches a file with only its content type and its true length', async () => {
    await serve(1, 2, undefined, {
      files: { 'audio/a.opus': 'clip' },
      headers: {
        'Content-Type': 'audio/ogg',
        'Content-Encoding': 'gzip',
        'Content-Length': '999',
        'Cache-Control': 'max-age=60',
      },
    });
    await installPack('te-core', 1);
    const cached = [...store.get('ot-pack-te-core-v1')!.values()][0]!;
    const headers = [...cached.headers].map(([name, value]) => [name.toLowerCase(), value]);
    expect(Object.fromEntries(headers)).toEqual({
      'content-length': '4',
      'content-type': 'audio/ogg',
    });
    expect(await cached.text()).toBe('clip');
  });

  it.each<[string, Partial<Response>]>([
    ['was redirected', { redirected: true }],
    ['came from another origin', { url: 'https://example.com/manifest.json' }],
  ])('refuses a response that %s', async (_name, fields) => {
    vi.stubGlobal(
      'fetch',
      vi.fn(async () => {
        const response = new Response('{}');
        for (const [name, value] of Object.entries(fields))
          Object.defineProperty(response, name, { value });
        return response;
      }),
    );
    await expect(installLatestPack('te-core')).rejects.toThrow('redirect refused');
    await expectNothingWritten();
  });

  it('stops a stream as soon as it passes its limit', async () => {
    let pulled = 0;
    const cancel = vi.fn();
    // The stream never ends, so only the limit can stop the read.
    const body = new ReadableStream<Uint8Array>({
      pull(controller) {
        pulled += 1;
        controller.enqueue(new Uint8Array(64 * 1024));
      },
      cancel,
    });
    vi.stubGlobal(
      'fetch',
      vi.fn(async () => new Response(body)),
    );
    await expect(installLatestPack('te-core')).rejects.toThrow('size mismatch');
    expect(cancel).toHaveBeenCalled();
    expect(vi.mocked(fetch).mock.calls[0]?.[1]?.signal?.aborted).toBe(true);
    // 33 chunks of 64 KiB pass the limit of 2 MiB.
    expect(pulled).toBeLessThanOrEqual(MANIFEST_LIMIT / (64 * 1024) + 2);
  });

  it('removes the rows and the cache of an install that the tab did not finish', async () => {
    await serve(1);
    await installPack('te-core', 1);
    const db = await openContentDb();
    await db.packs.put({ packId: 'te-core', version: 2, state: 'staging', files: [] });
    await db.packItems.put({ packId: 'te-core', version: 2, itemId: 'item-0', data: {} });
    await cacheApi.open('ot-pack-te-core-v2');
    await recoverPacks();
    expect(await db.packs.count()).toBe(1);
    expect(await db.packItems.count()).toBe(2);
    db.close();
    expect([...store.keys()]).toEqual(['ot-pack-te-core-v1']);
  });

  it('removes an incomplete version at start that is not newer than the installed one', async () => {
    await serve(2);
    await installPack('te-core', 2);
    const db = await openContentDb();
    await db.packs.put({ packId: 'te-core', version: 1, state: 'staging', files: [] });
    const cache = await cacheApi.open('ot-pack-te-core-v1');
    await cache.put(`${location.origin}/packs/te-core/1/audio/a.opus`, new Response('clip'));
    await initializePacks();
    expect((await db.packs.toArray()).map((row) => row.version)).toEqual([2]);
    db.close();
    expect([...store.keys()]).toEqual(['ot-pack-te-core-v2']);
  });

  it('does not wait at start for another context that holds the packs lock', async () => {
    await serve(1);
    await installPack('te-core', 1);
    await serve(2);
    await installPack('te-core', 2);
    const released = Promise.withResolvers<void>();
    const other = navigator.locks.request('packs', () => released.promise);
    await initializePacks();
    expect((await readActivePack('te-core'))?.[0]?.text).toBe('v2');
    // It did no recovery and no clean-up, which belong to the holder of the lock.
    const db = await openContentDb();
    expect(await db.packs.count()).toBe(2);
    released.resolve();
    await other;
    await initializePacks();
    expect(await db.packs.count()).toBe(1);
    db.close();
  });

  it('keeps the old version when the device has no room for a file', async () => {
    await serve(1, 2, undefined, { files: { 'audio/a.opus': 'clip' } });
    await installPack('te-core', 1);
    await serve(2, 2, undefined, { files: { 'audio/b.opus': 'new clip' } });
    vi.stubGlobal('caches', {
      ...cacheApi,
      open: async (name: string) => ({
        ...(await cacheApi.open(name)),
        put: async () => {
          throw new DOMException('full', 'QuotaExceededError');
        },
      }),
    });
    await expect(installPack('te-core', 2)).rejects.toThrow('full');
    expect((await readActivePack('te-core'))?.[0]?.text).toBe('v1');
    expect([...store.keys()]).toEqual(['ot-pack-te-core-v1']);
  });

  const requested = () => vi.mocked(fetch).mock.calls.map(([url]) => new URL(String(url)).pathname);
  const cachedText = async (version: number, path: string) => {
    const key = new URL(`/packs/te-core/${version}/${path}`, location.origin).href;
    return (await (await cacheApi.open(`ot-pack-te-core-v${version}`)).match(key))?.text();
  };

  it('copies a file that the active version has, and downloads only the others', async () => {
    await serve(1, 2, undefined, {
      files: { 'audio/same.opus': 'same clip', 'audio/old.opus': 'old clip' },
      headers: { 'Content-Type': 'audio/ogg' },
    });
    await installPack('te-core', 1);
    // The same bytes under another name: the hash decides, not the path.
    await serve(2, 2, undefined, {
      files: { 'audio/renamed.opus': 'same clip', 'audio/new.opus': 'new clip' },
    });
    await installPack('te-core', 2);
    expect(requested()).toEqual([
      '/packs/te-core/manifest.json',
      '/packs/te-core/2/pack.json',
      '/packs/te-core/2/audio/new.opus',
    ]);
    await cleanupPacks();
    expect(await cachedText(2, 'audio/renamed.opus')).toBe('same clip');
    expect(await cachedText(2, 'audio/new.opus')).toBe('new clip');
    const key = new URL('/packs/te-core/2/audio/renamed.opus', location.origin).href;
    const copy = await (await cacheApi.open('ot-pack-te-core-v2')).match(key);
    expect(copy?.headers.get('Content-Type')).toBe('audio/ogg');
  });

  it.each<[string, (entries: Map<string, Response>) => void]>([
    ['is gone', (entries) => entries.clear()],
    [
      'has other bytes',
      (entries) => {
        for (const key of entries.keys()) entries.set(key, new Response('bad bytes'));
      },
    ],
  ])('downloads a file again when its old cached copy %s', async (_name, damage) => {
    const files = { 'audio/a.opus': 'good clip' };
    await serve(1, 2, undefined, { files });
    await installPack('te-core', 1);
    damage(store.get('ot-pack-te-core-v1')!);
    await serve(2, 2, undefined, { files });
    await installPack('te-core', 2);
    expect(requested()).toContain('/packs/te-core/2/audio/a.opus');
    expect(await cachedText(2, 'audio/a.opus')).toBe('good clip');
  });

  it('reads a lesson font of the installed version from the font cache', async () => {
    const files = { 'fonts/ntr/ntr.woff2': 'font bytes' };
    const read = async (id = 'ntr') => {
      const bytes = await readPackFont('te-core', id);
      return bytes && new TextDecoder().decode(bytes);
    };
    expect(await read()).toBeUndefined();
    await serve(1, 1, undefined, { files });
    await installPack('te-core', 1);
    vi.mocked(fetch).mockClear();
    expect(await read()).toBe('font bytes');
    expect(await read('timmana')).toBeUndefined();
    expect(fetch).not.toHaveBeenCalled();
    const key = new URL(`/__ot-font/${await sha('font bytes')}`, location.origin).href;
    store.get('ot-pack-fonts')!.set(key, new Response('other bytes'));
    expect(await read()).toBeUndefined();
    store.get('ot-pack-fonts')!.delete(key);
    expect(await read()).toBeUndefined();
  });

  it('does not download a font that is cached already', async () => {
    const files = { 'fonts/sign.woff2': 'font bytes' };
    await serve(1, 2, undefined, { files });
    await installPack('te-core', 1);
    await serve(2, 2, undefined, { files });
    await installPack('te-core', 2);
    expect(requested()).not.toContain('/packs/te-core/2/fonts/sign.woff2');
  });
});

describe('the download deadline', () => {
  afterEach(() => vi.useRealTimers());

  /**
   * Install a pack with `count` files of `size` bytes whose bodies the test sends piece by piece.
   * Time is fake, so a wait of many minutes takes no real time.
   */
  async function startSlowInstall(size: number, count = 1) {
    const body = 'a'.repeat(size);
    const paths = Array.from({ length: count }, (_, i) => `audio/long${i}.opus`);
    await serve(1, 2, undefined, { files: Object.fromEntries(paths.map((path) => [path, body])) });
    const served = vi.mocked(fetch).getMockImplementation()!;
    const asked = Promise.withResolvers<void>();
    const controllers: ReadableStreamDefaultController<Uint8Array>[] = [];
    vi.mocked(fetch).mockImplementation(async (url, init) => {
      if (!String(url).endsWith('.opus')) return served(url, init);
      return new Response(
        new ReadableStream<Uint8Array>({
          start: (controller) => {
            if (controllers.push(controller) === count) asked.resolve();
          },
        }),
      );
    });
    vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] });
    let outcome = 'running';
    const done = installPack('te-core', 1).then(
      (result) => (outcome = result),
      (error: Error) => (outcome = error.message),
    );
    await asked.promise;
    return {
      done,
      outcome: () => outcome,
      send: (bytes: number) => {
        for (const c of controllers) c.enqueue(new TextEncoder().encode('a'.repeat(bytes)));
      },
      end: () => controllers.forEach((c) => c.close()),
    };
  }

  it('gives each of 4 parallel downloads 4 times the time for its size', async () => {
    // 10 KiB each, on a shared link: 60 s plus 4 times 10 s.
    const install = await startSlowInstall(10 * 1024, 4);
    for (let i = 0; i < 4; i++) {
      await vi.advanceTimersByTimeAsync(20_000);
      install.send(1);
    }
    await vi.advanceTimersByTimeAsync(19_999);
    expect(install.outcome()).toBe('running');
    await vi.advanceTimersByTimeAsync(1);
    await install.done;
    expect(install.outcome()).toBe('Pack fetch timed out');
  });

  it('installs a large file that arrives slowly, over many minutes', async () => {
    // 20 pieces of 100 KiB, one each 29 s: more than 9 minutes at about 3.5 KiB/s.
    const piece = 100 * 1024;
    const install = await startSlowInstall(20 * piece);
    for (let i = 0; i < 20; i++) {
      await vi.advanceTimersByTimeAsync(29_000);
      expect(install.outcome()).toBe('running');
      install.send(piece);
    }
    install.end();
    await install.done;
    expect(install.outcome()).toBe('installed');
  });

  it('fails a download that stops in the middle', async () => {
    const install = await startSlowInstall(1024 * 1024);
    install.send(1000);
    await vi.advanceTimersByTimeAsync(29_999);
    expect(install.outcome()).toBe('running');
    await vi.advanceTimersByTimeAsync(1);
    await install.done;
    expect(install.outcome()).toBe('Pack fetch timed out');
    vi.useRealTimers();
    await expectNothingWritten();
  });

  it('fails a download that sends a byte now and then past its total deadline', async () => {
    // 10 KiB: the total deadline is 60 s plus 10 s.
    const install = await startSlowInstall(10 * 1024);
    for (let i = 0; i < 3; i++) {
      await vi.advanceTimersByTimeAsync(20_000);
      install.send(1);
    }
    await vi.advanceTimersByTimeAsync(9_999);
    expect(install.outcome()).toBe('running');
    await vi.advanceTimersByTimeAsync(1);
    await install.done;
    expect(install.outcome()).toBe('Pack fetch timed out');
  });
});

describe('pack signature', () => {
  const current = generateKeyPairSync('ed25519');
  const next = generateKeyPairSync('ed25519');
  const raw = (key: KeyObject) =>
    Buffer.from(key.export({ format: 'jwk' }).x!, 'base64url').toString('base64');
  const trust = {
    keys: [raw(current.publicKey), raw(next.publicKey)],
    minVersions: { 'te-core': 1 },
  };
  const signWith =
    (key: KeyObject, prefix = 'othertongue-pack-manifest-v1\0') =>
    (manifest: Uint8Array) =>
      new Uint8Array(sign(null, Buffer.concat([Buffer.from(prefix), manifest]), key));
  const signed = signWith(current.privateKey);
  const install = () => installPack('te-core', 1, '/packs/', undefined, trust);

  it.each([
    ['the current key', current.privateKey],
    ['the next key', next.privateKey],
  ])('installs a manifest signed with %s', async (_name, key) => {
    await serve(1, 2, undefined, { sign: signWith(key) });
    await expect(install()).resolves.toBe('installed');
  });

  it.each([
    ['no signature file', undefined],
    ['a key that is not listed', signWith(generateKeyPairSync('ed25519').privateKey)],
    ['no prefix in the signed bytes', signWith(current.privateKey, '')],
    ['one changed byte of the signature', (m: Uint8Array) => flip(signed(m), 10)],
    ['one changed byte of the manifest', (m: Uint8Array) => signed(flip(m.slice(), 10))],
    ['a short signature', (m: Uint8Array) => signed(m).slice(0, 63)],
    ['a long signature', (m: Uint8Array) => new Uint8Array([...signed(m), 0])],
  ])('writes nothing with %s', async (_name, bad) => {
    await serve(1, 2, undefined, { sign: bad });
    await expect(install()).rejects.toThrow();
    await expectNothingWritten();
  });

  it('verifies before it parses the manifest', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn(async (url: URL) =>
        String(url).endsWith('manifest.json')
          ? new Response('not JSON')
          : new Response(new Uint8Array(64)),
      ),
    );
    await expect(install()).rejects.toThrow('signature refused');
  });

  it.each([
    ['packId', 'hi-core'],
    ['version', 2],
  ])('writes nothing when a signed manifest has another %s', async (field, value) => {
    await serve(
      1,
      2,
      (manifest) => {
        manifest[field] = value;
      },
      { sign: signed },
    );
    await expect(install()).rejects.toThrow('Invalid or incompatible');
    await expectNothingWritten();
  });

  it('refuses a version below the minimum of the app', async () => {
    await serve(1, 2, undefined, { sign: signed });
    await expect(
      installPack('te-core', 1, '/packs/', undefined, {
        ...trust,
        minVersions: { 'te-core': 2 },
      }),
    ).rejects.toThrow('older');
    await expectNothingWritten();
  });

  it('keeps the old version when an update has a bad signature', async () => {
    await serve(1, 2, undefined, { sign: signed });
    await installLatestPack('te-core', '/packs/', trust);
    await serve(2, 2, undefined, { sign: (m) => flip(signed(m), 0) });
    await expect(installLatestPack('te-core', '/packs/', trust)).rejects.toThrow('refused');
    expect((await readActivePack('te-core'))?.[0]?.text).toBe('v1');
  });

  // The check of a signature costs much CPU time on a slow phone, so a later start skips it for
  // the manifest of the active version.
  const latest = () => installLatestPack('te-core', '/packs/', trust);
  const signatureRequests = () =>
    vi.mocked(fetch).mock.calls.filter(([url]) => String(url).endsWith('manifest.sig')).length;

  it('checks no signature again for the manifest of the active version', async () => {
    await serve(1, 2, undefined, { sign: signed });
    await latest();
    await serve(1, 2, undefined, { sign: signed });
    await expect(latest()).resolves.toBe('already-installed');
    expect(signatureRequests()).toBe(0);
  });

  it('records the manifest of an install that has no record yet', async () => {
    await serve(1, 2, undefined, { sign: signed });
    await latest();
    const db = await openContentDb();
    await db.activePacks.update('te-core', { manifestSha256: undefined });
    db.close();
    await serve(1, 2, undefined, { sign: signed });
    await latest();
    expect(signatureRequests()).toBe(1);
    await serve(1, 2, undefined, { sign: signed });
    await latest();
    expect(signatureRequests()).toBe(0);
  });

  it('writes nothing to the version row at a later start', async () => {
    await serve(1, 2, undefined, { sign: signed });
    await latest();
    await serve(1, 2, undefined, { sign: signed });
    const put = vi.spyOn(IDBObjectStore.prototype, 'put');
    await latest();
    expect(put).not.toHaveBeenCalled();
    put.mockRestore();
  });

  it('refuses the installed version after the app raises its minimum', async () => {
    await serve(1, 2, undefined, { sign: signed });
    await latest();
    await serve(1, 2, undefined, { sign: signed });
    const raised = { ...trust, minVersions: { 'te-core': 2 } };
    await expect(installLatestPack('te-core', '/packs/', raised)).rejects.toThrow('older');
  });

  // Alpha 0 packs have no signature (ADR-0012 section 8).
  const unsigned = { keys: [], minVersions: {} };
  const files = { 'audio/a.opus': 'sound', 'fonts/f/f.woff2': 'glyphs' };
  const installUnsigned = async () => {
    await serve(1, 2, undefined, { files });
    await installLatestPack('te-core', '/packs/', unsigned);
  };
  const versionRow = async () => {
    const db = await openContentDb();
    const row = await db.packs.get(['te-core', 1]);
    db.close();
    return row;
  };
  const reads = async (by: typeof trust | typeof unsigned) => [
    await readActiveVersion('te-core', by),
    (await readActivePack('te-core', by))?.length,
    (await readPackFont('te-core', 'f', by))?.byteLength,
  ];
  const fetched = () => vi.mocked(fetch).mock.calls.map(([url]) => String(url).split('/1/')[1]);

  it('marks a version whose signature it checked', async () => {
    await serve(1, 2, undefined, { sign: signed });
    await latest();
    expect((await versionRow())?.signed).toBe(true);
  });

  it('treats a version with no checked signature as not installed', async () => {
    await installUnsigned();
    expect((await versionRow())?.signed).toBe(false);
    expect(await reads(trust)).toEqual([undefined, undefined, undefined]);
    // A build with no keys still reads it.
    expect(await reads(unsigned)).toEqual([1, 2, 6]);
  });

  it('treats a version from before the mark as not installed', async () => {
    await installUnsigned();
    const db = await openContentDb();
    await db.packs.update(['te-core', 1], { signed: undefined });
    db.close();
    expect(await reads(trust)).toEqual([undefined, undefined, undefined]);
  });

  it.each([
    ['the latest pack', latest],
    ['the same version', install],
  ])('installs the signed pack of the same number as %s', async (_name, again) => {
    await installUnsigned();
    await serve(1, 2, undefined, { files, sign: signed });
    await expect(again()).resolves.toBe('installed');
    expect(signatureRequests()).toBe(1);
    // The cached files pass the hash check, so they need no second download.
    expect(fetched().filter((path) => path && path !== 'pack.json')).toEqual([]);
    expect((await versionRow())?.signed).toBe(true);
    expect(await reads(trust)).toEqual([1, 2, 6]);
  });

  it('refuses an unsigned manifest for a version with no checked signature', async () => {
    await installUnsigned();
    await serve(1, 2, undefined, { files });
    await expect(latest()).rejects.toThrow('Pack fetch failed: 404');
    expect(await reads(trust)).toEqual([undefined, undefined, undefined]);
  });

  it('keeps the cached files when the signed install of the same number fails', async () => {
    await installUnsigned();
    await serve(1, 2, undefined, { files, sign: signed });
    await expect(
      installPack(
        'te-core',
        1,
        '/packs/',
        async () => {
          throw new Error('stopped');
        },
        trust,
      ),
    ).rejects.toThrow('stopped');
    await recoverPacks();
    expect(await reads(trust)).toEqual([undefined, undefined, undefined]);
    await serve(1, 2, undefined, { files, sign: signed });
    await expect(latest()).resolves.toBe('installed');
    expect(fetched().filter((path) => path && path !== 'pack.json')).toEqual([]);
    expect(await reads(trust)).toEqual([1, 2, 6]);
  });

  // A version that an app before the list `festivals` installed.
  const festival = {
    pack: (pack: Record<string, unknown>) => {
      pack.festivals = [{ id: 'te-fest-a' }];
    },
    sign: signed,
  };
  const installByOldApp = async () => {
    await serve(1, 2, undefined, festival);
    await latest();
    const db = await openContentDb();
    await db.packItems.delete(['te-core', 1, 'te-fest-a']);
    await db.activePacks.update('te-core', { lists: undefined });
    db.close();
  };
  const stored = async () => {
    const db = await openContentDb();
    const active = await db.activePacks.get('te-core');
    const items = (await db.packItems.toArray()).map((row) => row.itemId);
    db.close();
    return { items, lists: active?.lists, signed: (await versionRow())?.signed };
  };

  it('checks the signature again before it installs an unchanged manifest again', async () => {
    await installByOldApp();
    await serve(1, 2, undefined, festival);
    await expect(latest()).resolves.toBe('installed');
    expect(signatureRequests()).toBe(1);
    expect(await stored()).toMatchObject({
      items: ['item-0', 'item-1', 'te-fest-a'],
      lists: expect.arrayContaining(['festivals']),
      signed: true,
    });
  });

  it.each([
    ['a bad signature', (m: Uint8Array) => flip(signed(m), 0), trust, 'signature refused'],
    ['a removed key', signed, { ...trust, keys: [raw(next.publicKey)] }, 'signature refused'],
    ['a raised minimum', signed, { ...trust, minVersions: { 'te-core': 2 } }, 'older'],
  ])('keeps the old rows and lists at a reinstall with %s', async (_, sign, by, error) => {
    await installByOldApp();
    await serve(1, 2, undefined, { ...festival, sign });
    await expect(installLatestPack('te-core', '/packs/', by)).rejects.toThrow(error);
    expect(await stored()).toEqual({
      items: ['item-0', 'item-1'],
      lists: undefined,
      signed: true,
    });
  });

  it('changes no row when the manifest of an old revision lists other files', async () => {
    await installByOldApp();
    const other = { ...festival, files: { 'audio/a.opus': 'clip' } };
    // The revision stays old, so each start checks the signature.
    for (let start = 0; start < 2; start++) {
      await serve(1, 2, undefined, other);
      await expect(latest()).resolves.toBe('already-installed');
      expect(signatureRequests()).toBe(1);
      expect(await stored()).toEqual({
        items: ['item-0', 'item-1'],
        lists: undefined,
        signed: true,
      });
    }
  });

  it('removes the signed mark when a build with no keys installs the version again', async () => {
    await installByOldApp();
    await serve(1, 2, undefined, festival);
    await expect(installLatestPack('te-core', '/packs/', unsigned)).resolves.toBe('installed');
    expect((await versionRow())?.signed).toBe(false);
  });

  it('checks the signature of a manifest that differs from the active one', async () => {
    await serve(1, 2, undefined, { sign: signed });
    await latest();
    await serve(1, 3, undefined, { sign: (m) => flip(signed(m), 0) });
    await expect(latest()).rejects.toThrow('signature refused');
  });
});

function flip<T extends Uint8Array>(bytes: T, index: number): T {
  bytes[index]! ^= 1;
  return bytes;
}

describe('file downloads', () => {
  const clips = (count: number, label = 'clip') =>
    Object.fromEntries(
      Array.from({ length: count }, (_, i) => [`audio/${i}.opus`, `${label} ${i}`]),
    );
  const fileRequests = () =>
    vi
      .mocked(fetch)
      .mock.calls.map(([url]) => String(url))
      .filter((url) => url.endsWith('.opus'))
      .map((url) => url.slice(url.lastIndexOf('/') + 1))
      .sort();
  const rows = async () => {
    const db = await openContentDb();
    const found = (await db.packs.toArray()).map((row) => [row.version, row.state]);
    const items = await db.packItems.count();
    db.close();
    return { found, items };
  };
  /** Fail the requests for the files that `bad` names, as a lost connection does. */
  function breakRequests(bad: (url: string) => boolean) {
    const served = vi.mocked(fetch).getMockImplementation()!;
    vi.mocked(fetch).mockImplementation(async (url, init) => {
      if (bad(String(url))) throw new TypeError('connection lost');
      return served(url, init);
    });
  }

  it('runs 4 requests at a time, and each one stores its file before the next', async () => {
    await serve(1, 2, undefined, { files: clips(10) });
    const full = Promise.withResolvers<void>();
    const release = Promise.withResolvers<void>();
    let puts = 0;
    vi.stubGlobal('caches', {
      ...cacheApi,
      open: async (name: string) => {
        const cache = await cacheApi.open(name);
        return {
          ...cache,
          put: async (url: string, response: Response) => {
            if (++puts === 4) full.resolve();
            await release.promise;
            await cache.put(url, response);
          },
        };
      },
    });
    const done = installPack('te-core', 1);
    await full.promise;
    // No request holds a second file while its first one waits for the cache.
    expect(fileRequests()).toHaveLength(4);
    release.resolve();
    await done;
    expect(fileRequests()).toHaveLength(10);
    expect(store.get('ot-pack-te-core-v1')!.size).toBe(10);
  });

  it('starts no request after a failure, and ends after the running ones', async () => {
    await serve(1, 2, undefined, { files: clips(10) });
    const served = vi.mocked(fetch).getMockImplementation()!;
    const failed = Promise.withResolvers<void>();
    vi.mocked(fetch).mockImplementation(async (url, init) => {
      if (String(url).endsWith('/0.opus')) {
        // A timer task runs after the install has seen the failure.
        setTimeout(failed.resolve);
        throw new TypeError('connection lost');
      }
      if (String(url).endsWith('.opus')) await failed.promise;
      return served(url, init);
    });
    await expect(installPack('te-core', 1)).rejects.toThrow('connection lost');
    expect(fileRequests()).toHaveLength(4);
    expect(store.get('ot-pack-te-core-v1')!.size).toBe(3);
  });

  it.each<[string, boolean]>([
    ['failed', false],
    ['left its item rows, as a closed tab does', true],
  ])('downloads only the missing files after an install that %s', async (_name, tabClosed) => {
    await serve(1, 2, undefined, { files: clips(10) });
    breakRequests((url) => url.endsWith('/5.opus'));
    await expect(installPack('te-core', 1)).rejects.toThrow('connection lost');
    const kept = [...store.get('ot-pack-te-core-v1')!.keys()].map((key) => key.split('/').pop());
    expect(kept.length).toBeGreaterThanOrEqual(5);
    expect(await readActivePack('te-core')).toBeUndefined();
    expect(await rows()).toEqual({ found: [[1, 'staging']], items: 0 });
    if (tabClosed) {
      // A closed tab leaves its item rows too.
      const db = await openContentDb();
      await db.packItems.put({ packId: 'te-core', version: 1, itemId: 'item-0', data: {} });
      db.close();
    }
    await initializePacks();
    expect(await rows()).toEqual({ found: [[1, 'staging']], items: 0 });

    await serve(1, 2, undefined, { files: clips(10) });
    await expect(installPack('te-core', 1)).resolves.toBe('installed');
    const missing = Object.keys(clips(10))
      .map((path) => path.split('/').pop()!)
      .filter((name) => !kept.includes(name));
    expect(fileRequests()).toEqual(missing.sort());
    expect(await rows()).toEqual({ found: [[1, 'ready']], items: 2 });
  });

  it('downloads a kept file again when its bytes changed', async () => {
    await serve(1, 2, undefined, { files: clips(2) });
    breakRequests((url) => url.endsWith('/1.opus'));
    await expect(installPack('te-core', 1)).rejects.toThrow('connection lost');
    const entries = store.get('ot-pack-te-core-v1')!;
    const [key] = [...entries.keys()];
    entries.set(key!, new Response('bad bytes'));
    await serve(1, 2, undefined, { files: clips(2) });
    await installPack('te-core', 1);
    expect(fileRequests()).toEqual(['0.opus', '1.opus']);
    expect(await entries.get(key!)!.clone().text()).toBe('clip 0');
  });

  it('keeps the files of earlier tries when a later one gets other bytes', async () => {
    await serve(1, 2, undefined, { files: clips(3) });
    breakRequests((url) => url.endsWith('/2.opus'));
    await expect(installPack('te-core', 1)).rejects.toThrow('connection lost');
    // A proxy or a sign-in page answers in place of the server.
    await serve(1, 2, undefined, { files: clips(3) });
    const served = vi.mocked(fetch).getMockImplementation()!;
    vi.mocked(fetch).mockImplementation(async (url, init) =>
      String(url).endsWith('.opus') ? new Response('<html>') : served(url, init),
    );
    await expect(installPack('te-core', 1)).rejects.toThrow('mismatch');
    expect(store.get('ot-pack-te-core-v1')!.size).toBe(2);
    expect(await rows()).toEqual({ found: [[1, 'staging']], items: 0 });
  });

  it('removes a kept file that the manifest does not list', async () => {
    await serve(1, 2, undefined, { files: clips(2) });
    breakRequests((url) => url.endsWith('/1.opus'));
    await expect(installPack('te-core', 1)).rejects.toThrow('connection lost');
    await serve(1, 2, undefined, { files: { 'audio/other.opus': 'other clip' } });
    await installPack('te-core', 1);
    expect([...store.get('ot-pack-te-core-v1')!.keys()]).toEqual([
      new URL('/packs/te-core/1/audio/other.opus', location.origin).href,
    ]);
  });

  it('removes each incomplete version when the device has no room', async () => {
    await serve(1);
    await installPack('te-core', 1);
    await serve(2, 2, undefined, { files: clips(2) });
    breakRequests((url) => url.endsWith('/1.opus'));
    await expect(installPack('te-core', 2)).rejects.toThrow('connection lost');
    await serve(3, 2, undefined, { files: clips(3) });
    vi.stubGlobal('caches', {
      ...cacheApi,
      open: async (name: string) => ({
        ...(await cacheApi.open(name)),
        put: async () => {
          throw new DOMException('full', 'QuotaExceededError');
        },
      }),
    });
    await expect(installPack('te-core', 3)).rejects.toThrow('full');
    expect([...store.keys()]).toEqual(['ot-pack-te-core-v1']);
    expect(await rows()).toEqual({ found: [[1, 'ready']], items: 2 });
  });

  it('uses the kept files for a newer release, then removes them', async () => {
    await serve(1);
    await installPack('te-core', 1);
    await serve(2, 2, undefined, { files: clips(2) });
    breakRequests((url) => url.endsWith('/1.opus'));
    await expect(installPack('te-core', 2)).rejects.toThrow('connection lost');
    await serve(3, 2, undefined, { files: clips(3) });
    await installPack('te-core', 3);
    expect(fileRequests()).toEqual(['1.opus', '2.opus']);
    expect([...store.keys()].sort()).toEqual(['ot-pack-te-core-v1', 'ot-pack-te-core-v3']);
    expect(await rows()).toMatchObject({
      found: [
        [1, 'retired'],
        [3, 'ready'],
      ],
    });
  });

  it('removes a kept install when the server offers the installed version again', async () => {
    await serve(1);
    await installPack('te-core', 1);
    await serve(2, 2, undefined, { files: clips(2) });
    breakRequests((url) => url.endsWith('/1.opus'));
    await expect(installPack('te-core', 2)).rejects.toThrow('connection lost');
    await serve(1);
    expect(await installLatestPack('te-core')).toBe('already-installed');
    expect([...store.keys()]).toEqual(['ot-pack-te-core-v1']);
    expect(await rows()).toEqual({ found: [[1, 'ready']], items: 2 });
  });
});

describe('pack clips', () => {
  it('gives an item and a form with a listed file a clip in the version folder', async () => {
    await serve(3, 2, undefined, {
      files: { 'audio/a.webm': 'clip', 'audio/b.webm': 'form clip' },
      pack: ({ items }) => {
        Object.assign(items[0] as object, {
          audio: 'audio/a.webm',
          forms: [{ id: 'form-0', audio: 'audio/b.webm' }],
        });
        // A path that the manifest does not list is no clip.
        Object.assign(items[1] as object, { audio: 'audio/missing.webm' });
      },
    });
    await installLatestPack('te-core');
    const rows = await readActivePack('te-core');
    const found = new Map(rows!.map((row) => [row.id, row]));
    expect(found.get('item-0')).toMatchObject({
      clip: { url: '/packs/te-core/3/audio/a.webm', synthetic: true },
      forms: [{ clip: { url: '/packs/te-core/3/audio/b.webm', synthetic: true } }],
    });
    expect(found.get('item-1')).not.toHaveProperty('clip');
  });

  it('reads "synthetic" from the manifest entry of the file', async () => {
    await serve(
      1,
      1,
      (manifest) => {
        Object.assign((manifest.files as object[])[0]!, { synthetic: false });
      },
      {
        files: { 'audio/a.webm': 'clip' },
        pack: ({ items }) => Object.assign(items[0] as object, { audio: 'audio/a.webm' }),
      },
    );
    await installLatestPack('te-core');
    expect((await readActivePack('te-core'))![0]).toMatchObject({ clip: { synthetic: false } });
  });
});

describe('reading a large pack', () => {
  // More than one part, a part that ends on the limit, and one row more.
  it.each([READ_PART * 2, READ_PART * 2 + 1])('gives each of %i rows once', async (count) => {
    await serve(1, count);
    await installLatestPack('te-core', '/packs/');
    const ids = (await readActivePack('te-core'))!.map((record) => record.id);
    expect(ids).toEqual(Array.from({ length: count }, (_, i) => `item-${i}`).sort());
  });
});

// ADR-0002, content packs, rule 14: an app that stored fewer lists installed the version.
describe('a version with an old reader revision', () => {
  const withFestival = {
    pack: (pack: Record<string, unknown>) => {
      pack.festivals = [{ id: 'te-fest-a' }];
    },
    files: { 'audio/a.opus': 'clip' },
  };
  /** Install the version, then make its rows as an app before the list `festivals` left them. */
  async function installByOldApp(lists?: string[]) {
    await serve(1, 2, undefined, withFestival);
    await installLatestPack('te-core');
    const db = await openContentDb();
    await db.packItems.delete(['te-core', 1, 'te-fest-a']);
    await db.activePacks.update('te-core', { lists });
    db.close();
    await serve(1, 2, undefined, withFestival);
  }
  const ids = async () => (await readActivePack('te-core'))!.map((row) => row.id);
  const activeRow = async () => {
    const db = await openContentDb();
    const row = await db.activePacks.get('te-core');
    db.close();
    return row!;
  };
  const requested = () => vi.mocked(fetch).mock.calls.map(([url]) => new URL(String(url)).pathname);
  const OLD = ['item-0', 'item-1'];
  const ALL = [...OLD, 'te-fest-a'];
  const MANIFEST = '/packs/te-core/manifest.json';
  const PACK = '/packs/te-core/1/pack.json';

  it.each([
    ['no record', undefined],
    ['fewer lists', ['tracks', 'units', 'lessons', 'notes']],
  ])('installs the same version again, with %s', async (_, lists) => {
    await installByOldApp(lists);
    await expect(installLatestPack('te-core')).resolves.toBe('installed');
    expect(await ids()).toEqual(ALL);
    expect(requested()).toEqual([MANIFEST, PACK]);
    expect((await activeRow()).lists).toContain('festivals');

    // Once only: the next start needs the manifest and nothing else.
    await serve(1, 2, undefined, withFestival);
    await expect(installLatestPack('te-core')).resolves.toBe('already-installed');
    expect(requested()).toEqual([MANIFEST]);
  });

  // A reader that keeps rows in memory keeps them by this name, so it reads the new rows.
  it('gives the rows another name after it installs the version again', async () => {
    await installByOldApp(['tracks', 'units', 'lessons', 'notes']);
    const old = await readActiveRevision('te-core');
    expect(old).toBe('1 lessons,notes,tracks,units');
    await installLatestPack('te-core');
    const now = await readActiveRevision('te-core');
    expect(now).not.toBe(old);
    expect(now).toMatch(/^1 .*festivals/);
    expect(await readActiveVersion('te-core')).toBe(1);
  });

  it('gives no name with no installed pack', async () => {
    expect(await readActiveRevision('te-core')).toBeUndefined();
  });

  it('does so also for a call that names the version', async () => {
    await installByOldApp();
    await expect(installPack('te-core', 1)).resolves.toBe('installed');
    expect(await ids()).toEqual(ALL);
  });

  it('keeps a version that a newer app installed, with more lists', async () => {
    const lists = ['tracks', 'units', 'lessons', 'notes', 'festivals', 'a-later-list'];
    await installByOldApp(lists);
    await expect(installLatestPack('te-core')).resolves.toBe('already-installed');
    expect(requested()).toEqual([MANIFEST]);
  });

  it('keeps the old rows with no network, and tries again later', async () => {
    await installByOldApp();
    vi.stubGlobal('fetch', vi.fn().mockRejectedValue(new TypeError('offline')));
    await expect(installLatestPack('te-core')).rejects.toThrow('offline');
    expect(await ids()).toEqual(OLD);

    await serve(1, 2, undefined, withFestival);
    await expect(installLatestPack('te-core')).resolves.toBe('installed');
    expect(await ids()).toEqual(ALL);
  });

  it('keeps the old rows when the pack file does not match the manifest', async () => {
    await installByOldApp();
    await serve(1, 2, (manifest) => (manifest.sha256 = '0'.repeat(64)), withFestival);
    await expect(installLatestPack('te-core')).rejects.toThrow('hash mismatch');
    expect(await ids()).toEqual(OLD);
    expect((await activeRow()).lists).toBeUndefined();
  });

  it('keeps the old rows when the write of the new rows fails', async () => {
    await installByOldApp();
    const put = IDBObjectStore.prototype.put;
    const spy = vi.spyOn(IDBObjectStore.prototype, 'put').mockImplementation(function (
      this: IDBObjectStore,
      ...args
    ) {
      if (this.name === 'activePacks') throw new DOMException('full', 'QuotaExceededError');
      return put.apply(this, args);
    });
    await expect(installLatestPack('te-core')).rejects.toThrow('full');
    spy.mockRestore();
    expect(await ids()).toEqual(OLD);
    expect((await activeRow()).lists).toBeUndefined();
    expect(store.get('ot-pack-te-core-v1')?.size).toBe(1);
  });

  it('changes nothing when the manifest of the version lists other files', async () => {
    await installByOldApp();
    await serve(1, 2, undefined, { ...withFestival, files: { 'audio/a.opus': 'other clip' } });
    await expect(installLatestPack('te-core')).resolves.toBe('already-installed');
    expect(await ids()).toEqual(OLD);
    expect(requested()).toEqual([MANIFEST]);
  });
});
