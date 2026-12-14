// Push and pull against a server in memory, with the real user database.
import 'fake-indexeddb/auto';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { fakeSyncServer } from '../../test/fake-sync-server';
import { openUserDb, type UserDb } from '../events/db';
import type { UserEvent } from '../events/types';
import { uuidv7 } from '../events/uuid';
import { readCounts } from './counts';
import { CURSOR_KEY, LAST_SUCCESS_KEY, PUSH_BATCH, readCursor, syncOnce } from './engine';

const USER = '00000000-0000-4000-8000-000000000001';
const OTHER = '00000000-0000-4000-8000-000000000002';

let db: UserDb;
let onData = vi.fn();
let server: ReturnType<typeof fakeSyncServer>;
let session: string;

beforeEach(async () => {
  db = await openUserDb(USER);
  onData = vi.fn();
  session = USER;
  server = fakeSyncServer(() => session);
});

afterEach(async () => {
  db.close();
  for (const { name } of await indexedDB.databases()) indexedDB.deleteDatabase(name!);
});

const event = (more: Partial<UserEvent> = {}): UserEvent => ({
  id: uuidv7(),
  userId: USER,
  deviceId: '00000000-0000-4000-8000-0000000000dd',
  type: 'lesson.started',
  v: 1,
  occurredAt: '2026-12-13T10:00:00.000Z',
  payload: { lessonId: 'l1' },
  ...more,
});

async function add(...events: UserEvent[]) {
  await db.events.bulkAdd(events);
  await db.outbox.bulkAdd(events.map(({ id }) => ({ id, attempts: 0 })));
}

const sync = (signal = new AbortController().signal) =>
  syncOnce({ db, userId: USER, api: server.api, signal, onData });

const outbox = async () => (await db.outbox.toArray()).map((row) => row.id).sort();
const ids = (events: { id: string }[]) => events.map((e) => e.id).sort();

describe('push', () => {
  it('sends the outbox and gets the events back with serverSeq', async () => {
    const events = [event(), event()];
    await add(...events);
    expect(await sync()).toEqual({ kind: 'done' });
    expect(await outbox()).toEqual([]);
    expect((await db.events.toArray()).map((e) => e.serverSeq).sort()).toEqual([1, 2]);
    expect(await readCursor(db)).toBe(2);
    expect((await db.kv.get(LAST_SUCCESS_KEY))?.value).toMatch(/Z$/);
  });

  // The mutation check of spike 0004: a client that deletes the outbox row before the server
  // answers loses the event here.
  it('keeps the outbox row until the server acknowledges the event', async () => {
    await add(event());
    let during: string[] = [];
    const push = server.api.push;
    server.api.push = async (batch, signal) => {
      during = await outbox();
      return push(batch, signal);
    };
    server.failures.push({ on: 'push', stop: { kind: 'retry' } });
    expect(await sync()).toEqual({ kind: 'retry' });
    expect(during).toHaveLength(1);
    expect(await outbox()).toEqual(during);
    expect(server.events).toEqual([]);

    await sync();
    expect(server.events).toHaveLength(1);
    expect(await outbox()).toEqual([]);
  });

  it('has no loss and no duplicate after a lost answer', async () => {
    const events = [event(), event(), event()];
    await add(...events);
    server.failures.push({ on: 'push', stop: { kind: 'retry' }, stored: true });
    await sync();
    expect(await outbox()).toEqual(ids(events));
    await sync();
    expect(ids(server.events)).toEqual(ids(events));
    expect(await outbox()).toEqual([]);
    expect(await db.events.count()).toBe(3);
  });

  it('sends only the fields of the API', async () => {
    await add(event({ serverSeq: 9, rejected: undefined }));
    await sync();
    expect(Object.keys(server.pushes[0]![0]!).sort()).toEqual(
      ['deviceId', 'id', 'occurredAt', 'payload', 'type', 'userId', 'v'].sort(),
    );
  });

  it(`sends at most ${PUSH_BATCH} events in one push`, async () => {
    await add(...Array.from({ length: PUSH_BATCH * 2 + 1 }, () => event()));
    await sync();
    expect(server.pushes.map((p) => p.length)).toEqual([PUSH_BATCH, PUSH_BATCH, 1]);
    expect(await outbox()).toEqual([]);
  });

  it('never sends an event of another user or of Alpha 0', async () => {
    const mine = event();
    await add(mine, event({ userId: 'local' }), event({ userId: OTHER }));
    await sync();
    expect(ids(server.pushes.flat())).toEqual([mine.id]);
    expect(await db.outbox.count()).toBe(2);
  });

  it.each(['too_large', 'invalid_event', 'invalid_payload', 'id_conflict'] as const)(
    'takes a %s event out of the outbox and marks it',
    async (reason) => {
      const bad = event();
      await add(bad);
      server.reasons.set(bad.id, reason);
      expect(await sync()).toEqual({ kind: 'done' });
      expect(await outbox()).toEqual([]);
      expect((await db.events.get(bad.id))?.rejected).toBe(reason);
      expect((await readCounts(db)).rejected).toBe(1);
      expect(onData).toHaveBeenCalled();
    },
  );

  it('counts the rejected events without a read of the event log', async () => {
    const [first, second] = [event(), event()];
    await add(first);
    server.reasons.set(first.id, 'invalid_payload');
    await sync();
    await add(second);
    server.reasons.set(second.id, 'id_conflict');
    await sync();
    const read = vi.fn(<T>(stored: T) => stored);
    db.events.hook('reading', read);
    expect((await readCounts(db)).rejected).toBe(2);
    expect(read).not.toHaveBeenCalled();
    db.events.hook('reading').unsubscribe(read);
  });

  it('sends a smaller batch after a 413', async () => {
    await add(...Array.from({ length: 5 }, () => event()));
    const push = server.api.push;
    const sizes: number[] = [];
    server.api.push = async (batch, signal) => {
      sizes.push(batch.length);
      return batch.length > 2
        ? { ok: false, stop: { kind: 'retry', tooLarge: true } }
        : push(batch, signal);
    };
    expect(await sync()).toEqual({ kind: 'done' });
    expect(sizes).toEqual([5, 3, 2, 2, 1]);
    expect(await outbox()).toEqual([]);
  });

  it('waits when 1 event alone is too large for a request', async () => {
    await add(event());
    server.failures.push({ on: 'push', stop: { kind: 'retry', tooLarge: true } });
    expect(await sync()).toEqual({ kind: 'retry', tooLarge: true });
    expect(await db.outbox.count()).toBe(1);
  });

  it('keeps an event that the server cannot take yet, and sends new events first', async () => {
    const early = event();
    await add(early);
    server.reasons.set(early.id, 'unknown_type_or_version');
    await sync();
    expect(await db.outbox.get(early.id)).toEqual({
      id: early.id,
      attempts: 1,
      lastError: 'unknown_type_or_version',
    });
    expect((await db.events.get(early.id))?.rejected).toBeUndefined();

    const late = event();
    await add(late);
    await sync();
    expect(server.pushes.at(-1)!.map((e) => e.id)).toEqual([late.id, early.id]);

    server.reasons.clear();
    await sync();
    expect(await outbox()).toEqual([]);
  });

  it('asks for a sign-in when the session is of another user, and keeps the outbox', async () => {
    await add(event());
    session = OTHER;
    expect(await sync()).toEqual({ kind: 'unauthenticated' });
    expect(await db.outbox.count()).toBe(1);
  });

  it.each([
    { kind: 'unauthenticated' },
    { kind: 'deleted' },
    { kind: 'update' },
    { kind: 'retry', retryAfter: 7 },
  ] as const)('stops at $kind, keeps the outbox and pulls nothing', async (stop) => {
    await add(event());
    server.failures.push({ on: 'push', stop });
    expect(await sync()).toEqual(stop);
    expect(await db.outbox.count()).toBe(1);
    expect(server.pulls).toEqual([]);
  });

  it('writes nothing after an abort', async () => {
    await add(event());
    const abort = new AbortController();
    const push = server.api.push;
    server.api.push = async (batch, signal) => {
      const answer = await push(batch, signal);
      abort.abort();
      return answer;
    };
    await expect(sync(abort.signal)).rejects.toThrow();
    expect(await db.outbox.count()).toBe(1);
  });
});

describe('pull', () => {
  /** Events of another device, on the server only. */
  async function onServer(...events: UserEvent[]) {
    await server.api.push(events, new AbortController().signal);
  }

  it('reads all pages and stores each cursor with its events', async () => {
    server = fakeSyncServer(() => session, 2);
    const events = [event(), event(), event(), event(), event()];
    await onServer(...events);
    await sync();
    expect(server.pulls).toEqual([0, 2, 4]);
    expect(ids(await db.events.toArray())).toEqual(ids(events));
    expect(await readCursor(db)).toBe(5);
    expect(await db.outbox.count()).toBe(0);
    expect(onData).toHaveBeenCalled();
  });

  it('keeps the cursor of the stored pages when a later page fails', async () => {
    server = fakeSyncServer(() => session, 2);
    await onServer(event(), event(), event());
    const pull = server.api.pull;
    server.api.pull = async (after, signal) =>
      after === 0 ? pull(after, signal) : { ok: false, stop: { kind: 'retry' } };
    expect(await sync()).toEqual({ kind: 'retry' });
    expect(await readCursor(db)).toBe(2);
    expect(await db.events.count()).toBe(2);
    expect(await db.kv.get(LAST_SUCCESS_KEY)).toBeUndefined();
  });

  it('stores no cursor when the events cannot be stored', async () => {
    await onServer(event());
    vi.spyOn(db.events, 'put').mockRejectedValue(new Error('quota'));
    await expect(sync()).rejects.toThrow('quota');
    expect(await db.kv.get(CURSOR_KEY)).toBeUndefined();
  });

  it('never moves the cursor back', async () => {
    await db.kv.put({ key: CURSOR_KEY, value: 10 });
    server.api.pull = async () => ({
      ok: true,
      value: { events: [], cursor: 3, hasMore: false },
    });
    await sync();
    expect(await readCursor(db)).toBe(10);
  });

  it('stores nothing of a page that has an event of another user', async () => {
    server.api.pull = async () => ({
      ok: true,
      value: {
        events: [{ ...event({ userId: OTHER }), serverSeq: 1 }],
        cursor: 1,
        hasMore: false,
      },
    });
    expect(await sync()).toEqual({ kind: 'unauthenticated' });
    expect(await db.events.count()).toBe(0);
    expect(await readCursor(db)).toBe(0);
  });

  it('does not replace the fields of an event that waits', async () => {
    // The server limited its time, and the answer of the push got lost.
    const waiting = event({ occurredAt: '2030-01-01T00:00:00.000Z' });
    await add(waiting);
    server.reasons.set(waiting.id, 'unknown_type_or_version');
    server.events.push({
      ...waiting,
      occurredAt: '2026-12-13T10:05:00.000Z',
      serverSeq: 1,
    });
    await sync();
    expect(await db.events.get(waiting.id)).toEqual({ ...waiting, serverSeq: 1 });
  });

  it('says nothing changed when the pull brings back events of this device', async () => {
    await add(event());
    await sync();
    expect(onData).not.toHaveBeenCalled();
  });
});

describe('counts', () => {
  it('gives the four values of syncStatus', async () => {
    await add(event(), event({ userId: OTHER }));
    await sync();
    expect(await readCounts(db)).toEqual({
      pending: 1,
      rejected: 0,
      cursor: 1,
      lastSuccessAt: expect.any(String),
      rejectedSeen: 0,
    });
  });
});
