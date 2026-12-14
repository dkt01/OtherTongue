/**
 * The sync state that the pages show. The sync itself is in controller.ts, which loads after the
 * first screen.
 */
import type { Counts, SyncStatus } from './counts';

export function createSyncStore() {
  let counts = $state.raw<Counts | null>(null);
  let syncing = $state(false);
  let online = $state(navigator.onLine);
  let version = $state(0);
  let failed = $state(false);

  return {
    /** `null` until the database of the user is read. */
    get counts() {
      return counts;
    },
    set counts(value) {
      counts = value;
    },
    get syncing() {
      return syncing;
    },
    set syncing(value) {
      syncing = value;
    },
    get online() {
      return online;
    },
    set online(value) {
      online = value;
    },
    /** The sync code did not load, or the database of the user does not open. */
    get failed() {
      return failed;
    },
    set failed(value) {
      failed = value;
    },
    /** Goes up when a sync changes the events, so a page reads its progress again. */
    get version() {
      return version;
    },
    dataChanged() {
      version++;
    },
    /** "Got it" on the could-not-sync notice. The controller sets it. */
    acknowledge: async (): Promise<void> => {},
  };
}

export type SyncStore = ReturnType<typeof createSyncStore>;

export const syncStore = createSyncStore();

/** ADR-0002, "Sync state in the UI". `null` until the database of the user is read. */
export function syncStatus(): SyncStatus | null {
  const counts = syncStore.counts;
  if (!counts) return null;
  const { pending, rejected, cursor, lastSuccessAt } = counts;
  return { pending, rejected, cursor, lastSuccessAt };
}
