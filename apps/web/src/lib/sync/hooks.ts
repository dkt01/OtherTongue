/**
 * Two things that the install box reads from the sync loop. They are here, not in the store, so
 * that the first chunk does not carry them.
 */
export const syncHooks = {
  /** The last run ended with HTTP 429 and a `Retry-After` of 1 s or less. */
  shortRetry: false,
  /** Starts a sync now, unless a wait runs. The controller sets it. */
  syncNow: (): Promise<void> => Promise.resolve(),
};
