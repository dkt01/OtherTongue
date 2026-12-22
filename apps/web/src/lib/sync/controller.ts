/**
 * One sync loop for the signed-in user (ADR-0002, "Sync protocol"). The caller says who that is
 * and when the session or the network changes (start.svelte.ts).
 */
import { onEventAppended, type EventLog } from '../events/log';
import type { SyncApi } from './api';
import { readCounts, SEEN_KEY } from './counts';
import { syncOnce, type Outcome } from './engine';
import { syncHooks } from './hooks';
import { createSyncLoop } from './loop';
import type { SyncStore } from './store.svelte';

export interface SessionState {
  /** The server has no session for the user. */
  readonly expired: boolean;
  refresh(): Promise<unknown>;
  /** HTTP 410: deletes the data of this user and goes to the sign-in page. */
  accountDeleted(userId: string): Promise<unknown>;
}

export interface ControllerDeps {
  auth: SessionState;
  api: SyncApi;
  store: SyncStore;
  /** The event log of the signed-in user. */
  log: () => EventLog;
  updateNeeded: () => boolean;
}

export function createSyncController({ auth, api, store, log, updateNeeded }: ControllerDeps) {
  let current: ReturnType<typeof open> | undefined;

  function open(userId: string) {
    const events = log();
    const abort = new AbortController();
    const live = () => !abort.signal.aborted;

    async function recount() {
      try {
        const counts = await readCounts(await events.database());
        if (!live()) return;
        store.counts = counts;
        store.failed = false;
      } catch (error) {
        if (!live()) return;
        store.failed = true;
        console.warn('sync: cannot read the sync state', error);
      }
    }

    async function run(): Promise<Outcome> {
      // The log closes this connection when the user changes, so a late write fails and never
      // makes a deleted database again.
      const db = await events.database();
      syncHooks.shortRetry = false;
      try {
        const outcome = await syncOnce({
          db,
          userId,
          api,
          signal: abort.signal,
          onData: () => store.dataChanged(),
        });
        if (!live()) return { kind: 'done' };
        if (outcome.kind === 'deleted') await auth.accountDeleted(userId);
        if (outcome.kind === 'unauthenticated') {
          await auth.refresh();
          // The server still knows the session, or did not answer: try again later.
          if (!auth.expired) return { kind: 'retry' };
        }
        syncHooks.shortRetry =
          outcome.kind === 'retry' && outcome.retryAfter !== undefined && outcome.retryAfter <= 1;
        return outcome;
      } finally {
        if (live()) await recount();
      }
    }

    const loop = createSyncLoop({
      run,
      canRun: () => navigator.onLine && !auth.expired && !updateNeeded(),
      isVisible: () => document.visibilityState === 'visible',
      onRunning: (running) => {
        if (live()) store.syncing = running;
      },
    });
    const stopListening = onEventAppended((owner) => {
      if (owner !== userId) return;
      void recount();
      loop.appended();
    });

    void recount().then(() => loop.start());

    return {
      userId,
      loop,
      recount,
      async acknowledge() {
        const db = await events.database();
        const { rejected } = await readCounts(db);
        await db.kv.put({ key: SEEN_KEY, value: rejected });
        await recount();
      },
      stop() {
        abort.abort();
        loop.stop();
        stopListening();
        store.counts = null;
        store.failed = false;
        store.syncing = false;
      },
    };
  }

  store.acknowledge = () => current?.acknowledge() ?? Promise.resolve();
  syncHooks.syncNow = () => current?.loop.resume() ?? Promise.resolve();

  return {
    /** The signed-in user, or `null`. */
    user(userId: string | null) {
      if ((current?.userId ?? null) === userId) return;
      current?.stop();
      current = userId === null ? undefined : open(userId);
    },
    /** The network or the session came back. */
    resume: () => current?.loop.resume(),
    /** Another tab can have synced: read the state again. */
    recount: () => current?.recount(),
  };
}
