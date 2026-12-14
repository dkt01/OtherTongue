/**
 * One sync of one user: push, then pull (ADR-0002, "Sync protocol").
 *
 * - An outbox row goes only after the server answers `accepted` or `duplicate` for it, or
 *   rejects the event for good.
 * - The cursor is stored in the same transaction as the pulled events. It only moves forward.
 * - Only events of `userId` are sent or stored.
 *
 * A database error rejects. The outbox then keeps what the server did not confirm.
 */
import type { NewEvent, PullResponse, PushResponse, RejectReason } from '../api/client';
import type { UserDb } from '../events/db';
import type { OutboxRow, UserEvent } from '../events/types';
import type { Stop, SyncApi } from './api';

/** Most events in one push (docs/specs/sync.md section 5). */
export const PUSH_BATCH = 100;

/** `kv` keys of the sync state. */
export const CURSOR_KEY = 'cursor';
export const LAST_SUCCESS_KEY = 'lastSuccessAt';
/** The number of events with a `rejected` mark, so that no count reads the event log. */
export const REJECTED_KEY = 'rejectedCount';

/** The other reasons are retryable: the event stays in the outbox (spec section 3). */
const PERMANENT: ReadonlySet<RejectReason> = new Set([
  'too_large',
  'invalid_event',
  'invalid_payload',
  'id_conflict',
]);

export type Outcome = { kind: 'done' } | Stop;

export interface SyncContext {
  db: UserDb;
  userId: string;
  api: SyncApi;
  signal: AbortSignal;
  /** The events that progress is folded from changed. */
  onData: () => void;
}

/** Only the fields of the API: the server refuses an extra field. */
function wireEvent({ id, userId, deviceId, type, v, occurredAt, payload }: UserEvent): NewEvent {
  return { id, userId, deviceId, type, v, occurredAt, payload };
}

/** New events first, so events that the server cannot take yet never hold the others back. */
const byAttempts = (a: OutboxRow, b: OutboxRow) =>
  a.attempts - b.attempts || (a.id < b.id ? -1 : 1);

async function apply({ db, onData }: SyncContext, sent: NewEvent[], answer: PushResponse) {
  const ids = new Set(sent.map((event) => event.id));
  let changed = false;
  await db.transaction('rw', db.events, db.outbox, db.kv, async () => {
    let marked = 0;
    const stored = [...answer.accepted, ...answer.duplicates].filter((id) => ids.has(id));
    await db.outbox.bulkDelete(stored);
    for (const { id, reason } of answer.rejected) {
      if (!ids.has(id)) continue;
      if (PERMANENT.has(reason)) {
        marked += await db.events.update(id, { rejected: reason });
        await db.outbox.delete(id);
        changed = true;
      } else {
        const row = await db.outbox.get(id);
        if (row) await db.outbox.put({ ...row, attempts: row.attempts + 1, lastError: reason });
      }
    }
    if (marked) {
      const before = (await db.kv.get(REJECTED_KEY))?.value;
      const value = (typeof before === 'number' ? before : 0) + marked;
      await db.kv.put({ key: REJECTED_KEY, value });
    }
  });
  if (changed) onData();
}

async function push(context: SyncContext): Promise<Outcome> {
  const { db, userId, api, signal } = context;
  const rows = (await db.outbox.toArray()).sort(byAttempts);
  let otherUser = false;
  let size = PUSH_BATCH;
  for (let start = 0; start < rows.length;) {
    const ids = rows.slice(start, start + size).map((row) => row.id);
    const events = (await db.events.bulkGet(ids))
      .filter((event) => event?.userId === userId)
      .map((event) => wireEvent(event!));
    if (events.length === 0) {
      start += ids.length;
      continue;
    }
    signal.throwIfAborted();
    const answer = await api.push(events, signal);
    if (!answer.ok) {
      const { stop } = answer;
      if (stop.kind !== 'retry' || !stop.tooLarge || events.length === 1) return stop;
      // The body is too large: the same events in smaller pushes.
      size = Math.ceil(events.length / 2);
      continue;
    }
    signal.throwIfAborted();
    await apply(context, events, answer.value);
    start += ids.length;
    otherUser ||= answer.value.rejected.some((r) => r.reason === 'wrong_user');
  }
  // `wrong_user`: the session is of another user now.
  return otherUser ? { kind: 'unauthenticated' } : { kind: 'done' };
}

export async function readCursor(db: UserDb): Promise<number> {
  const value = (await db.kv.get(CURSOR_KEY))?.value;
  return typeof value === 'number' ? value : 0;
}

/** True if every event of the page belongs to this user. api.ts checks the shape. */
const isOwnPage = (page: PullResponse, userId: string) =>
  page.events.every((event) => event.userId === userId);

/** Stores one page and the cursor in one transaction. */
async function store({ db, onData }: SyncContext, page: PullResponse) {
  let added = false;
  await db.transaction('rw', db.events, db.outbox, db.kv, async () => {
    for (const event of page.events) {
      const local = await db.events.get(event.id);
      added ||= !local;
      // An event that waits keeps its own fields: the server can limit `occurredAt`, and a
      // resend of the limited value is `id_conflict`.
      if (local && (await db.outbox.get(event.id))) {
        await db.events.update(event.id, { serverSeq: event.serverSeq });
      } else {
        await db.events.put({ ...wireEvent(event), serverSeq: event.serverSeq });
      }
    }
    if (page.cursor > (await readCursor(db))) {
      await db.kv.put({ key: CURSOR_KEY, value: page.cursor });
    }
  });
  if (added) onData();
}

async function pull(context: SyncContext): Promise<Outcome> {
  const { db, userId, api, signal } = context;
  for (;;) {
    const after = await readCursor(db);
    signal.throwIfAborted();
    const answer = await api.pull(after, signal);
    if (!answer.ok) return answer.stop;
    // A session of another user: nothing of the page is stored.
    if (!isOwnPage(answer.value, userId)) return { kind: 'unauthenticated' };
    signal.throwIfAborted();
    await store(context, answer.value);
    if (!answer.value.hasMore || answer.value.cursor <= after) return { kind: 'done' };
  }
}

export async function syncOnce(context: SyncContext): Promise<Outcome> {
  const pushed = await push(context);
  if (pushed.kind !== 'done') return pushed;
  const pulled = await pull(context);
  if (pulled.kind === 'done') {
    await context.db.kv.put({ key: LAST_SUCCESS_KEY, value: new Date().toISOString() });
  }
  return pulled;
}
