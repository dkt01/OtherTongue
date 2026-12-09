import { expect, test, type Page } from '@playwright/test';
import { waitForServiceWorker } from './lib/service-worker';

// ADR-0002, "Service worker caching" and test 2.

const PACK_CACHE = 'ot-pack-audio-te-test-v1';
const CLIP = '/packs/te-test/1/audio/amma.opus';
const WORD = 'అమ్మ';

async function loadOnce(page: Page) {
  await page.goto('/');
  await waitForServiceWorker(page);
}

/**
 * Puts one pack where ADR-0002 keeps it: items in `ot-content`, files in an `ot-pack-` cache.
 * This is a stand-in written with the browser APIs, because the app cannot install a pack yet
 * (bead OtherTongue-uei.29). That bead must replace it with a real install.
 */
async function installStandInPack(page: Page) {
  await page.evaluate(
    async ({ cacheName, clip, word }) => {
      const db = await new Promise<IDBDatabase>((resolve, reject) => {
        const request = indexedDB.open('ot-content');
        request.onupgradeneeded = () => {
          request.result.createObjectStore('activePacks');
          request.result.createObjectStore('packItems');
        };
        request.onsuccess = () => resolve(request.result);
        request.onerror = () => reject(request.error);
      });
      await new Promise<void>((resolve, reject) => {
        const tx = db.transaction(['activePacks', 'packItems'], 'readwrite');
        tx.objectStore('activePacks').put(1, 'te-test');
        tx.objectStore('packItems').put({ text: word }, 'te-test/1/te-lex-amma');
        tx.oncomplete = () => resolve();
        tx.onerror = () => reject(tx.error);
      });
      db.close();
      await (await caches.open(cacheName)).put(clip, new Response('clip bytes'));
    },
    { cacheName: PACK_CACHE, clip: CLIP, word: WORD },
  );
}

/** Reads the pack back: the active version, then its item and its file. */
function openStandInPack(page: Page) {
  return page.evaluate(
    async ({ cacheName, clip }) => {
      const wait = <T>(request: IDBRequest<T>) =>
        new Promise<T>((resolve, reject) => {
          request.onsuccess = () => resolve(request.result);
          request.onerror = () => reject(request.error);
        });
      const db = await wait(indexedDB.open('ot-content'));
      const get = (store: string, key: string) =>
        wait<unknown>(db.transaction(store).objectStore(store).get(key));
      const version = await get('activePacks', 'te-test');
      const item = await get('packItems', `te-test/${String(version)}/te-lex-amma`);
      db.close();
      const file = await (await caches.open(cacheName)).match(clip);
      return { version, item, file: await file?.text() };
    },
    { cacheName: PACK_CACHE, clip: CLIP },
  );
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
  await loadOnce(page);
  await installStandInPack(page);
  await context.setOffline(true);
  // The service worker fetches /api itself (NetworkOnly). If the offline mode did not reach it,
  // this request would succeed and the test would prove nothing.
  expect(await answers(page, '/api/v1/health')).toBe(false);

  await page.reload();
  await expect(page.getByRole('heading', { name: 'Other Tongue' })).toBeVisible();
  const fonts = await page.evaluate(async (text) => {
    const faces = await document.fonts.load("16px 'Noto Sans Telugu'", text);
    return faces.map((face) => face.status);
  }, WORD);
  expect(fonts).toEqual(['loaded']);
  expect(await openStandInPack(page)).toEqual({
    version: 1,
    item: { text: WORD },
    file: 'clip bytes',
  });
});

test('with no network, a new tab on any app path gets the app shell', async ({ page, context }) => {
  await loadOnce(page);
  await context.setOffline(true);

  const tab = await context.newPage();
  await tab.goto('/lessons/not-a-file?from=home');
  await expect(tab.getByRole('heading', { name: 'Other Tongue' })).toBeVisible();
});

test('the only cache that the service worker makes is the precache', async ({ page }) => {
  await loadOnce(page);
  // So pack clean-up, which deletes only `ot-pack-` caches, cannot delete the app shell.
  expect(await page.evaluate(() => caches.keys())).toEqual([
    expect.stringMatching(/^workbox-precache-/),
  ]);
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
