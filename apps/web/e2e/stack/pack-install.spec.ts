// The PWA installs a signed pack from Caddy (docs/deploy.md, "Content pack files"). Nothing is
// stubbed: the app and the headers come from the Caddy image. The app checks the signature with the
// key of this run, which scripts/stack-e2e.mjs puts in the key list of the app build.
import { createPublicKey, verify } from 'node:crypto';
import { expect, test, type Page, type Request } from '@playwright/test';
import { testTimeouts } from '../lib/timeouts';

const PACK = '/packs/te-core';
const IMMUTABLE = 'public, max-age=31536000, immutable';

/** The installed version of the pack and its records, or null while there is none. */
const installed = (page: Page) =>
  page.evaluate(async () => {
    // Opening a database that does not exist would create it, without the app's tables.
    if (!(await indexedDB.databases()).some((db) => db.name === 'ot-content')) return null;
    const result = <T>(request: IDBRequest<T>) =>
      new Promise<T>((resolve, reject) => {
        request.onsuccess = () => resolve(request.result);
        request.onerror = () => reject(request.error);
      });
    const db = await result(indexedDB.open('ot-content'));
    try {
      const tx = db.transaction(['activePacks', 'packs', 'packItems']);
      const [active, packs, items] = await Promise.all([
        result(tx.objectStore('activePacks').get('te-core')),
        result(tx.objectStore('packs').getAll()),
        result(tx.objectStore('packItems').getAll()),
      ]);
      if (!active) return null;
      return {
        version: active.version as number,
        state: packs.find((row) => row.version === active.version)?.state as string,
        records: items.length,
        caches: (await caches.keys()).filter((name) => name.startsWith('ot-pack-')),
      };
    } finally {
      db.close();
    }
  });

// Each step of the app has a limit below the test limit. So a step that fails leaves time for the
// report in its error message (bead OtherTongue-ju2s).
const LOAD_MS = 30_000;
const INSTALL_MS = 60_000;
const READ_MS = 5_000;

/** The value of one read for the report, or why there is none. A read cannot hang the report. */
async function bounded(read: Promise<unknown>): Promise<string> {
  let timer: NodeJS.Timeout | undefined;
  const late = new Promise((resolve) => {
    timer = setTimeout(resolve, READ_MS, `no answer in ${READ_MS} ms`);
  });
  try {
    return JSON.stringify(await Promise.race([read, late]));
  } catch (error) {
    return `read failed: ${(error as Error).message}`;
  } finally {
    clearTimeout(timer);
  }
}

/** The rows of `ot-content`, also while no version is active. It does not create the database. */
const contentRows = (page: Page) =>
  page.evaluate(async () => {
    if (!(await indexedDB.databases()).some((db) => db.name === 'ot-content')) return 'no database';
    const result = <T>(request: IDBRequest<T>) =>
      new Promise<T>((resolve, reject) => {
        request.onsuccess = () => resolve(request.result);
        request.onerror = () => reject(request.error);
      });
    const opening = indexedDB.open('ot-content');
    opening.onupgradeneeded = () => opening.transaction?.abort();
    const db = await result(opening);
    try {
      const tx = db.transaction(['activePacks', 'packs', 'packItems']);
      const [active, packs, items] = await Promise.all([
        result(tx.objectStore('activePacks').getAll()),
        result(tx.objectStore('packs').getAll()),
        result(tx.objectStore('packItems').count()),
      ]);
      return {
        active: active.map(({ packId, version }) => ({ packId, version })),
        packs: packs.map(({ packId, version, state, signed }) => ({
          packId,
          version,
          state,
          signed,
        })),
        items,
      };
    } finally {
      db.close();
    }
  });

/** What the app did from now on: its pack requests and the problems that the browser saw. */
function watch(page: Page) {
  const since = Date.now();
  const at = () => `+${((Date.now() - since) / 1000).toFixed(1)}s`;
  const packs = new Map<
    Request,
    { path: string; sent: string; status?: number; cache?: string; end?: string }
  >();
  const problems: string[] = [];
  const problem = (text: string) => problems.push(`${at()} ${text.slice(0, 300)}`);
  page.on('request', (request) => {
    const { pathname } = new URL(request.url());
    if (pathname.startsWith(`${PACK}/`)) packs.set(request, { path: pathname, sent: at() });
  });
  page.on('response', (response) => {
    const entry = packs.get(response.request());
    if (entry) {
      entry.status = response.status();
      entry.cache = response.headers()['cache-control'];
    }
  });
  page.on('requestfinished', (request) => {
    const entry = packs.get(request);
    if (entry) entry.end = `done ${at()}`;
  });
  page.on('requestfailed', (request) => {
    const failure = `failed ${at()}: ${request.failure()?.errorText}`;
    const entry = packs.get(request);
    if (entry) entry.end = failure;
    else problem(`request ${request.url()} ${failure}`);
  });
  page.on('console', (message) => {
    if (message.type() === 'error' || message.type() === 'warning')
      problem(`console ${message.type()}: ${message.text()}`);
  });
  page.on('pageerror', (error) => problem(`page error: ${error.message}`));

  const report = async () => {
    const reads = {
      databases: page.evaluate(async () => (await indexedDB.databases()).map((db) => db.name)),
      'ot-content': contentRows(page),
      caches: page.evaluate(() => caches.keys()),
      'web locks': page.evaluate(async () => {
        const { held, pending } = await navigator.locks.query();
        return { held: held?.map((l) => l.name), pending: pending?.map((l) => l.name) };
      }),
      'page text': page.evaluate(() => document.body.innerText.slice(0, 600)),
    };
    const values = await Promise.all(Object.values(reads).map(bounded));
    const requests = [...packs.values()].map(
      (r) => `${r.sent} ${r.path} -> ${r.status ?? 'no response'}, ${r.end ?? 'not finished'}`,
    );
    return [
      `State of the app at ${at()} after the page load started:`,
      ...Object.keys(reads).map((name, i) => `  ${name}: ${values[i]}`),
      'Pack requests of the app:',
      ...(requests.length ? requests : ['none']).map((line) => `  ${line}`),
      'Console, page errors and other failed requests:',
      ...(problems.length ? problems.slice(-30) : ['none']).map((line) => `  ${line}`),
    ].join('\n');
  };
  return { packs, report };
}

test('the PWA installs a signed pack that Caddy serves', async ({ page, request }) => {
  test.setTimeout(2 * testTimeouts.timeout);
  const served = await request.get(`${PACK}/manifest.json`);
  expect(served.status()).toBe(200);
  expect(served.headers()['cache-control']).toBe('no-store');
  const manifestBytes = await served.body();
  const manifest = JSON.parse(manifestBytes.toString()) as {
    version: number;
    itemCount: number;
    files: { path: string }[];
  };

  // The signature that the app checks: over these manifest bytes, with the key of this run.
  const signature = await request.get(`${PACK}/manifest.sig`);
  expect(signature.status()).toBe(200);
  expect(signature.headers()['cache-control']).toBe('no-store');
  const x = Buffer.from(process.env.OT_STACK_PUBLIC_KEY ?? '', 'base64').toString('base64url');
  const key = createPublicKey({ key: { kty: 'OKP', crv: 'Ed25519', x }, format: 'jwk' });
  const signed = Buffer.concat([Buffer.from('othertongue-pack-manifest-v1\0'), manifestBytes]);
  expect(verify(null, signed, key, await signature.body())).toBe(true);

  for (const path of ['pack.json', ...manifest.files.map((file) => file.path)]) {
    const file = await request.get(`${PACK}/${manifest.version}/${path}`);
    expect(file.status(), path).toBe(200);
    expect(file.headers()['cache-control'], path).toBe(IMMUTABLE);
  }

  // What the app itself gets.
  const app = watch(page);
  try {
    await page.goto('/', { timeout: LOAD_MS });
    // A first visit installs no pack before the first action of the learner.
    await page.getByLabel('Username').fill('learner', { timeout: LOAD_MS });
    const last: { state?: Awaited<ReturnType<typeof installed>> } = {};
    await expect
      .poll(async () => (last.state = await installed(page)), { timeout: INSTALL_MS })
      .toMatchObject({
        version: manifest.version,
        state: 'ready',
        caches: expect.arrayContaining([`ot-pack-te-core-v${manifest.version}`]),
      });
    expect(last.state?.records).toBeGreaterThanOrEqual(manifest.itemCount);
    const seen = [...app.packs.values()].map((r) => [r.path, r.status, r.cache]);
    expect(seen).toContainEqual([`${PACK}/manifest.json`, 200, 'no-store']);
    expect(seen).toContainEqual([`${PACK}/manifest.sig`, 200, 'no-store']);
    expect(seen).toContainEqual([`${PACK}/${manifest.version}/pack.json`, 200, IMMUTABLE]);
  } catch (error) {
    throw new Error(`${(error as Error).message}\n\n${await app.report()}`, { cause: error });
  }
});
