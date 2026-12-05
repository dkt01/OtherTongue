import { test } from 'node:test';
import assert from 'node:assert/strict';
import type { AppDB } from '../src/db.ts';
import { appendEvent, getDeviceId, type UserEvent } from '../src/events.ts';
import { progressFromDb } from '../src/progress.ts';
import { FlakyTransport, memoryTransport, StubServer } from '../src/server.ts';
import { sync, syncStatus } from '../src/sync.ts';
import { newDevice, rng } from './helpers.ts';

const USER = 'user-1';

async function addLessonEvents(db: AppDB, deviceId: string, count: number, seed: number): Promise<UserEvent[]> {
  const rand = rng(seed);
  const out: UserEvent[] = [];
  for (let i = 0; i < count; i++) {
    const lessonId = `L${Math.floor(rand() * 10)}`;
    const e =
      rand() < 0.5
        ? await appendEvent(db, { userId: USER, deviceId }, 'lesson.started', { lessonId })
        : await appendEvent(db, { userId: USER, deviceId }, 'lesson.completed', { lessonId, score: Math.floor(rand() * 101) });
    out.push(e);
  }
  return out;
}

const idsOf = (events: UserEvent[]) => events.map((e) => e.id).sort();

function assertNoDuplicates(events: UserEvent[], label: string) {
  assert.equal(new Set(events.map((e) => e.id)).size, events.length, `${label}: duplicate IDs`);
}

// ---------------------------------------------------------------------------
// Acceptance criterion (OtherTongue-iq3.10):
// "Prototype survives offline edits then syncs without loss or duplicates."
// ---------------------------------------------------------------------------
test('AC: offline edits survive a restart, then sync through failures with no loss and no duplicates', async () => {
  const server = new StubServer();
  const dev = newDevice();
  const net = new FlakyTransport(memoryTransport(server, USER));
  const deviceId = await getDeviceId(dev.db);

  // 1. Offline: make 250 edits. Sync fails; nothing is lost.
  net.offline = true;
  const made = await addLessonEvents(dev.db, deviceId, 250, 1);
  const offlineRun = await sync(dev.db, net);
  assert.equal(offlineRun.complete, false);
  assert.match(offlineRun.error ?? '', /offline/);
  assert.equal((await syncStatus(dev.db)).pending, 250);

  // 2. Restart the app (new Dexie instance, same IndexedDB).
  const db = await dev.restart();
  assert.equal(await getDeviceId(db), deviceId, 'device ID survives restart');
  assert.equal(await db.events.count(), 250);
  assert.equal((await syncStatus(db)).pending, 250);
  const progressBefore = await progressFromDb(db);

  // 3. Online, but the network fails mid-batch in both hard ways.
  net.offline = false;
  net.setPlan(['ok', 'response-lost']); // batch 1 ok; batch 2 stored by server, ack lost
  const r1 = await sync(db, net, { batchSize: 100 });
  assert.equal(r1.complete, false);
  assert.equal(r1.pushed, 100);
  assert.equal(server.eventsFor(USER).length, 200, 'server stored batch 2 although the client saw an error');
  assert.equal((await syncStatus(db)).pending, 150, 'client still holds batch 2 in the outbox');

  net.setPlan(['request-lost']); // retry of batch 2 never arrives
  const r2 = await sync(db, net, { batchSize: 100 });
  assert.equal(r2.complete, false);
  assert.equal(server.eventsFor(USER).length, 200);

  // A second restart between failures, for good measure.
  const db2 = await dev.restart();
  net.setPlan([]); // network healthy
  const r3 = await sync(db2, net, { batchSize: 100 });
  assert.equal(r3.complete, true, r3.error);
  assert.equal(r3.duplicates, 100, 'server ignored the resent batch 2');
  assert.equal(r3.pushed, 50);

  // 4. No loss, no duplicates: server == local == what the user made.
  const serverEvents = server.eventsFor(USER);
  const localEvents = await db2.events.toArray();
  assertNoDuplicates(serverEvents, 'server');
  assertNoDuplicates(localEvents, 'local');
  assert.deepEqual(idsOf(serverEvents), idsOf(made));
  assert.deepEqual(idsOf(localEvents), idsOf(made));
  assert.ok(localEvents.every((e) => typeof e.serverSeq === 'number'), 'every local event has a server ack');
  assert.deepEqual(
    serverEvents.map((e) => e.serverSeq),
    Array.from({ length: 250 }, (_, i) => i + 1),
    'server sequence has no gaps',
  );
  const status = await syncStatus(db2);
  assert.equal(status.pending, 0);
  assert.equal(status.rejected, 0);
  assert.equal(status.cursor, 250);
  assert.ok(status.lastSuccessAt);

  // 5. Derived state did not change because of the sync.
  assert.deepStrictEqual(await progressFromDb(db2), progressBefore);

  // 6. A further sync is a no-op.
  const r4 = await sync(db2, net);
  assert.deepEqual([r4.complete, r4.pushed, r4.duplicates, r4.pulled], [true, 0, 0, 0]);
});

test('two devices, one user: offline edits on both converge to the same events and progress', async () => {
  const server = new StubServer();
  const A = newDevice();
  const B = newDevice();
  const netA = new FlakyTransport(memoryTransport(server, USER));
  const netB = new FlakyTransport(memoryTransport(server, USER));
  const idA = await getDeviceId(A.db);
  const idB = await getDeviceId(B.db);
  assert.notEqual(idA, idB);

  // Both online once with shared history.
  const shared = await addLessonEvents(A.db, idA, 30, 10);
  assert.ok((await sync(A.db, netA)).complete);
  assert.ok((await sync(B.db, netB)).complete);
  assert.equal(await B.db.events.count(), 30);

  // Both go offline and edit.
  netA.offline = netB.offline = true;
  const offA = await addLessonEvents(A.db, idA, 120, 11);
  const offB = await addLessonEvents(B.db, idB, 80, 12);
  await sync(A.db, netA);
  await sync(B.db, netB);
  await A.restart();
  await B.restart();

  // Reconnect with faults on both, interleaved.
  netA.offline = netB.offline = false;
  netA.setPlan(['response-lost']);
  netB.setPlan(['ok', 'request-lost']);
  await sync(A.db, netA, { batchSize: 50 });
  await sync(B.db, netB, { batchSize: 50 });
  netA.setPlan(['ok', 'ok', 'ok', 'response-lost']); // fails on the pull
  await sync(A.db, netA, { batchSize: 50 });
  netA.setPlan([]);
  netB.setPlan([]);
  assert.ok((await sync(B.db, netB, { batchSize: 50, pullLimit: 37 })).complete);
  assert.ok((await sync(A.db, netA, { batchSize: 50, pullLimit: 37 })).complete);
  assert.ok((await sync(B.db, netB)).complete); // B picks up A's late events

  const all = idsOf([...shared, ...offA, ...offB]);
  const evA = await A.db.events.toArray();
  const evB = await B.db.events.toArray();
  const evS = server.eventsFor(USER);
  for (const [label, evs] of [['A', evA], ['B', evB], ['server', evS]] as const) {
    assertNoDuplicates(evs, label);
    assert.deepEqual(idsOf(evs), all, `${label} has every event exactly once`);
  }
  assert.deepStrictEqual(await progressFromDb(A.db), await progressFromDb(B.db));
  assert.equal((await syncStatus(A.db)).pending, 0);
  assert.equal((await syncStatus(B.db)).pending, 0);
});

test('two tabs on one device sync at the same time: no duplicates, cursor only moves forward', async () => {
  const server = new StubServer();
  const dev = newDevice('shared-tabs');
  const deviceId = await getDeviceId(dev.db);
  await addLessonEvents(dev.db, deviceId, 120, 20);
  // Second tab: a second Dexie instance on the same storage, open at the same time.
  const { openDb } = await import('../src/db.ts');
  const { IDBKeyRange } = await import('fake-indexeddb');
  const tab2 = openDb('shared-tabs', { indexedDB: dev.factory, IDBKeyRange });
  const t = memoryTransport(server, USER);
  const [a, b] = await Promise.all([sync(dev.db, t, { batchSize: 25, pullLimit: 10 }), sync(tab2, t, { batchSize: 25, pullLimit: 10 })]);
  assert.ok(a.complete && b.complete);
  assert.equal(a.pushed + b.pushed, 120);
  assertNoDuplicates(server.eventsFor(USER), 'server');
  assert.equal(server.eventsFor(USER).length, 120);
  assert.equal(await dev.db.events.count(), 120);
  assert.equal((await syncStatus(dev.db)).cursor, 120);
  tab2.close();
});

test('server: idempotent on duplicate IDs; rejects ID reuse, wrong user, bad IDs', async () => {
  const server = new StubServer();
  const { db } = newDevice();
  const e = await appendEvent(db, { userId: USER, deviceId: 'd' }, 'lesson.started', { lessonId: 'L1' });
  assert.deepEqual(server.push(USER, { events: [e] }).accepted, [e.id]);
  assert.deepEqual(server.push(USER, { events: [e, e] }).duplicates, [e.id, e.id]);
  const tampered = { ...e, payload: { lessonId: 'L2' } };
  assert.deepEqual(server.push(USER, { events: [tampered] }).rejected, [{ id: e.id, reason: 'id_conflict' }]);
  assert.deepEqual(server.push('user-2', { events: [{ ...e, userId: 'user-2' }] }).rejected, [{ id: e.id, reason: 'id_conflict' }]);
  assert.deepEqual(server.push('user-2', { events: [e] }).rejected, [{ id: e.id, reason: 'wrong_user' }]);
  assert.deepEqual(server.push(USER, { events: [{ ...e, id: 'not-a-uuid' }] }).rejected, [{ id: 'not-a-uuid', reason: 'bad_id' }]);
  assert.equal(server.eventsFor(USER).length, 1);
  assert.equal(server.eventsFor('user-2').length, 0);
});

test('rejected events leave the push queue, stay local, and show in sync status', async () => {
  const server = new StubServer();
  const { db } = newDevice();
  const net = memoryTransport(server, USER);
  await appendEvent(db, { userId: USER, deviceId: 'd' }, 'lesson.started', { lessonId: 'L1' });
  await appendEvent(db, { userId: USER, deviceId: 'd' }, 'note', { text: 'x'.repeat(5000) }); // too large
  const r = await sync(db, net);
  assert.ok(r.complete);
  assert.deepEqual([r.pushed, r.rejected], [1, 1]);
  const s = await syncStatus(db);
  assert.deepEqual([s.pending, s.rejected], [0, 1]);
  assert.equal(await db.events.count(), 2, 'rejected event is kept locally, not deleted');
  const again = await sync(db, net);
  assert.equal(again.rejected, 0, 'not retried');
});
