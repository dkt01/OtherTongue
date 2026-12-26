import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { freeSpan, showInFree, showInTask, watchCovered } from './reveal';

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

describe('the keyboard panel of the app', () => {
  const page = document.documentElement;

  /** The keyboard dock writes the panel height as a padding of the root element. */
  function panel(height: number) {
    page.style.scrollPaddingBottom = height > 0 ? `${height}px` : '';
  }

  /** The observer of the style runs after the task, and `watchCovered` then waits for one tick. */
  const settled = () => vi.advanceTimersByTimeAsync(0);

  afterEach(() => panel(0));

  it('tells after each other observer of the panel had its turn', async () => {
    device();
    const order: string[] = [];
    const end = watchCovered(() => order.push('grew'));
    // The lesson page follows the panel with an observer that starts later (keys-room.ts). The
    // browser calls the observers in the order of their start.
    const layout = new MutationObserver(() => order.push('layout'));
    layout.observe(page, { attributes: true, attributeFilter: ['style'] });
    panel(300);
    await settled();
    expect(order).toEqual(['layout', 'grew']);
    layout.disconnect();
    end();
  });

  it('tells when it opens or grows, not when it closes, and not after the end', async () => {
    device();
    const grew = vi.fn();
    const end = watchCovered(grew);
    panel(300);
    await settled();
    expect(grew).toHaveBeenCalledTimes(1);
    panel(400);
    await settled();
    expect(grew).toHaveBeenCalledTimes(2);
    panel(0);
    await settled();
    expect(grew).toHaveBeenCalledTimes(2);
    panel(400);
    end();
    await settled();
    expect(grew).toHaveBeenCalledTimes(2);
  });
});

describe('showInTask', () => {
  /** The part of a step that scrolls, from 64 px to 336 px of the window. */
  function task() {
    const panes = document.createElement('div');
    vi.spyOn(panes, 'getBoundingClientRect').mockReturnValue(new DOMRect(0, 64, 390, 272));
    const scrollBy = vi.fn();
    panes.scrollBy = scrollBy;
    return { panes, scrollBy };
  }

  it('scrolls the document while the bars are not pinned', () => {
    const { view } = device();
    const scrollBy = vi.fn();
    vi.stubGlobal('scrollBy', scrollBy);
    const { panes, scrollBy: inTask } = task();
    view.height = 450;
    showInTask({ top: 500, bottom: 600 }, panes, false);
    expect(scrollBy).toHaveBeenCalledExactlyOnceWith({ top: 150 });
    expect(inTask).not.toHaveBeenCalled();
  });

  it('scrolls the task while the bars are pinned: the box shows between the bars', () => {
    device();
    const scrollBy = vi.fn();
    vi.stubGlobal('scrollBy', scrollBy);
    const { panes, scrollBy: inTask } = task();
    // Below the part: the smallest scroll shows all of the box.
    showInTask({ top: 300, bottom: 400 }, panes, true);
    expect(inTask).toHaveBeenLastCalledWith({ top: 64 });
    // Above the part: the top of the box goes to the top of the part.
    showInTask({ top: 20, bottom: 120 }, panes, true);
    expect(inTask).toHaveBeenLastCalledWith({ top: -44 });
    // A box that is too high: its top goes to the top of the part.
    showInTask({ top: 100, bottom: 500 }, panes, true);
    expect(inTask).toHaveBeenLastCalledWith({ top: 36 });
    expect(scrollBy).not.toHaveBeenCalled();
  });

  it('does not scroll for a box that shows in the task', () => {
    device();
    const { panes, scrollBy } = task();
    showInTask({ top: 100, bottom: 300 }, panes, true);
    expect(scrollBy).not.toHaveBeenCalled();
  });

  it('keeps the box above the keyboard of the device, also in the pinned task', () => {
    const { view } = device();
    const { panes, scrollBy } = task();
    view.height = 300;
    showInTask({ top: 250, bottom: 320 }, panes, true);
    expect(scrollBy).toHaveBeenCalledExactlyOnceWith({ top: 20 });
  });
});
