import { createHash, generateKeyPairSync, sign, type KeyObject } from 'node:crypto';
import { expect, test, type Page } from '@playwright/test';

// ADR-0002 "Signature". This file runs in Chromium, Firefox and WebKit. It uses a pack ID that
// the app does not install itself, so that the start-up install does not touch these packs.
const PACK = 'zz-core';

// The app and its real keys stay as they are: each test gives the installer its own keys.
test.use({ serviceWorkers: 'block' });

const current = generateKeyPairSync('ed25519');
const next = generateKeyPairSync('ed25519');
const raw = (key: KeyObject) =>
  Buffer.from(key.export({ format: 'jwk' }).x!, 'base64url').toString('base64');
const trust = { keys: [raw(current.publicKey), raw(next.publicKey)], minVersions: {} };

interface Served {
  key?: KeyObject;
  /** The `packId` in the manifest. */
  packId?: string;
  /** Changes the manifest bytes after they are signed. */
  change?: (manifest: string) => string;
}

async function serve(
  page: Page,
  { key = current.privateKey, packId = PACK, change = (m) => m }: Served,
) {
  const pack = JSON.stringify({
    packId: PACK,
    version: 1,
    schemaVersion: 1,
    items: [{ id: 'a', text: 'అమ్మ' }],
  });
  const manifest = JSON.stringify({
    packId,
    version: 1,
    schemaVersion: 1,
    minAppVersion: '0.1.0',
    byteLength: Buffer.byteLength(pack),
    sha256: createHash('sha256').update(pack).digest('hex'),
    itemCount: 1,
    files: [],
  });
  const signature = sign(null, Buffer.from(`othertongue-pack-manifest-v1\0${manifest}`), key);
  await page.route(`**/packs/${PACK}/**`, (route) => {
    const url = route.request().url();
    return route.fulfill({
      body: url.endsWith('manifest.sig')
        ? signature
        : url.endsWith('manifest.json')
          ? change(manifest)
          : pack,
    });
  });
}

/** Runs the real installer, then reports the result and everything that it wrote. */
async function install(page: Page) {
  await page.goto('/');
  return page.evaluate(
    async ({ id, trust }) => {
      const packs = await window.otPacks!();
      const outcome = await packs.installPack(id, 1, '/packs/', undefined, trust).then(
        (result) => result,
        (error: Error) => error.message,
      );
      const caches_ = (await caches.keys()).filter((name) => name.startsWith(`ot-pack-${id}`));
      // Raw IndexedDB, so that the check does not use the code that it tests.
      const db = await new Promise<IDBDatabase>((resolve, reject) => {
        const open = indexedDB.open('ot-content');
        open.onsuccess = () => resolve(open.result);
        open.onerror = () => reject(open.error);
      });
      const rows = await Promise.all(
        ['packs', 'packItems', 'activePacks'].map(
          (table) =>
            new Promise<number>((resolve, reject) => {
              const all = db.transaction(table).objectStore(table).getAll();
              all.onsuccess = () => resolve(all.result.filter((row) => row.packId === id).length);
              all.onerror = () => reject(all.error);
            }),
        ),
      );
      db.close();
      return { outcome, rows, caches: caches_ };
    },
    { id: PACK, trust },
  );
}

const installed = { outcome: 'installed', rows: [1, 1, 1], caches: [`ot-pack-${PACK}-v1`] };
const nothing = (outcome: string) => ({ outcome, rows: [0, 0, 0], caches: [] });

test('a manifest signed with the current key installs', async ({ page }) => {
  await serve(page, {});
  expect(await install(page)).toEqual(installed);
});

test('a manifest signed with the next key installs', async ({ page }) => {
  await serve(page, { key: next.privateKey });
  expect(await install(page)).toEqual(installed);
});

test('a version installed without a signature check installs again, signed', async ({ page }) => {
  await serve(page, {});
  await page.goto('/');
  const result = await page.evaluate(
    async ({ id, trust }) => {
      const packs = await window.otPacks!();
      // As in Alpha 0: a build with no keys installs the pack.
      await packs.installPack(id, 1, '/packs/', undefined, { keys: [], minVersions: {} });
      const before = await packs.readActivePack(id, trust);
      const outcome = await packs.installPack(id, 1, '/packs/', undefined, trust);
      const after = await packs.readActivePack(id, trust);
      return { before: before?.length ?? 0, outcome, after: after?.length ?? 0 };
    },
    { id: PACK, trust },
  );
  expect(result).toEqual({ before: 0, outcome: 'installed', after: 1 });
});

test('a manifest with a bad signature writes nothing', async ({ page }) => {
  await serve(page, { key: generateKeyPairSync('ed25519').privateKey });
  expect(await install(page)).toEqual(nothing('Pack signature refused'));
});

test('a manifest with one changed byte writes nothing', async ({ page }) => {
  await serve(page, { change: (m) => m.replace('"0.1.0"', '"0.1.1"') });
  expect(await install(page)).toEqual(nothing('Pack signature refused'));
});

test('a signed manifest with a wrong packId writes nothing', async ({ page }) => {
  await serve(page, { packId: 'yy-core' });
  expect(await install(page)).toEqual(nothing('Invalid or incompatible pack manifest'));
});
