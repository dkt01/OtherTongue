import { ENDED_KEY, getDeviceId, openUserDb, type UserDb } from './db';
import { isValidPayload, payloadVersion } from './payload';
import { requestPersistenceIfNeeded } from './persist';
import { rebuildProgress, type Progress } from './progress';
import type { EventInput, UserEvent } from './types';
import { uuidv7 } from './uuid';

/** Longest wait for the database to open before a call gives up. */
export const OPEN_TIMEOUT_MS = 5000;

export type NewEvent = EventInput & {
  /** Default: now. */
  occurredAt?: Date;
};

export function withTimeout<T>(work: Promise<T>): Promise<T> {
  return new Promise<T>((resolve, reject) => {
    const timer = setTimeout(
      () => reject(new Error(`storage: no answer in ${OPEN_TIMEOUT_MS} ms`)),
      OPEN_TIMEOUT_MS,
    );
    work.then(resolve, reject).finally(() => clearTimeout(timer));
  });
}

const appended = new Set<(userId: string) => void>();

/** Calls `listener` after each event that this tab stores. Returns the function that stops it. */
export function onEventAppended(listener: (userId: string) => void): () => void {
  appended.add(listener);
  return () => void appended.delete(listener);
}

/** Tells the listeners that events of this user went into the log, for example by a move. */
export function notifyAppended(userId: string): void {
  appended.forEach((listener) => listener(userId));
}

/**
 * The append-only event log of one user, in IndexedDB. No network is used.
 *
 * - `ready` rebuilds progress from all events at creation. It never rejects: it gives
 *   `null` if the database does not open in time or the read fails.
 * - `appendEvent` and `progress` reject if the database fails. The caller must tell
 *   the learner; an event is never kept in memory only.
 * - Only the wait for the open has a time limit. A read or write that started is not
 *   cut off, so a timeout never means "maybe stored".
 * - A failed open is tried again by the next call.
 */
export function createEventLog(userId: string, { create = true } = {}) {
  let opening: Promise<{ db: UserDb; deviceId: string }> | undefined;
  let persisting: Promise<void> | undefined;

  async function open() {
    const db = await openUserDb(userId, { create });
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
  function persistInBackground(db: UserDb) {
    persisting ??= requestPersistenceIfNeeded(db)
      .catch((e) => console.warn('event log: persist() failed', e))
      .finally(() => (persisting = undefined));
  }

  /**
   * Writes the event row and the outbox row in one transaction: both or neither. With `timeOf`,
   * that function gets the stored events of the same type and gives the `occurredAt` of the new
   * event, or null to write nothing (`append` then gives null). It runs in the same transaction,
   * so no other tab can write between them. In it, await only reads of `db.events` and `db.kv`.
   */
  async function append(
    input: NewEvent,
    timeOf?: (
      stored: UserEvent[],
      now: string,
      db: UserDb,
    ) => string | null | Promise<string | null>,
  ): Promise<UserEvent | null> {
    // The same checks as the fold, before any write. Types are not enough: callers can cast.
    if (!isValidPayload(input.type, input.payload)) {
      throw new Error(`event log: bad payload for ${String(input.type)}`);
    }
    // Stamp before any wait, so IDs and times follow the order of the calls.
    const id = uuidv7();
    const occurredAt = (input.occurredAt ?? new Date()).toISOString();
    const { db, deviceId } = await connect();
    const event: UserEvent = {
      id,
      userId,
      deviceId,
      type: input.type,
      v: payloadVersion(input.type, input.payload),
      occurredAt,
      payload: input.payload,
    };
    const written = await db.transaction('rw', db.events, db.outbox, db.kv, async () => {
      // An ended guest database takes no write (docs/specs/guest-mode.md section 3).
      if (await db.kv.get(ENDED_KEY)) throw new Error('event log: the log has ended');
      if (timeOf) {
        const stored = await db.events.where('type').equals(input.type).toArray();
        const time = await timeOf(stored, occurredAt, db);
        if (time === null) return false;
        event.occurredAt = time;
      }
      await db.events.add(event);
      await db.outbox.add({ id, attempts: 0 });
      return true;
    });
    if (!written) return null;
    if (input.type === 'lesson.completed') persistInBackground(db);
    notifyAppended(userId);
    return event;
  }

  /** `append` with no check: it always writes, so it never gives null. */
  const appendEvent = append as (input: NewEvent) => Promise<UserEvent>;

  /** All stored events, in no special order. */
  async function events(): Promise<UserEvent[]> {
    const { db } = await connect();
    return db.events.toArray();
  }

  /** Progress rebuilt from all stored events. */
  async function progress(): Promise<Progress> {
    return rebuildProgress(await events());
  }

  const ready: Promise<Progress | null> = progress().catch((e) => {
    console.warn('event log: could not rebuild progress', e);
    return null;
  });

  /**
   * Closes the database after a running open and `persist()` call end, so it can wait
   * as long as they do. The app calls it when the user changes (`setEventLogUser`).
   */
  async function close(): Promise<void> {
    await persisting;
    (await opening?.catch(() => undefined))?.db.close();
  }

  /** The connection of this log, for the sync. It is closed after `close`. */
  const database = async (): Promise<UserDb> => (await connect()).db;

  return { ready, appendEvent, append, events, progress, database, close };
}

export type EventLog = ReturnType<typeof createEventLog>;

let shared: { userId: string; log: EventLog } | undefined;

/**
 * Makes the app-wide log the log of this user or guest, or of nobody (ADR-0002, "Local databases"
 * rule 2). The log of a guest never makes a database. With nobody, the app writes no learner
 * event (docs/specs/progress.md section 10, rule 6). The promise ends when the database of the
 * earlier user is closed.
 */
export function setEventLogUser(userId: string | null, { guest = false } = {}): Promise<void> {
  if (shared && shared.userId === userId) return Promise.resolve();
  const old = shared;
  shared =
    userId === null ? undefined : { userId, log: createEventLog(userId, { create: !guest }) };
  return old?.log.close() ?? Promise.resolve();
}

/** The log of the signed-in user or of the guest. Throws when there is none. */
export function getEventLog(): EventLog {
  if (!shared) throw new Error('event log: no user or guest');
  return shared.log;
}
