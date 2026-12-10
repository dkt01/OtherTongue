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

async function serve(
  version: number,
  count = 2,
  change?: (manifest: Record<string, unknown>) => void,
) {
  const items = Array.from({ length: count }, (_, i) => ({
    id: `item-${i}`,
    type: 'lexeme',
    text: `v${version}`,
  }));
  const data = JSON.stringify({ packId: 'te-core', version, schemaVersion: 1, items });
  const bytes = new TextEncoder().encode(data);
  const digest = await crypto.subtle.digest('SHA-256', bytes);
  const sha256 = Array.from(new Uint8Array(digest), (b) => b.toString(16).padStart(2, '0')).join(
    '',
  );
  const manifest: Record<string, unknown> = {
    packId: 'te-core',
    version,
    schemaVersion: 1,
    minAppVersion: '0.1.0',
    byteLength: bytes.length,
    sha256,
    itemCount: count,
    files: [],
  };
  change?.(manifest);
  vi.stubGlobal(
    'fetch',
    vi.fn(
      async (url: URL) =>
        new Response(String(url).endsWith('manifest.json') ? JSON.stringify(manifest) : data),
    ),
  );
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
});
