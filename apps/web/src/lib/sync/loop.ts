/**
 * When to sync (ADR-0002, "Sync protocol", rows "Retry", "Busy", "Triggers" and "One sync at a
 * time"): at the start, at the `online` event, 5 s after a new event and every 5 min while the
 * page is visible. After a failure it waits longer each time, and at least `Retry-After`.
 */
import type { Outcome } from './engine';

export const DEBOUNCE_MS = 5000;
export const PERIOD_MS = 5 * 60_000;
export const BACKOFF_FIRST_MS = 2000;
export const BACKOFF_MAX_MS = 5 * 60_000;
/** Longest `Retry-After`. A much larger value overflows `setTimeout`, which then fires at once. */
export const RETRY_AFTER_MAX_S = 24 * 60 * 60;
/** Spread of the wait after `Retry-After`. */
const RETRY_AFTER_JITTER_MS = 1000;

/** 2 s, 4 s, 8 s and so on up to 5 min, each up to 25 % shorter or longer. `failures` >= 1. */
export function backoffMs(failures: number, random: () => number): number {
  const base = Math.min(BACKOFF_FIRST_MS * 2 ** (failures - 1), BACKOFF_MAX_MS);
  return Math.min(Math.round(base * (0.75 + random() / 2)), BACKOFF_MAX_MS);
}

/** Runs `work` while no other tab syncs. The protocol is also correct without the lock. */
export function withSyncLock<T>(work: () => Promise<T>): Promise<T> {
  const locks = globalThis.navigator?.locks;
  return locks ? (locks.request('sync', work) as Promise<T>) : work();
}

export interface LoopDeps {
  run: () => Promise<Outcome>;
  /** False while offline, signed out of the server or too old: then nothing is sent. */
  canRun: () => boolean;
  isVisible: () => boolean;
  onRunning: (running: boolean) => void;
  lock?: typeof withSyncLock;
  random?: () => number;
}

export function createSyncLoop({
  run,
  canRun,
  isVisible,
  onRunning,
  lock = withSyncLock,
  random = Math.random,
}: LoopDeps) {
  let stopped = false;
  let running = false;
  /** A trigger came during a run. */
  let again = false;
  let failures = 0;
  /** No request before this time (`Retry-After`), in `Date.now()` milliseconds. */
  let holdUntil = 0;
  let retry: ReturnType<typeof setTimeout> | undefined;
  let debounce: ReturnType<typeof setTimeout> | undefined;
  let period: ReturnType<typeof setInterval> | undefined;

  function cancelRetry() {
    clearTimeout(retry);
    retry = undefined;
  }

  function later(retryAfter: number | undefined) {
    failures++;
    let delay = backoffMs(failures, random);
    if (retryAfter !== undefined) {
      const wait = Math.min(retryAfter, RETRY_AFTER_MAX_S) * 1000;
      holdUntil = Date.now() + wait;
      delay = wait + Math.round(random() * RETRY_AFTER_JITTER_MS);
    }
    retry = setTimeout(() => {
      retry = undefined;
      void request();
    }, delay);
  }

  /** Syncs now, unless a wait runs. */
  async function request(): Promise<void> {
    if (stopped || retry !== undefined || !canRun()) return;
    if (running) {
      again = true;
      return;
    }
    running = true;
    again = false;
    let outcome: Outcome;
    try {
      outcome = await lock(async (): Promise<Outcome> => {
        if (stopped || !canRun()) return { kind: 'done' };
        onRunning(true);
        return run();
      });
    } catch (error) {
      if (!stopped) console.warn('sync: a run failed', error);
      outcome = { kind: 'retry' };
    }
    running = false;
    onRunning(false);
    if (stopped) return;
    if (outcome.kind === 'retry') return later(outcome.retryAfter);
    failures = 0;
    // The session can come back while a run ends with a 401. `canRun` blocks while it is gone.
    if (again && (outcome.kind === 'done' || outcome.kind === 'unauthenticated')) await request();
  }

  return {
    start() {
      // The caller can stop the loop before it starts it.
      if (stopped) return Promise.resolve();
      period = setInterval(() => {
        if (isVisible()) void request();
      }, PERIOD_MS);
      return request();
    },
    /** The network or the session came back: a wait without `Retry-After` ends now. */
    resume() {
      if (Date.now() >= holdUntil) {
        cancelRetry();
        failures = 0;
      }
      return request();
    },
    /** A new event: sync 5 s after the last one. */
    appended() {
      clearTimeout(debounce);
      debounce = setTimeout(() => void request(), DEBOUNCE_MS);
    },
    stop() {
      stopped = true;
      cancelRetry();
      clearTimeout(debounce);
      clearInterval(period);
    },
  };
}
