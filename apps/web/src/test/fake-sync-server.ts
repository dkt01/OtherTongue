/**
 * A server of the sync protocol in memory (docs/specs/sync.md), for one test. It can lose the
 * answer of a push after it stored the events, and it can refuse a request.
 */
import type { NewEvent, RejectReason, StoredEvent } from '../lib/api/client';
import type { Stop, SyncApi } from '../lib/sync/api';

export function fakeSyncServer(sessionUser: () => string, pageSize = 500) {
  const events: StoredEvent[] = [];
  /** The next requests that fail, in order. */
  const failures: { on: 'push' | 'pull'; stop: Stop; stored?: boolean }[] = [];
  const reasons = new Map<string, RejectReason>();
  const pushes: NewEvent[][] = [];
  const pulls: number[] = [];

  function take(on: 'push' | 'pull') {
    const at = failures.findIndex((f) => f.on === on);
    return at < 0 ? undefined : failures.splice(at, 1)[0];
  }

  function store(batch: NewEvent[]) {
    const accepted: string[] = [];
    const duplicates: string[] = [];
    const rejected: { id: string; reason: RejectReason }[] = [];
    for (const event of batch) {
      const user = sessionUser();
      const reason = event.userId === user ? reasons.get(event.id) : 'wrong_user';
      if (reason) rejected.push({ id: event.id, reason });
      else if (events.some((e) => e.userId === user && e.id === event.id))
        duplicates.push(event.id);
      else {
        const serverSeq = events.filter((e) => e.userId === user).length + 1;
        events.push({ ...structuredClone(event), serverSeq } as StoredEvent);
        accepted.push(event.id);
      }
    }
    return { accepted, duplicates, rejected };
  }

  const api: SyncApi = {
    async push(batch) {
      pushes.push(structuredClone(batch));
      const failure = take('push');
      if (failure) {
        // The server stored the events, and the answer did not arrive.
        if (failure.stored) store(batch);
        return { ok: false, stop: failure.stop };
      }
      return { ok: true, value: store(batch) };
    },
    async pull(after) {
      pulls.push(after);
      const failure = take('pull');
      if (failure) return { ok: false, stop: failure.stop };
      const mine = events.filter((e) => e.userId === sessionUser() && e.serverSeq > after);
      const page = structuredClone(mine.slice(0, pageSize));
      return {
        ok: true,
        value: {
          events: page,
          cursor: page.at(-1)?.serverSeq ?? after,
          hasMore: mine.length > page.length,
        },
      };
    },
  };

  return { api, events, failures, reasons, pushes, pulls };
}
