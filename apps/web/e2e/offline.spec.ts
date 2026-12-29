import { createHash } from 'node:crypto';
import { expect, test, type Page } from '@playwright/test';
import { waitForServiceWorker } from './lib/service-worker';
import { SIGNED_OUT } from './lib/signed-in';

// ADR-0002, "Service worker caching" and test 2.

const CLIP = '/packs/te-core/1/audio/amma.opus';
const WORD = 'అమ్మ';

async function loadOnce(page: Page) {
  await page.goto('/');
  await waitForServiceWorker(page);
}

/** Serve a pack through the real installer, with a verified audio file. */
async function serveTestPack(page: Page, version = 1) {
  const pack = JSON.stringify({
    packId: 'te-core',
    version,
    schemaVersion: 1,
    items: [{ id: 'te-lex-amma', text: WORD }],
  });
  const clip = 'clip bytes';
  const hash = (text: string) => createHash('sha256').update(text).digest('hex');
  const manifest = {
    packId: 'te-core',
    version,
    schemaVersion: 1,
    minAppVersion: '0.1.0',
    byteLength: Buffer.byteLength(pack),
    sha256: hash(pack),
    itemCount: 1,
    files: [{ path: 'audio/amma.opus', byteLength: Buffer.byteLength(clip), sha256: hash(clip) }],
  };
  await page.route('**/packs/te-core/**', async (route) => {
    const url = route.request().url();
    await route.fulfill({
      status: 200,
      body: url.endsWith('manifest.json')
        ? JSON.stringify(manifest)
        : url.endsWith('pack.json')
          ? pack
          : clip,
    });
  });
}

/** `false` if the request fails, as it must with no network. */
const answers = (page: Page, path: string) =>
  page.evaluate(
    (url) =>
      fetch(url).then(
        () => true,
        () => false,
      ),
    path,
  );

test('with no network, the app shell, the font and a pack open after a reload', async ({
  page,
  context,
}) => {
  await serveTestPack(page);
  await loadOnce(page);
  await expect
    .poll(() => page.evaluate(async () => (await window.otPacks!()).readActivePack('te-core')))
    .toEqual([{ id: 'te-lex-amma', text: WORD }]);
  await context.setOffline(true);
  // Keep the fixture route until offline mode is active, so no online install can fetch the real pack.
  await page.unroute('**/packs/te-core/**');
  // The service worker has no rule for these paths, so the requests go to the network. If the
  // offline mode were not active, they would succeed and the test would prove nothing.
  expect(await answers(page, '/api/v1/health')).toBe(false);
  expect(await answers(page, '/packs/te-core/manifest.json')).toBe(false);

  await page.reload();
  await expect(page.getByRole('heading', { level: 1, name: 'Learn' })).toBeVisible();
  const fonts = await page.evaluate(async (text) => {
    const faces = await document.fonts.load("16px 'Noto Sans Telugu'", text);
    return faces.map((face) => face.status);
  }, WORD);
  expect(fonts).toEqual(['loaded']);
  const installed = await page.evaluate(async (clip) => {
    const packs = await window.otPacks!();
    const items = await packs.readActivePack('te-core');
    const file = await (await caches.open('ot-pack-te-core-v1')).match(clip);
    return { items, file: await file?.text() };
  }, CLIP);
  expect(installed).toEqual({ items: [{ id: 'te-lex-amma', text: WORD }], file: 'clip bytes' });
});

test('an update copies an unchanged clip from the old cache', async ({ page }) => {
  await serveTestPack(page);
  await loadOnce(page);
  const installed = () =>
    page.evaluate(async () => (await window.otPacks!()).readActivePack('te-core'));
  await expect.poll(installed).toEqual([{ id: 'te-lex-amma', text: WORD }]);
  // Each load of the app checks for a new pack one time, and that check can start late. Start a
  // new load and wait for its check to end. If not, it can install version 2 before this test does.
  // Leave the page first, so that `checked` cannot match the check of the old load.
  await page.goto('about:blank');
  const checked = page.waitForResponse('**/packs/te-core/manifest.json');
  await page.goto('/');
  await checked;
  // The check takes this lock before it reads the manifest, so this waits for the check to end.
  await page.evaluate(() => navigator.locks.request('packs', () => {}));

  // A later route has priority. Do not remove the first one: the app could then reach the real pack.
  await serveTestPack(page, 2);
  const requests: string[] = [];
  // Only pack requests: the new load can still request other files.
  page.on('request', (request) => {
    const { pathname } = new URL(request.url());
    if (pathname.startsWith('/packs/')) requests.push(pathname);
  });
  const result = await page.evaluate(
    async (clip) => {
      const packs = await window.otPacks!();
      const outcome = await packs.installLatestPack('te-core');
      const file = await (await caches.open('ot-pack-te-core-v2')).match(clip);
      return { outcome, file: await file?.text() };
    },
    CLIP.replace('/1/', '/2/'),
  );
  expect(result).toEqual({ outcome: 'installed', file: 'clip bytes' });
  expect(requests).toEqual(['/packs/te-core/manifest.json', '/packs/te-core/2/pack.json']);
});

test('with no network, a new tab on any app path gets the app shell', async ({ page, context }) => {
  await loadOnce(page);
  await context.setOffline(true);

  const tab = await context.newPage();
  await tab.goto('/lessons/not-a-file?from=home');
  await expect(tab.getByRole('heading', { level: 1, name: 'Learn' })).toBeVisible();
});

test('the only cache that the service worker makes is the precache', async ({ page }) => {
  await loadOnce(page);
  // So pack clean-up, which deletes only `ot-pack-` caches, cannot delete the app shell.
  expect(
    await page.evaluate(async () =>
      (await caches.keys()).filter((name) => !name.startsWith('ot-pack-')),
    ),
  ).toEqual([expect.stringMatching(/^workbox-precache-/)]);
});

test('no request to /api is answered from a cache', async ({ page, context }) => {
  const path = '/api/v1/health';
  const planted = 'from-a-cache';
  await loadOnce(page);
  // An online request first, so that a caching rule would have something to keep.
  expect(await answers(page, path)).toBe(true);
  const cached = await page.evaluate(async () => {
    const urls: string[] = [];
    for (const name of await caches.keys()) {
      for (const request of await (await caches.open(name)).keys()) urls.push(request.url);
    }
    return urls.filter((url) => new URL(url).pathname.startsWith('/api'));
  });
  expect(cached).toEqual([]);

  // Plant an answer in every cache. A rule that reads a cache would now return it.
  await page.evaluate(
    async ({ url, body }) => {
      for (const name of [...(await caches.keys()), 'planted']) {
        await (await caches.open(name)).put(url, new Response(body));
      }
    },
    { url: path, body: planted },
  );

  // The stub API (e2e/lib/api-stub.mjs) answers with a new body each time.
  const body = () => page.evaluate((url) => fetch(url).then((r) => r.text()), path);
  const [first, second] = [await body(), await body()];
  expect([first, second].every((text) => /^live \d+$/.test(text))).toBe(true);
  expect(second).not.toBe(first);

  await context.setOffline(true);
  expect(await answers(page, path)).toBe(false);
  // A navigation gets neither the planted answer nor the app shell.
  const tab = await context.newPage();
  await expect(tab.goto(path)).rejects.toThrow(/net::ERR_(FAILED|INTERNET_DISCONNECTED)/);
});

test('a second tab reads the installed pack while another tab installs', async ({
  page,
  context,
}) => {
  await serveTestPack(page);
  await loadOnce(page);
  const rows = [{ id: 'te-lex-amma', text: WORD }];
  await expect
    .poll(() => page.evaluate(async () => (await window.otPacks!()).readActivePack('te-core')))
    .toEqual(rows);
  // The first tab holds the lock, as a long download does, and never releases it.
  await page.evaluate(
    () =>
      new Promise<void>((held) => {
        void navigator.locks.request('packs', () => {
          held();
          return new Promise(() => {});
        });
      }),
  );
  const tab = await context.newPage();
  await tab.goto('/');
  expect(
    await tab.evaluate(async () => (await window.otPacks!()).readActivePack('te-core')),
  ).toEqual(rows);
});

test.describe('with nobody signed in', () => {
  test.use({ storageState: SIGNED_OUT });

  test('with no network, a cached first visit shows sign-in and makes no database', async ({
    page,
    context,
  }) => {
    await loadOnce(page);
    await context.setOffline(true);
    await page.reload();
    await expect(page.getByRole('heading', { level: 1 })).toHaveText('Sign in');
    expect(await page.evaluate(async () => (await indexedDB.databases()).length)).toBe(0);
  });
});
