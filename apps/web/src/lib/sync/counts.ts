/** What `syncStatus()` reads from the database of the user (ADR-0002, "Sync state in the UI"). */
import type { UserDb } from '../events/db';
import { LAST_SUCCESS_KEY, readCursor, REJECTED_KEY } from './engine';

/** `kv` key: the number of rejected changes that the learner closed with "Got it". */
export const SEEN_KEY = 'rejectedSeen';

export interface SyncStatus {
  /** Changes in the outbox. */
  pending: number;
  /** Changes that the server rejected for good. */
  rejected: number;
  cursor: number;
  /** ISO 8601 UTC, or `null` before the first sync that ran to its end. */
  lastSuccessAt: string | null;
}

export type Counts = SyncStatus & { rejectedSeen: number };

export function readCounts(db: UserDb): Promise<Counts> {
  // It runs after each answer, so it never reads the event log.
  return db.transaction('r', db.outbox, db.kv, async () => {
    const [last, seen, rejected] = await db.kv.bulkGet([LAST_SUCCESS_KEY, SEEN_KEY, REJECTED_KEY]);
    return {
      pending: await db.outbox.count(),
      rejected: typeof rejected?.value === 'number' ? rejected.value : 0,
      cursor: await readCursor(db),
      lastSuccessAt: typeof last?.value === 'string' ? last.value : null,
      rejectedSeen: typeof seen?.value === 'number' ? seen.value : 0,
    };
  });
}
