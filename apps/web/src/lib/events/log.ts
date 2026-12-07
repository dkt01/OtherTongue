import { getDeviceId, openUserDb, type UserDb } from './db';
import { requestPersistenceOnce } from './persist';
import { rebuildProgress, type Progress } from './progress';
import type { UserEvent } from './types';
import { uuidv7 } from './uuid';

/**
 * Alpha 0 has no accounts, so each device has one local profile. It is not a UUID, so
 * it cannot be taken for an account ID. Bead OtherTongue-uei.33 decides what happens
 * to these events when the learner gets an account.
 */
export const LOCAL_PROFILE_ID = 'local';

/** Longest wait for the database before a call gives up. */
export const OPEN_TIMEOUT_MS = 5000;

export interface NewEvent {
  type: string;
  /** Item IDs, numbers and enum values only. */
  payload: Record<string, unknown>;
  /** Payload schema version. Default 1. */
  v?: number;
  /** Default: now. */
  occurredAt?: Date;
}

function withTimeout<T>(work: Promise<T>): Promise<T> {
  return new Promise<T>((resolve, reject) => {
    const timer = setTimeout(
      () => reject(new Error(`event log: no answer in ${OPEN_TIMEOUT_MS} ms`)),
      OPEN_TIMEOUT_MS,
    );
    work.then(resolve, reject).finally(() => clearTimeout(timer));
  });
}

/**
 * The append-only event log of one user, in IndexedDB. No network is used.
 *
 * - `ready` rebuilds progress from all events at creation. It never rejects: it gives
 *   `null` if the log cannot be read within OPEN_TIMEOUT_MS.
 * - `appendEvent` and `progress` reject if the database fails. The caller must tell
 *   the learner; an event is never kept in memory only.
 * - Only the wait for the open has a time limit. A write that started is not cut off,
 *   so a timeout never means "maybe stored".
 * - A failed open is tried again by the next call.
 */
export function createEventLog(userId: string = LOCAL_PROFILE_ID) {
  let opening: Promise<{ db: UserDb; deviceId: string }> | undefined;
  let persisting: Promise<void> | undefined;

  async function open() {
    const db = await openUserDb(userId);
    try {
      return { db, deviceId: await getDeviceId(db) };
    } catch (e) {
      db.close();
      throw e;
    }
  }

  function connect() {
    opening ??= open().catch((e) => {
      opening = undefined;
      throw e;
    });
    return withTimeout(opening);
  }

  /** Runs in the background: the event is already stored, so this never fails a caller. */
  function persist(db: UserDb) {
    persisting ??= requestPersistenceOnce(db)
      .catch((e) => console.warn('event log: persist() failed', e))
      .finally(() => (persisting = undefined));
  }

  /** Writes the event row and the outbox row in one transaction: both or neither. */
  async function appendEvent(input: NewEvent): Promise<UserEvent> {
    // Stamp before any wait, so IDs and times follow the order of the calls.
    const id = uuidv7();
    const occurredAt = (input.occurredAt ?? new Date()).toISOString();
    const { db, deviceId } = await connect();
    const event: UserEvent = {
      id,
      userId,
      deviceId,
      type: input.type,
      v: input.v ?? 1,
      occurredAt,
      payload: input.payload,
    };
    await db.transaction('rw', db.events, db.outbox, async () => {
      await db.events.add(event);
      await db.outbox.add({ id, attempts: 0 });
    });
    if (event.type === 'lesson.completed') persist(db);
    return event;
  }

  /** Progress rebuilt from all stored events. */
  async function progress(): Promise<Progress> {
    const { db } = await connect();
    return rebuildProgress(await db.events.toArray());
  }

  const ready: Promise<Progress | null> = withTimeout(progress()).catch((e) => {
    console.warn('event log: could not rebuild progress', e);
    return null;
  });

  async function close(): Promise<void> {
    await persisting;
    (await opening?.catch(() => undefined))?.db.close();
  }

  return { ready, appendEvent, progress, close };
}

export type EventLog = ReturnType<typeof createEventLog>;

let shared: EventLog | undefined;
/** The app-wide log. Created on first use, so importing this module opens no database. */
export function getEventLog(): EventLog {
  return (shared ??= createEventLog());
}
