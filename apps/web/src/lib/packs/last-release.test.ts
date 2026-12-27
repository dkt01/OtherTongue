/**
 * Does the app of the last release accept a pack of this commit? The test takes the pack installer
 * from the last release tag and gives it a pack that has the list `festivals` (festival spec
 * section 5, rule 6). If this test fails, an installed app refuses the new pack: raise
 * `PACK_SCHEMA_VERSION` (`packages/content-tools/src/pack/format.ts`), or keep the pack as the
 * last release reads it. See docs/building.md, "Pack format and the last release".
 *
 * The old installer stores the lists that it knows and drops each list that it does not know. So the
 * test also starts the app of this commit on the same database, and checks that this app then has
 * each list. If the release lacks a list, the app installs the same pack version again (ADR-0002,
 * "Content packs", rule 14). A release that has each list needs no second install.
 */
import 'fake-indexeddb/auto';
import { execFileSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, rmSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { installLatestPack, readActivePack } from './packs';

// `URL` is the class of the test DOM here, and `fileURLToPath` needs a string or a Node URL.
const appDir = join(dirname(fileURLToPath(import.meta.url)), '..', '..', '..');
const repoDir = join(appDir, '..', '..');
/** The paths of the tag that the installer needs: its modules and the app version. */
const RELEASE_PATHS = ['apps/web/src/lib', 'apps/web/package.json'];
const PACK_ID = 'te-core';
/** No signing key: the test is about the pack format, not about the signature. */
const NO_KEYS = { keys: [], minVersions: {} };

interface Installer {
  installPack(
    packId: string,
    version: number,
    base?: string,
    afterChunk?: () => Promise<void>,
    trust?: typeof NO_KEYS,
  ): Promise<'installed' | 'already-installed'>;
  readActivePack(
    packId: string,
    trust?: typeof NO_KEYS,
  ): Promise<Record<string, unknown>[] | undefined>;
}

interface Fixture {
  manifest: string;
  pack: string;
  assets: { path: string; base64: string }[];
}

const git = (args: string[], env: NodeJS.ProcessEnv = process.env): string =>
  execFileSync('git', args, { cwd: repoDir, encoding: 'utf8', env, stdio: 'pipe' });

/** The newest release tag that this commit has in its history. */
function lastReleaseTag(): string {
  try {
    return git(['describe', '--tags', '--abbrev=0', '--match', 'v[0-9]*', 'HEAD']).trim();
  } catch (cause) {
    throw new Error(
      'No release tag (v*) is in the history of this commit, so the test cannot get the app of the last release. Run "git fetch --tags origin". A shallow clone needs "git fetch --unshallow".',
      { cause },
    );
  }
}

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
      match: async (url: string) => entries.get(url)?.clone(),
      keys: async () => [...entries.keys()].map((url) => ({ url })),
      delete: async (request: Request) => entries.delete(request.url),
    };
  },
};
/** One lock that never waits: the test makes one request at a time. */
const locks = { request: (_name: string, task: (lock: object) => Promise<unknown>) => task({}) };

/** Serve the files of a pack to the installer. */
function serve(manifest: string, pack: string, assets: Fixture['assets']): void {
  const { version } = JSON.parse(manifest) as { version: number };
  vi.stubGlobal(
    'fetch',
    vi.fn(async (url: URL) => {
      const path = new URL(url).pathname;
      if (path === `/packs/${PACK_ID}/manifest.json`) return new Response(manifest);
      if (path === `/packs/${PACK_ID}/${version}/pack.json`) return new Response(pack);
      const asset = assets.find((a) => path === `/packs/${PACK_ID}/${version}/${a.path}`);
      return asset
        ? new Response(Buffer.from(asset.base64, 'base64'))
        : new Response(null, { status: 404 });
    }),
  );
}

describe('the app of the last release and a pack of this commit', () => {
  let tag = '';
  let folder = '';
  let installer: Installer;
  let fixture: Fixture;

  beforeAll(async () => {
    tag = lastReleaseTag();
    // Inside `apps/web`, so that the modules of the release find the packages of this checkout.
    // Git ignores `.vitest/`.
    mkdirSync(join(appDir, '.vitest'), { recursive: true });
    folder = mkdtempSync(join(appDir, '.vitest', 'last-release-'));
    // A temporary index: the index and the files of this checkout do not change.
    // No hooks: the `post-checkout` hook would run with its current directory in `folder`. A process
    // that it leaves behind (the metrics upload of `bd`) then stops the removal on Windows (EPERM).
    git(
      [
        '-c',
        'core.hooksPath=/dev/null',
        '--work-tree',
        folder,
        'checkout',
        tag,
        '--',
        ...RELEASE_PATHS,
      ],
      {
        ...process.env,
        GIT_INDEX_FILE: join(folder, 'index'),
      },
    );
    const module = join(folder, 'apps', 'web', 'src', 'lib', 'packs', 'packs.ts');
    installer = (await import(/* @vite-ignore */ pathToFileURL(module).href)) as Installer;
    fixture = JSON.parse(
      execFileSync(process.execPath, ['packages/content-tools/test/festival-pack-fixture.ts'], {
        cwd: repoDir,
        encoding: 'utf8',
        maxBuffer: 64 * 1024 * 1024,
      }),
    ) as Fixture;
  }, 120_000);

  afterAll(() => {
    if (folder !== '') rmSync(folder, { recursive: true, force: true });
  });

  beforeEach(() => {
    store.clear();
    vi.stubGlobal('caches', cacheApi);
    Object.defineProperty(navigator, 'locks', { configurable: true, value: locks });
  });
  afterEach(async () => {
    vi.unstubAllGlobals();
    // Each test starts with no installed pack. The release decides the name of its database.
    for (const { name } of await indexedDB.databases()) {
      await new Promise<void>((resolve, reject) => {
        const request = indexedDB.deleteDatabase(name ?? '');
        request.onsuccess = () => resolve();
        request.onerror = () => reject(request.error);
      });
    }
  });

  it('installs a pack that has the list festivals', async () => {
    const pack = JSON.parse(fixture.pack) as {
      items: { id: string }[];
      notes: { id: string }[];
      festivals: { id: string; culture_note: string }[];
    };
    const { version } = JSON.parse(fixture.manifest) as { version: number };
    expect(pack.festivals.length, 'the fixture pack has festivals').toBeGreaterThan(0);

    serve(fixture.manifest, fixture.pack, fixture.assets);
    const result = await installer.installPack(PACK_ID, version, undefined, undefined, NO_KEYS);
    expect(result, `the app of ${tag} accepts the pack`).toBe('installed');

    // The old app reads the records that it knows. The culture note of a festival is one of them.
    const rows = await installer.readActivePack(PACK_ID, NO_KEYS);
    const ids = new Set((rows ?? []).map((row) => row.id));
    for (const item of pack.items) expect(ids.has(item.id), item.id).toBe(true);
    for (const festival of pack.festivals) {
      expect(ids.has(festival.culture_note), festival.culture_note).toBe(true);
    }
  });

  it('gets each list when the app of this commit starts on the same database', async () => {
    const pack = JSON.parse(fixture.pack) as Record<string, unknown> & {
      festivals: { id: string }[];
    };
    const { version } = JSON.parse(fixture.manifest) as { version: number };
    serve(fixture.manifest, fixture.pack, fixture.assets);
    await installer.installPack(PACK_ID, version, undefined, undefined, NO_KEYS);

    // The app of this commit reads the install of the old app, before it changes anything.
    const before = (await readActivePack(PACK_ID, NO_KEYS)) ?? [];
    expect(before.length, `the install of ${tag}`).toBeGreaterThan(0);

    // The app start of this commit does this call. A new stub, to record its requests only.
    serve(fixture.manifest, fixture.pack, fixture.assets);
    await installLatestPack(PACK_ID, undefined, NO_KEYS);
    const requested = vi.mocked(fetch).mock.calls.map(([url]) => new URL(String(url)).pathname);
    const own = [`/packs/${PACK_ID}/manifest.json`, `/packs/${PACK_ID}/${version}/pack.json`];
    expect(
      requested.filter((path) => !own.includes(path)),
      'no asset file',
    ).toEqual([]);

    const rows = (await readActivePack(PACK_ID, NO_KEYS)) ?? [];
    const ids = new Set(rows.map((row) => row.id));
    const festivals = rows.filter((row) => row.type === 'festival').map((row) => row.id);
    expect(festivals.sort()).toEqual(pack.festivals.map((festival) => festival.id).sort());
    // Each list of the pack, so that a new list of the pack build cannot stay out of the app.
    for (const [list, records] of Object.entries(pack).filter(([, value]) => Array.isArray(value)))
      for (const { id } of records as { id: string }[])
        expect(ids.has(id), `${list}: ${id}`).toBe(true);
  });

  it('refuses a pack with a higher format version, so the test can fail', async () => {
    const manifest = { ...JSON.parse(fixture.manifest), schemaVersion: 2 } as { version: number };
    serve(JSON.stringify(manifest), fixture.pack, fixture.assets);
    await expect(
      installer.installPack(PACK_ID, manifest.version, undefined, undefined, NO_KEYS),
    ).rejects.toThrow('Invalid or incompatible pack manifest');
  });
});
