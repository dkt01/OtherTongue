// The PWA installs a signed pack from Caddy (docs/deploy.md, "Content pack files"). Nothing is
// stubbed: the app and the headers come from the Caddy image. The app checks the signature with the
// key of this run, which scripts/stack-e2e.mjs puts in the key list of the app build.
import { createPublicKey, verify } from 'node:crypto';
import { expect, test, type Page } from '@playwright/test';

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

test('the PWA installs a signed pack that Caddy serves', async ({ page, request }) => {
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
  const seen: [string, number, string | undefined][] = [];
  page.on('response', (response) => {
    const { pathname } = new URL(response.url());
    if (pathname.startsWith(`${PACK}/`))
      seen.push([pathname, response.status(), response.headers()['cache-control']]);
  });
  await page.goto('/');
  // A first visit installs no pack before the first action of the learner.
  await page.getByLabel('Username').fill('learner');
  const last: { state?: Awaited<ReturnType<typeof installed>> } = {};
  await expect
    .poll(async () => (last.state = await installed(page)), { timeout: 60_000 })
    .toMatchObject({
      version: manifest.version,
      state: 'ready',
      caches: expect.arrayContaining([`ot-pack-te-core-v${manifest.version}`]),
    });
  expect(last.state?.records).toBeGreaterThanOrEqual(manifest.itemCount);
  expect(seen).toContainEqual([`${PACK}/manifest.json`, 200, 'no-store']);
  expect(seen).toContainEqual([`${PACK}/manifest.sig`, 200, 'no-store']);
  expect(seen).toContainEqual([`${PACK}/${manifest.version}/pack.json`, 200, IMMUTABLE]);
});
