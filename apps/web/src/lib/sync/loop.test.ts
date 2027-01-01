import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { Outcome } from './engine';
import {
  backoffMs,
  BACKOFF_MAX_MS,
  createSyncLoop,
  DEBOUNCE_MS,
  PERIOD_MS,
  RETRY_AFTER_MAX_S,
  withSyncLock,
} from './loop';

beforeEach(() => vi.useFakeTimers());
afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

const tick = (ms = 0) => vi.advanceTimersByTimeAsync(ms);

function setup(outcomes: Outcome[] = []) {
  const state = { can: true, visible: true };
  const run = vi.fn(async (): Promise<Outcome> => outcomes.shift() ?? { kind: 'done' });
  const onRunning = vi.fn();
  const loop = createSyncLoop({
    run,
    onRunning,
    canRun: () => state.can,
    isVisible: () => state.visible,
    random: () => 0.5,
  });
  return { loop, run, state, onRunning };
}

describe('backoffMs', () => {
  it('doubles from 2 s up to 5 min', () => {
    const half = () => 0.5;
    expect([1, 2, 3, 4].map((n) => backoffMs(n, half))).toEqual([2000, 4000, 8000, 16000]);
    expect(backoffMs(30, half)).toBe(BACKOFF_MAX_MS);
  });

  it('spreads the wait and never passes 5 min', () => {
    expect(backoffMs(1, () => 0)).toBe(1500);
    expect(backoffMs(1, () => 1)).toBe(2500);
    expect(backoffMs(30, () => 1)).toBe(BACKOFF_MAX_MS);
  });
});

describe('triggers', () => {
  it('leaves no timer when it stops before its start', async () => {
    const { loop, run } = setup();
    loop.stop();
    await loop.start();
    expect(vi.getTimerCount()).toBe(0);
    expect(run).not.toHaveBeenCalled();
  });

  it('limits a very large Retry-After, so it does not retry at once', async () => {
    const { loop, run } = setup([{ kind: 'retry', retryAfter: 1e12 }]);
    await loop.start();
    await tick(RETRY_AFTER_MAX_S * 1000 - 1);
    expect(run).toHaveBeenCalledOnce();
    await tick(1000);
    expect(run.mock.calls.length).toBeGreaterThan(1);
    loop.stop();
  });

  it('syncs at the start and every 5 min while the page is visible', async () => {
    const { loop, run, state } = setup();
    await loop.start();
    expect(run).toHaveBeenCalledTimes(1);
    await tick(PERIOD_MS);
    expect(run).toHaveBeenCalledTimes(2);
    state.visible = false;
    await tick(PERIOD_MS);
    expect(run).toHaveBeenCalledTimes(2);
  });

  it('syncs 5 s after the last new event', async () => {
    const { loop, run } = setup();
    loop.appended();
    await tick(DEBOUNCE_MS - 1);
    loop.appended();
    await tick(DEBOUNCE_MS - 1);
    expect(run).not.toHaveBeenCalled();
    await tick(1);
    expect(run).toHaveBeenCalledOnce();
  });

  it('sends nothing while it cannot run', async () => {
    const { loop, run, state } = setup();
    state.can = false;
    await loop.start();
    await tick(PERIOD_MS);
    expect(run).not.toHaveBeenCalled();
    state.can = true;
    await loop.resume();
    expect(run).toHaveBeenCalledOnce();
  });

  it('runs once more for a trigger that comes during a run', async () => {
    const { loop, run } = setup();
    let finish!: (o: Outcome) => void;
    run.mockImplementationOnce(() => new Promise<Outcome>((resolve) => (finish = resolve)));
    void loop.start();
    await tick();
    void loop.resume();
    void loop.resume();
    expect(run).toHaveBeenCalledTimes(1);
    finish({ kind: 'done' });
    await tick();
    expect(run).toHaveBeenCalledTimes(2);
  });

  it.each([
    ['runs again when the session came back', true, 2],
    ['stays stopped while the session is gone', false, 1],
  ])('after a 401, %s before the run ended', async (_name, signedIn, runs) => {
    const { loop, run, state } = setup();
    let finish!: (o: Outcome) => void;
    run.mockImplementationOnce(() => new Promise<Outcome>((resolve) => (finish = resolve)));
    void loop.start();
    await tick();
    // A trigger during the run, then the 401 ends the session.
    void loop.resume();
    state.can = false;
    if (signedIn) {
      state.can = true;
      void loop.resume();
    }
    finish({ kind: 'unauthenticated' });
    await tick();
    expect(run).toHaveBeenCalledTimes(runs);
    loop.stop();
  });

  it('stops all timers', async () => {
    const { loop, run } = setup([{ kind: 'retry' }]);
    await loop.start();
    loop.appended();
    loop.stop();
    await tick(PERIOD_MS * 2);
    expect(run).toHaveBeenCalledOnce();
    expect(vi.getTimerCount()).toBe(0);
  });
});

describe('failures', () => {
  it('waits longer after each failure, and starts again after a success', async () => {
    const { loop, run } = setup([
      { kind: 'retry' },
      { kind: 'retry' },
      { kind: 'done' },
      { kind: 'retry' },
    ]);
    await loop.start();
    await tick(1999);
    expect(run).toHaveBeenCalledTimes(1);
    await tick(1);
    expect(run).toHaveBeenCalledTimes(2);
    await tick(4000);
    expect(run).toHaveBeenCalledTimes(3);
    await loop.resume();
    await tick(2000);
    expect(run).toHaveBeenCalledTimes(5);
  });

  it('treats an error as a failure', async () => {
    vi.spyOn(console, 'warn').mockImplementation(() => {});
    const { loop, run, onRunning } = setup();
    run.mockRejectedValueOnce(new Error('quota'));
    await loop.start();
    expect(onRunning).toHaveBeenLastCalledWith(false);
    await tick(2000);
    expect(run).toHaveBeenCalledTimes(2);
  });

  it('does not let a new event shorten a wait, and `online` ends it', async () => {
    const { loop, run } = setup([{ kind: 'retry' }, { kind: 'retry' }]);
    await loop.start();
    await tick(2000);
    loop.appended();
    await tick(3999);
    expect(run).toHaveBeenCalledTimes(2);
    await loop.resume();
    expect(run).toHaveBeenCalledTimes(3);
  });

  it('waits at least Retry-After, also after `online`', async () => {
    const { loop, run } = setup([{ kind: 'retry', retryAfter: 60 }]);
    await loop.start();
    await tick(30_000);
    await loop.resume();
    expect(run).toHaveBeenCalledOnce();
    await tick(29_999);
    expect(run).toHaveBeenCalledOnce();
    await tick(501);
    expect(run).toHaveBeenCalledTimes(2);
  });

  it.each(['update', 'unauthenticated', 'deleted'] as const)(
    'sets no retry timer after %s',
    async (kind) => {
      const { loop, run } = setup([{ kind }]);
      await loop.start();
      await tick(PERIOD_MS - 1);
      expect(run).toHaveBeenCalledOnce();
    },
  );
});

describe('withSyncLock', () => {
  it('runs inside the "sync" lock', async () => {
    const request = vi.fn((_name: string, work: () => Promise<number>) => work());
    vi.stubGlobal('navigator', { locks: { request } });
    expect(await withSyncLock(async () => 1)).toBe(1);
    expect(request).toHaveBeenCalledWith('sync', expect.any(Function));
  });

  it('runs with no Web Locks', async () => {
    vi.stubGlobal('navigator', {});
    expect(await withSyncLock(async () => 2)).toBe(2);
  });
});
