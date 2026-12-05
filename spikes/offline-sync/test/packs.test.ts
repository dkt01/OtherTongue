import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  buildPack,
  DowngradeError,
  gcRetiredPacks,
  getActiveItem,
  installPack,
  IntegrityError,
  listPacks,
  recoverPacks,
  type PackFile,
} from '../src/packs.ts';
import { newDevice } from './helpers.ts';

function makePack(version: number, count: number): PackFile {
  return {
    packId: 'te-core',
    version,
    items: Array.from({ length: count }, (_, i) => ({
      itemId: `lex-${i}`,
      kind: 'lexeme',
      data: { te: 'అమ్మ', roman: 'amma', gloss: `mother (v${version})` },
    })),
  };
}

const glossOf = async (db: Parameters<typeof getActiveItem>[0], id = 'lex-0') =>
  ((await getActiveItem(db, 'te-core', id))?.data as { gloss: string } | undefined)?.gloss;

test('packs: install v1, then upgrade to v2; v1 stays until GC', async () => {
  const { db } = newDevice();
  const v1 = await buildPack(makePack(1, 1200));
  assert.equal(await installPack(db, v1.manifest, v1.bytes), 'installed');
  assert.equal(await glossOf(db), 'mother (v1)');

  const v2 = await buildPack(makePack(2, 1300));
  assert.equal(await installPack(db, v2.manifest, v2.bytes), 'installed');
  assert.equal(await glossOf(db), 'mother (v2)');
  assert.equal(await glossOf(db, 'lex-1250'), 'mother (v2)');

  const states = (await listPacks(db)).map((p) => `${p.version}:${p.state}`).sort();
  assert.deepEqual(states, ['1:retired', '2:ready']);
  assert.equal(await gcRetiredPacks(db), 1);
  assert.equal(await db.packItems.count(), 1300);
});

test('packs: same version twice is a no-op; older version is refused', async () => {
  const { db } = newDevice();
  const v1 = await buildPack(makePack(1, 10));
  const v2 = await buildPack(makePack(2, 10));
  await installPack(db, v2.manifest, v2.bytes);
  assert.equal(await installPack(db, v2.manifest, v2.bytes), 'already-installed');
  await assert.rejects(installPack(db, v1.manifest, v1.bytes), DowngradeError);
});

test('packs: tampered bytes are refused before any write', async () => {
  const { db } = newDevice();
  const v1 = await buildPack(makePack(1, 10));
  await installPack(db, v1.manifest, v1.bytes);
  const v2 = await buildPack(makePack(2, 10));
  const tampered = v2.bytes.slice();
  tampered[tampered.length - 5] = tampered[tampered.length - 5]! ^ 0x01;
  await assert.rejects(installPack(db, v2.manifest, tampered), IntegrityError);
  await assert.rejects(installPack(db, v2.manifest, v2.bytes.slice(0, -1)), IntegrityError);
  assert.equal(await glossOf(db), 'mother (v1)');
  assert.deepEqual((await listPacks(db)).map((p) => p.version), [1]);
});

test('packs: interrupted upgrade leaves v1 active and complete; restart recovers; retry succeeds', async () => {
  const dev = newDevice();
  const v1 = await buildPack(makePack(1, 1000));
  await installPack(dev.db, v1.manifest, v1.bytes);
  const v2 = await buildPack(makePack(2, 1000));

  // Kill the "tab" after 3 of 10 chunks are stored.
  let readsDuringStaging: (string | undefined)[] = [];
  await assert.rejects(
    installPack(dev.db, v2.manifest, v2.bytes, {
      chunkSize: 100,
      afterChunk: async (stored) => {
        readsDuringStaging.push(await glossOf(dev.db));
        if (stored === 300) throw new Error('simulated tab kill');
      },
    }),
    /simulated tab kill/,
  );
  assert.deepEqual(readsDuringStaging, ['mother (v1)', 'mother (v1)', 'mother (v1)']);
  assert.equal(await glossOf(dev.db), 'mother (v1)');

  // Restart: new Dexie instance on the same storage.
  const db = await dev.restart();
  assert.equal(await glossOf(db), 'mother (v1)');
  assert.equal(await db.packItems.where('[packId+version]').equals(['te-core', 1]).count(), 1000);
  assert.equal(await recoverPacks(db), 1);
  assert.equal(await db.packItems.where('[packId+version]').equals(['te-core', 2]).count(), 0);

  readsDuringStaging = [];
  assert.equal(await installPack(db, v2.manifest, v2.bytes, { chunkSize: 100 }), 'installed');
  assert.equal(await glossOf(db), 'mother (v2)');
});

test('packs: failure inside the activation transaction rolls back completely', async () => {
  const { db } = newDevice();
  const v1 = await buildPack(makePack(1, 50));
  await installPack(db, v1.manifest, v1.bytes);
  const v2 = await buildPack(makePack(2, 50));
  await assert.rejects(
    installPack(db, v2.manifest, v2.bytes, {
      beforeActivate: () => {
        throw new Error('abort during flip');
      },
    }),
    /abort during flip/,
  );
  assert.equal(await glossOf(db), 'mother (v1)');
  const states = Object.fromEntries((await listPacks(db)).map((p) => [p.version, p.state]));
  assert.deepEqual(states, { 1: 'ready', 2: 'staging' });
  assert.deepEqual(await db.activePacks.get('te-core'), { packId: 'te-core', version: 1 });
});

test('packs: Telugu text survives the round trip byte-exact', async () => {
  const { db } = newDevice();
  const te = 'క్ష్మ తెలుగు అమ్మ్మ'; // conjuncts + virama sequences
  const p = await buildPack({ packId: 'te-core', version: 1, items: [{ itemId: 'x', kind: 'lexeme', data: { te } }] });
  await installPack(db, p.manifest, p.bytes);
  const item = await getActiveItem(db, 'te-core', 'x');
  assert.equal((item?.data as { te: string }).te, te);
});
