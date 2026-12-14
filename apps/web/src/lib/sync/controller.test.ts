// The sync of the signed-in user, with the real event log and a server in memory.
import 'fake-indexeddb/auto';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { fakeSyncServer } from '../../test/fake-sync-server';
import { openUserDb, userDbName } from '../events/db';
import { getEventLog, setEventLogUser } from '../events/log';
import { removeUser } from '../auth/user-data';
import { createSyncController } from './controller';
import { withSyncLock } from './loop';
import { createSyncStore, syncStatus, syncStore } from './store.svelte';

const ASHA = '00000000-0000-4000-8000-000000000001';
const RAVI = '00000000-0000-4000-8000-000000000002';
const started = { type: 'lesson.started', payload: { lessonId: 'l1' } } as const;

let session: string;
let server: ReturnType<typeof fakeSyncServer>;
let controller: ReturnType<typeof createSyncController>;
let store: ReturnType<typeof createSyncStore>;
let updateNeeded: boolean;
const auth = {
  expired: false,
  refresh: vi.fn(async () => {}),
  accountDeleted: vi.fn(async (userId: string) => {
    await setEventLogUser(null);
    await removeUser(userId);
  }),
};

beforeEach(() => {
  session = ASHA;
  server = fakeSyncServer(() => session);
  store = createSyncStore();
  updateNeeded = false;
  auth.expired = false;
  auth.refresh.mockReset();
  auth.accountDeleted.mockClear();
  controller = createSyncController({
    auth,
    api: server.api,
    store,
    log: getEventLog,
    updateNeeded: () => updateNeeded,
  });
});

afterEach(async () => {
  controller.user(null);
  await setEventLogUser(null);
  for (const { name } of await indexedDB.databases()) indexedDB.deleteDatabase(name!);
  vi.restoreAllMocks();
});

async function signIn(userId: string) {
  session = userId;
  await setEventLogUser(userId);
  controller.user(userId);
}

const counts = (part: object) => vi.waitFor(() => expect(store.counts).toMatchObject(part));

async function outbox(userId: string) {
  const db = await openUserDb(userId);
  const rows = await db.outbox.toArray();
  db.close();
  return rows;
}

describe('createSyncController', () => {
  it('syncs at the start and tells the pages', async () => {
    await setEventLogUser(ASHA);
    const event = await getEventLog().appendEvent(started);
    controller.user(ASHA);
    await counts({ pending: 0, cursor: 1, lastSuccessAt: expect.any(String) });
    expect(server.events.map((e) => e.id)).toEqual([event.id]);
    expect(store.syncing).toBe(false);
  });

  it('counts a new event at once', async () => {
    await signIn(ASHA);
    await counts({ lastSuccessAt: expect.any(String) });
    await getEventLog().appendEvent(started);
    await counts({ pending: 1 });
  });

  it('pulls the events of another device and says that the data changed', async () => {
    await server.api.push(
      [
        {
          id: '01890a5d-ac96-774b-bcce-b302099a8057',
          userId: ASHA,
          deviceId: 'd',
          type: 'lesson.completed',
          v: 1,
          occurredAt: '2026-12-13T10:00:00.000Z',
          payload: { lessonId: 'l1' },
        },
      ],
      new AbortController().signal,
    );
    await signIn(ASHA);
    await counts({ cursor: 1 });
    expect(store.version).toBe(1);
    expect((await getEventLog().progress())['lessons'].l1!.status).toBe('completed');
  });

  it.each([
    ['the user is offline', () => vi.spyOn(navigator, 'onLine', 'get').mockReturnValue(false)],
    ['the session ended', () => (auth.expired = true)],
    ['the build is too old', () => (updateNeeded = true)],
  ])('sends nothing while %s', async (_name, block) => {
    block();
    await signIn(ASHA);
    await counts({ pending: 0 });
    expect(server.pulls).toEqual([]);
  });

  it('stops at a 401, keeps the outbox and asks for the session again', async () => {
    await setEventLogUser(ASHA);
    await getEventLog().appendEvent(started);
    server.failures.push({ on: 'push', stop: { kind: 'unauthenticated' } });
    auth.refresh.mockImplementation(async () => void (auth.expired = true));
    controller.user(ASHA);
    await vi.waitFor(() => expect(auth.refresh).toHaveBeenCalledOnce());
    await counts({ pending: 1 });
    await controller.resume();
    expect(server.pushes).toHaveLength(1);

    auth.expired = false;
    await controller.resume();
    await counts({ pending: 0 });
  });

  it('tries again after a 401 when the server still has the session', async () => {
    // The shortest wait before the next try.
    vi.spyOn(Math, 'random').mockReturnValue(0);
    await setEventLogUser(ASHA);
    await getEventLog().appendEvent(started);
    server.failures.push({ on: 'push', stop: { kind: 'unauthenticated' } });
    controller.user(ASHA);
    await vi.waitFor(() => expect(server.pushes).toHaveLength(2), { timeout: 4000 });
    expect(auth.refresh).toHaveBeenCalledOnce();
    await counts({ pending: 0 });
  });

  it('says that it cannot read the sync state when the database does not open', async () => {
    vi.spyOn(console, 'warn').mockImplementation(() => {});
    const broken = createSyncController({
      auth,
      api: server.api,
      store,
      log: () => ({ database: () => Promise.reject(new Error('blocked')) }) as never,
      updateNeeded: () => false,
    });
    broken.user(ASHA);
    await vi.waitFor(() => expect(store.failed).toBe(true));
    expect(store.counts).toBeNull();
    broken.user(null);
    expect(store.failed).toBe(false);
  });

  it('deletes the database of the user after a 410', async () => {
    await setEventLogUser(ASHA);
    await getEventLog().appendEvent(started);
    server.failures.push({ on: 'push', stop: { kind: 'deleted' } });
    controller.user(ASHA);
    await vi.waitFor(async () => {
      expect(auth.accountDeleted).toHaveBeenCalledWith(ASHA);
      expect((await indexedDB.databases()).map((db) => db.name)).not.toContain(userDbName(ASHA));
    });
  });

  // ADR-0002 test 3, for the sync.
  it('never sends or shows the events of the user before', async () => {
    await setEventLogUser(ASHA);
    const mine = await getEventLog().appendEvent(started);
    server.failures.push({ on: 'push', stop: { kind: 'retry' } });
    controller.user(ASHA);
    await vi.waitFor(() => expect(server.pushes).toHaveLength(1));

    await signIn(RAVI);
    await counts({ pending: 0, lastSuccessAt: expect.any(String) });
    expect(server.pushes).toHaveLength(1);
    expect(await getEventLog().events()).toEqual([]);
    expect((await outbox(ASHA)).map((row) => row.id)).toEqual([mine.id]);
  });

  it('drops an answer that comes after the user signed out, and makes no database', async () => {
    await setEventLogUser(ASHA);
    await getEventLog().appendEvent(started);
    let release!: () => void;
    const push = server.api.push;
    server.api.push = async (batch, signal) => {
      await new Promise<void>((resolve) => (release = resolve));
      return push(batch, signal);
    };
    controller.user(ASHA);
    await vi.waitFor(() => expect(release).toBeDefined());

    controller.user(null);
    await setEventLogUser(null);
    await removeUser(ASHA);
    release();
    // The run ends in microtasks, then gives up the lock.
    await withSyncLock(async () => {});
    await new Promise((resolve) => setImmediate(resolve));
    expect((await indexedDB.databases()).map((db) => db.name)).not.toContain(userDbName(ASHA));
    expect(store.counts).toBeNull();
    expect(store.syncing).toBe(false);
  });

  it('closes the could-not-sync notice for the number that the learner saw', async () => {
    await setEventLogUser(ASHA);
    const bad = await getEventLog().appendEvent(started);
    server.reasons.set(bad.id, 'invalid_payload');
    controller.user(ASHA);
    await counts({ rejected: 1, rejectedSeen: 0 });
    await store.acknowledge();
    await counts({ rejected: 1, rejectedSeen: 1 });
  });
});

describe('syncStatus', () => {
  it('gives pending, rejected, cursor and lastSuccessAt', () => {
    expect(syncStatus()).toBeNull();
    const values = { pending: 1, rejected: 2, cursor: 3, lastSuccessAt: null };
    syncStore.counts = { ...values, rejectedSeen: 0 };
    expect(syncStatus()).toEqual(values);
    syncStore.counts = null;
  });
});
