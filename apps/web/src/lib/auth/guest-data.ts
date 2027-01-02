/**
 * What the move of guest progress needs from `ot-user-<guestId>` and from the database of the
 * account (docs/specs/guest-mode.md section 3). No call makes a guest database.
 */
import { ENDED_KEY, openUserDb, type UserDb } from '../events/db';
import { withTimeout } from '../events/log';
import { parseOccurredAt, rebuildProgress, uniqueEvents } from '../events/progress';
import type { UserEvent } from '../events/types';
import { isPractice } from '../practice/counts';
import { schedule } from '../srs/scheduler';

/** The counts that the question shows. */
export interface GuestCounts {
  lessonsDone: number;
  itemsInReview: number;
  /** `occurredAt` of the latest practice, ISO 8601 UTC, or `null`. */
  lastPractice: string | null;
}

export function guestCounts(events: UserEvent[]): GuestCounts {
  const lessons = Object.values(rebuildProgress(events).lessons);
  let last: number | null = null;
  for (const event of uniqueEvents(events)) {
    const time = parseOccurredAt(event.occurredAt);
    if (isPractice(event) && (last === null || time > last)) last = time;
  }
  return {
    lessonsDone: lessons.filter((lesson) => lesson.status === 'completed').length,
    itemsInReview: schedule(events).size,
    lastPractice: last === null ? null : new Date(last).toISOString(),
  };
}

/** Only the wait for the open has a time limit: a transaction that started is not cut off. */
async function withGuestDb<T>(guestId: string, work: (db: UserDb) => Promise<T>): Promise<T> {
  const db = await withTimeout(openUserDb(guestId, { create: false }));
  try {
    return await work(db);
  } finally {
    db.close();
  }
}

/** One transaction on all that the event writer uses, so no write runs at the same time. */
const inAll = <T>(db: UserDb, work: () => Promise<T>) =>
  db.transaction('rw', db.events, db.outbox, db.kv, work);

const setEnded = (db: UserDb) => db.kv.put({ key: ENDED_KEY, value: true });

/**
 * "No question": reads the complete log and sets the end mark if it has no lesson entry, in one
 * transaction. `'ended'`: the mark is set. If not, the counts of the question.
 */
export const endGuestWithNoLessons = (guestId: string): Promise<GuestCounts | 'ended'> =>
  withGuestDb(guestId, (db) =>
    inAll(db, async () => {
      const events = await db.events.toArray();
      if (Object.keys(rebuildProgress(events).lessons).length > 0) return guestCounts(events);
      await setEnded(db);
      return 'ended' as const;
    }),
  );

export const readGuestCounts = (guestId: string) =>
  withGuestDb(guestId, async (db) => guestCounts(await db.events.toArray()));

export const isGuestEnded = (guestId: string) =>
  withGuestDb(guestId, async (db) => (await db.kv.get(ENDED_KEY)) !== undefined);

/** Step 2 of "add": after this, the event writer refuses each write. */
export const endGuest = (guestId: string) =>
  withGuestDb(guestId, async (db): Promise<void> => {
    await inAll(db, () => setEnded(db));
  });

/** A sign-out cancels the "add": the guest can store events again. */
export const reopenGuest = (guestId: string) =>
  withGuestDb(guestId, (db) => db.kv.delete(ENDED_KEY));

/**
 * Step 3 of "add": adds to the account each guest event whose `id` is not there, with its outbox
 * row, in one transaction. Only `userId` changes.
 */
export async function copyGuestEvents(guestId: string, accountId: string): Promise<void> {
  const events = await withGuestDb(guestId, (db) => db.events.toArray());
  const db = await withTimeout(openUserDb(accountId));
  try {
    await db.transaction('rw', db.events, db.outbox, async () => {
      const there = await db.events.bulkGet(events.map((event) => event.id));
      const added = events
        .filter((_, i) => there[i] === undefined)
        .map((event) => ({ ...event, userId: accountId }));
      await db.events.bulkAdd(added);
      await db.outbox.bulkAdd(added.map(({ id }) => ({ id, attempts: 0 })));
    });
  } finally {
    db.close();
  }
}
