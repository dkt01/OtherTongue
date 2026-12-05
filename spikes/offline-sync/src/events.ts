import type { AppDB } from './db.ts';
import { uuidv7 } from './uuidv7.ts';

/**
 * One user event. Immutable after creation.
 * The client sets every field except `serverSeq`.
 */
export interface UserEvent {
  id: string; // UUIDv7, client-generated; the idempotency key
  userId: string;
  deviceId: string;
  type: string; // e.g. 'lesson.started'
  v: number; // payload schema version for this type
  occurredAt: string; // client wall clock, ISO 8601 UTC; may be wrong
  payload: Record<string, unknown>;
  serverSeq?: number; // set by the server; per-user, strictly increasing
}

/** Device ID is random, stored locally, and never derived from hardware. */
export async function getDeviceId(db: AppDB): Promise<string> {
  return db.transaction('rw', db.kv, async () => {
    const row = await db.kv.get('deviceId');
    if (row) return row.value as string;
    const id = uuidv7();
    await db.kv.put({ key: 'deviceId', value: id });
    return id;
  });
}

/**
 * Append one event. The event row and the outbox row are written in ONE
 * transaction, so an event is never stored without being queued for sync.
 */
export async function appendEvent(
  db: AppDB,
  who: { userId: string; deviceId: string },
  type: string,
  payload: Record<string, unknown>,
  occurredAt: Date = new Date(),
): Promise<UserEvent> {
  const event: UserEvent = {
    id: uuidv7(),
    userId: who.userId,
    deviceId: who.deviceId,
    type,
    v: 1,
    occurredAt: occurredAt.toISOString(),
    payload,
  };
  await db.transaction('rw', db.events, db.outbox, async () => {
    await db.events.add(event);
    await db.outbox.add({ id: event.id, attempts: 0 });
  });
  return event;
}
