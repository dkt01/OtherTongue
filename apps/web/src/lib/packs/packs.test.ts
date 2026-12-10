import 'fake-indexeddb/auto';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { version as appVersion } from '../../../package.json';
import { openContentDb } from './db';
import {
  cleanupPacks,
  initializePacks,
  installLatestPack,
  installPack,
  readActivePack,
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
      match: async (url: string) => entries.get(url),
      keys: async () => [...entries.keys()].map((url) => ({ url })),
      delete: async (request: Request) => entries.delete(request.url),
    };
  },
};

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
  Object.defineProperty(navigator, 'locks', {
    configurable: true,
    value: { request: async (_name: string, fn: () => Promise<unknown>) => fn() },
  });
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
  it('recovers staging and never exposes a partially staged version', async () => {
    await serve(1);
    await installPack('te-core', 1);
    await serve(2, 501);
    await expect(
      installPack('te-core', 2, '/packs/', async () => {
        expect((await readActivePack('te-core'))?.map((i) => i.text)).toEqual(['v1', 'v1']);
        throw new Error('tab closed');
      }),
    ).rejects.toThrow('tab closed');
    await recoverPacks();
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

  it('rejects an invalid later asset without writing rows or cached files', async () => {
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
      expect(await db.packs.count()).toBe(1);
      expect(await db.packItems.count()).toBe(2);
      db.close();
      expect([...store.keys()]).toEqual(['ot-pack-te-core-v1']);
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
      vi.fn(async () => new Response('x'.repeat(256 * 1024 + 1))),
    );
    await expect(installLatestPack('te-core')).rejects.toThrow('size mismatch');
    await serve(1, 2, (m) => {
      m.files = [
        { path: 'audio/a.opus', byteLength: 32 * 1024 * 1024 + 1, sha256: '0'.repeat(64) },
      ];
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

  it('times out and aborts a stalled response', async () => {
    const realSetTimeout = globalThis.setTimeout;
    const timer = vi
      .spyOn(globalThis, 'setTimeout')
      .mockImplementation((handler, delay, ...args) =>
        realSetTimeout(handler, delay === 30_000 ? 5 : delay, ...args),
      );
    try {
      vi.stubGlobal(
        'fetch',
        vi.fn(() => new Promise<Response>(() => {})),
      );
      await expect(installLatestPack('te-core')).rejects.toThrow('timed out');
      expect(vi.mocked(fetch).mock.calls[0]?.[1]?.signal?.aborted).toBe(true);
    } finally {
      timer.mockRestore();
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
      'more than 1,024 files',
      (m) => {
        m.files = Array.from({ length: 1025 }, (_, i) => ({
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

  // The longer timeout is for a busy machine: 1,024 files can take more than the 5 s default.
  it('accepts a manifest with 1,024 files', async () => {
    const files = Object.fromEntries(Array.from({ length: 1024 }, (_, i) => [`a/f${i}x`, '']));
    await serve(1, 2, undefined, { files });
    await expect(installPack('te-core', 1)).resolves.toBe('installed');
  }, 60_000);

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
    // The limit is 256 KiB: five chunks of 64 KiB pass it.
    expect(pulled).toBeLessThanOrEqual(6);
  });
});
