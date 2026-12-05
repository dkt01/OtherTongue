import type { AppDB } from './db.ts';
import type { SyncTransport } from './server.ts';
import { MAX_PUSH_BATCH } from './server.ts';

export interface SyncOptions {
  batchSize?: number;
  pullLimit?: number;
}

export interface SyncResult {
  complete: boolean; // true if push and pull both finished with no error
  pushed: number; // accepted as new by the server
  duplicates: number; // server already had them (lost acks from earlier runs)
  rejected: number;
  pulled: number;
  error?: string;
}

export interface SyncStatus {
  pending: number; // events not yet acknowledged
  rejected: number; // events the server refused; need user/dev attention
  cursor: number;
  lastSuccessAt: string | null;
}

const CURSOR = 'pullCursor';
const LAST_OK = 'lastSyncOkAt';

/**
 * One sync run: push the outbox in batches, then pull new server events.
 *
 * Safety properties:
 * - An outbox row is deleted only after the server acknowledges the event
 *   (accepted or duplicate). A failure leaves the row; the next run resends it.
 * - The server ignores duplicate IDs, so a resend after a lost response is safe.
 * - Pulled events are stored with put-by-id, so pulling twice is safe.
 * - The cursor only moves forward, in the same transaction as the pulled events.
 *
 * In the browser, wrap the call in navigator.locks.request('sync', ...) so only
 * one tab syncs at a time. Correctness does not depend on the lock; it saves work.
 */
export async function sync(db: AppDB, transport: SyncTransport, opts: SyncOptions = {}): Promise<SyncResult> {
  const batchSize = Math.min(opts.batchSize ?? MAX_PUSH_BATCH, MAX_PUSH_BATCH);
  const pullLimit = opts.pullLimit ?? 500;
  const result: SyncResult = { complete: false, pushed: 0, duplicates: 0, rejected: 0, pulled: 0 };

  // ---- Push ----
  for (;;) {
    // Oldest first (UUIDv7 order). Skip rows the server rejected for good.
    const rows = await db.outbox.filter((r) => r.rejected === undefined).limit(batchSize).toArray();
    if (rows.length === 0) break;
    const ids = rows.map((r) => r.id);
    const events = (await db.events.bulkGet(ids)).filter((e) => e !== undefined);
    try {
      const res = await transport.push({ events });
      await db.transaction('rw', db.outbox, async () => {
        await db.outbox.bulkDelete([...res.accepted, ...res.duplicates]);
        for (const r of res.rejected) await db.outbox.update(r.id, { rejected: r.reason });
      });
      result.pushed += res.accepted.length;
      result.duplicates += res.duplicates.length;
      result.rejected += res.rejected.length;
    } catch (err) {
      const msg = String(err);
      await db.transaction('rw', db.outbox, async () => {
        for (const r of rows) await db.outbox.update(r.id, { attempts: r.attempts + 1, lastError: msg });
      });
      result.error = `push: ${msg}`;
      return result;
    }
  }

  // ---- Pull ----
  for (;;) {
    const after = ((await db.kv.get(CURSOR))?.value as number | undefined) ?? 0;
    let page;
    try {
      page = await transport.pull({ after, limit: pullLimit });
    } catch (err) {
      result.error = `pull: ${String(err)}`;
      return result;
    }
    await db.transaction('rw', db.events, db.kv, async () => {
      await db.events.bulkPut(page.events);
      const current = ((await db.kv.get(CURSOR))?.value as number | undefined) ?? 0;
      await db.kv.put({ key: CURSOR, value: Math.max(current, page.cursor) });
    });
    result.pulled += page.events.length;
    if (!page.hasMore) break;
  }

  await db.kv.put({ key: LAST_OK, value: new Date().toISOString() });
  result.complete = true;
  return result;
}

/** Data for the sync indicator in the UI. */
export async function syncStatus(db: AppDB): Promise<SyncStatus> {
  const all = await db.outbox.toArray();
  return {
    pending: all.filter((r) => r.rejected === undefined).length,
    rejected: all.filter((r) => r.rejected !== undefined).length,
    cursor: ((await db.kv.get(CURSOR))?.value as number | undefined) ?? 0,
    lastSuccessAt: ((await db.kv.get(LAST_OK))?.value as string | undefined) ?? null,
  };
}
