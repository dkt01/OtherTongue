import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { afterPaint } from './after-paint';

describe('afterPaint', () => {
  beforeEach(() => {
    vi.useFakeTimers();
  });
  afterEach(() => {
    vi.useRealTimers();
    vi.unstubAllGlobals();
  });

  const settled = (promise: Promise<void>) => {
    const state = { done: false };
    void promise.then(() => (state.done = true));
    return state;
  };

  it('ends in the task after the next frame', async () => {
    let frame: () => void = () => {};
    vi.stubGlobal('requestAnimationFrame', (run: () => void) => (frame = run));
    const state = settled(afterPaint(100));
    await vi.advanceTimersByTimeAsync(50);
    expect(state.done).toBe(false);
    frame();
    // Not in the frame itself: the browser has not painted yet.
    await Promise.resolve();
    expect(state.done).toBe(false);
    await vi.advanceTimersByTimeAsync(0);
    expect(state.done).toBe(true);
  });

  it('ends at the time limit with no frame, as in a background tab', async () => {
    vi.stubGlobal('requestAnimationFrame', () => 0);
    const state = settled(afterPaint(100));
    await vi.advanceTimersByTimeAsync(100);
    expect(state.done).toBe(true);
  });
});
