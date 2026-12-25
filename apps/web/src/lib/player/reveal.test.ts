import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { freeSpan, showInFree, watchCovered } from './reveal';

/** An 800 px window. The keyboard of the device makes only the visual viewport smaller. */
function device() {
  const view = Object.assign(new EventTarget(), { height: 800, offsetTop: 0, scale: 1 });
  vi.stubGlobal('visualViewport', view);
  vi.stubGlobal('innerHeight', 800);
  vi.spyOn(document.documentElement, 'clientHeight', 'get').mockReturnValue(800);
  return {
    view,
    resize(height: number) {
      view.height = height;
      view.dispatchEvent(new Event('resize'));
      vi.advanceTimersToNextFrame();
      vi.advanceTimersToNextFrame();
    },
  };
}

beforeEach(() => {
  vi.useFakeTimers();
});

afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

describe('the keyboard of the device', () => {
  it('is not part of the free part of the window', () => {
    const { view } = device();
    expect(freeSpan()).toEqual({ top: 0, bottom: 800 });
    view.height = 450;
    expect(freeSpan()).toEqual({ top: 0, bottom: 450 });
  });

  it('scrolls a box from behind the keyboard into view', () => {
    const { view } = device();
    const scrollBy = vi.fn();
    vi.stubGlobal('scrollBy', scrollBy);
    view.height = 450;
    showInFree({ top: 500, bottom: 600 });
    expect(scrollBy).toHaveBeenCalledExactlyOnceWith({ top: 150 });
  });

  it('tells when it opens or grows, not when it closes, and not after the end', () => {
    const keyboard = device();
    const grew = vi.fn();
    const end = watchCovered(grew);
    keyboard.resize(500);
    expect(grew).toHaveBeenCalledTimes(1);
    keyboard.resize(450);
    expect(grew).toHaveBeenCalledTimes(2);
    keyboard.resize(800);
    expect(grew).toHaveBeenCalledTimes(2);
    end();
    keyboard.resize(450);
    expect(grew).toHaveBeenCalledTimes(2);
  });

  it('is not a pinch zoom', () => {
    const { view } = device();
    view.height = 400;
    view.scale = 2;
    expect(freeSpan()).toEqual({ top: 0, bottom: 800 });
  });
});
