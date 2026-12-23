import { flushSync, mount, unmount } from 'svelte';
import { afterEach, describe, expect, it, vi } from 'vitest';
import PinnedHarness from '../../test/PinnedHarness.svelte';
import {
  createPinnedState,
  fitsPinned,
  PINNED_ATTRIBUTE,
  pinnedParts,
  type PinnedMeasure,
  type PinnedPartsOptions,
} from './pinned';

const stops: (() => void)[] = [];

/**
 * Attaches to `root`, and stops after the test. An attachment that stays would get the window
 * events of the next test.
 */
function attach(
  root: HTMLElement,
  getParts: () => Iterable<Element | null | undefined>,
  options?: PinnedPartsOptions,
): () => void {
  const stop = pinnedParts(getParts, options)(root);
  stops.push(stop);
  return stop;
}

afterEach(() => {
  // Before the fake browser parts go away.
  for (const stop of stops.splice(0)) stop();
  document.body.replaceChildren();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

describe('the 50% rule', () => {
  it.each([360, 553, 740, 800, 1000])('at a viewport height of %i px', (viewport) => {
    expect(fitsPinned({ viewport, parts: viewport * 0.49 })).toBe(true);
    expect(fitsPinned({ viewport, parts: viewport * 0.5 })).toBe(true);
    expect(fitsPinned({ viewport, parts: viewport * 0.51 })).toBe(false);
  });

  it('a viewport of 360 by 553 px keeps parts of 276.5 px and less', () => {
    expect(fitsPinned({ viewport: 553, parts: 276 })).toBe(true);
    expect(fitsPinned({ viewport: 553, parts: 276.5 })).toBe(true);
    // The result "Not quite" of the mockup at this viewport: 277 px is 50.1%.
    expect(fitsPinned({ viewport: 553, parts: 277 })).toBe(false);
  });

  it('parts with no height fit', () => {
    expect(fitsPinned({ viewport: 553, parts: 0 })).toBe(true);
  });
});

/**
 * A layout for `createPinnedState`. The heights of the parts can differ between the two states.
 * `applied` and `changes` log each call.
 */
function layout(viewport: number, whenPinned: number, whenNotPinned = whenPinned) {
  const sizes = { viewport, whenPinned, whenNotPinned };
  let pinnedLayout = true;
  const applied: boolean[] = [];
  const changes: boolean[] = [];
  let measured = 0;
  const state = createPinnedState({
    measure: (): PinnedMeasure => {
      measured += 1;
      return {
        viewport: sizes.viewport,
        parts: pinnedLayout ? sizes.whenPinned : sizes.whenNotPinned,
      };
    },
    apply: (pinned) => {
      pinnedLayout = pinned;
      applied.push(pinned);
    },
    onChange: (pinned) => changes.push(pinned),
  });
  return { sizes, state, applied, changes, measured: () => measured };
}

describe('the state', () => {
  it('starts pinned, applies that, and reports the first state', () => {
    const { state, applied, changes } = layout(553, 200);
    expect(state.pinned).toBe(true);
    expect(applied).toEqual([true]);
    expect(changes).toEqual([]);
    state.update();
    expect(state.pinned).toBe(true);
    expect(applied).toEqual([true]);
    expect(changes).toEqual([true]);
  });

  it.each([
    [49, true],
    [50, true],
    [51, false],
  ])('parts that take %i% give pinned = %s', (percent, pinned) => {
    for (const viewport of [553, 740]) {
      const { state, changes } = layout(viewport, (viewport * percent) / 100);
      state.update();
      expect(state.pinned).toBe(pinned);
      expect(changes).toEqual([pinned]);
    }
  });

  it('follows a change of the viewport, of the text size and of a part', () => {
    const { sizes, state, changes } = layout(553, 216);
    state.update();
    // The viewport gets shorter: 216 px of 400 px is 54%.
    sizes.viewport = 400;
    state.update();
    expect(state.pinned).toBe(false);
    sizes.viewport = 553;
    state.update();
    expect(state.pinned).toBe(true);
    // Text at 200% makes each part 2 times as high.
    sizes.whenPinned = sizes.whenNotPinned = 432;
    state.update();
    expect(state.pinned).toBe(false);
    sizes.whenPinned = sizes.whenNotPinned = 216;
    state.update();
    expect(state.pinned).toBe(true);
    // One part grows by 61 px (for example the result shows in the action bar): 277 px is 50.1%.
    sizes.whenPinned = sizes.whenNotPinned = 277;
    state.update();
    expect(state.pinned).toBe(false);
    expect(changes).toEqual([true, false, true, false, true, false]);
  });

  it('makes no decision while the viewport has no height', () => {
    const { sizes, state, applied, changes } = layout(0, 300);
    state.update();
    expect(state.pinned).toBe(true);
    expect(applied).toEqual([true]);
    sizes.viewport = 553;
    state.update();
    expect(state.pinned).toBe(false);
    expect(changes).toEqual([true, false]);
  });

  it('starts in the state `initial`, with no pinned layout before it', () => {
    const applied: boolean[] = [];
    const state = createPinnedState({
      initial: false,
      measure: () => ({ viewport: 553, parts: 300 }),
      apply: (pinned) => applied.push(pinned),
    });
    expect(state.pinned).toBe(false);
    state.update();
    expect(state.pinned).toBe(false);
    expect(applied).toEqual([false]);
  });
});

describe('keep', () => {
  /** A layout where the parts are 300 px high when pinned and 250 px when not. It logs each call. */
  function logged(viewport: number) {
    const sizes = { viewport };
    const calls: string[] = [];
    let pinnedLayout = true;
    const state = createPinnedState({
      measure: () => ({ viewport: sizes.viewport, parts: pinnedLayout ? 300 : 250 }),
      apply: (pinned) => {
        pinnedLayout = pinned;
        calls.push(`apply ${pinned}`);
      },
      keep: () => {
        calls.push('keep');
        return () => calls.push('restore');
      },
      onChange: (pinned) => calls.push(`change ${pinned}`),
    });
    return { sizes, state, calls };
  }

  it('is not called when the layout does not change', () => {
    const { state, calls } = logged(700);
    for (let i = 0; i < 3; i += 1) state.update();
    expect(calls).toEqual(['apply true', 'change true']);
  });

  it('is around the change of the layout, before `onChange`', () => {
    const { sizes, state, calls } = logged(700);
    state.update();
    calls.length = 0;
    sizes.viewport = 553;
    state.update();
    expect(calls).toEqual(['keep', 'apply false', 'restore', 'change false']);
    sizes.viewport = 700;
    state.update();
    expect(calls.slice(4)).toEqual(['keep', 'apply true', 'restore', 'change true']);
  });

  it('is one time around a try of the pinned layout that fails', () => {
    const { sizes, state, calls } = logged(553);
    state.update();
    calls.length = 0;
    // 300 px of 560 px is more than 50% in the pinned layout: the state stays "not pinned".
    sizes.viewport = 560;
    state.update();
    expect(calls).toEqual(['keep', 'apply true', 'apply false', 'restore']);
    state.update();
    expect(calls).toHaveLength(4);
  });
});

describe('no loop', () => {
  it('a second update with the same heights changes nothing', () => {
    for (const parts of [200, 300]) {
      const { state, applied, changes } = layout(553, parts);
      state.update();
      const calls = [applied.length, changes.length];
      for (let i = 0; i < 10; i += 1) state.update();
      expect([applied.length, changes.length]).toEqual(calls);
    }
  });

  it('parts that fit only when they are not pinned stay not pinned', () => {
    // Pinned: 300 px of 553 px (54%). Not pinned: 250 px (45%). The state must not go back.
    const { state, applied, changes } = layout(553, 300, 250);
    state.update();
    expect(state.pinned).toBe(false);
    expect(applied).toEqual([true, false]);
    expect(changes).toEqual([false]);
    for (let i = 0; i < 10; i += 1) state.update();
    expect(state.pinned).toBe(false);
    expect(applied).toEqual([true, false]);
    expect(changes).toEqual([false]);
  });

  it('tries the pinned layout one time after a change, and reports nothing if it fails', () => {
    const { sizes, state, applied, changes } = layout(553, 300, 250);
    state.update();
    applied.length = 0;
    // 300 px of 560 px is still more than 50% in the pinned layout.
    sizes.viewport = 560;
    state.update();
    expect(state.pinned).toBe(false);
    expect(applied).toEqual([true, false]);
    for (let i = 0; i < 10; i += 1) state.update();
    expect(applied).toEqual([true, false]);
    expect(changes).toEqual([false]);
    // 300 px of 700 px fits in the pinned layout.
    sizes.viewport = 700;
    state.update();
    expect(state.pinned).toBe(true);
    expect(applied).toEqual([true, false, true]);
    expect(changes).toEqual([false, true]);
  });

  it('parts that are higher when not pinned: each state stays until the viewport changes', () => {
    // Pinned: 250 px. Not pinned: 300 px. At 553 px, the two states are stable.
    const { sizes, state, applied, changes } = layout(553, 250, 300);
    state.update();
    for (let i = 0; i < 10; i += 1) state.update();
    expect(state.pinned).toBe(true);
    expect(applied).toEqual([true]);
    sizes.viewport = 400;
    state.update();
    sizes.viewport = 553;
    for (let i = 0; i < 10; i += 1) state.update();
    expect(state.pinned).toBe(false);
    expect(applied).toEqual([true, false]);
    expect(changes).toEqual([true, false]);
  });

  it('holds for each pair of heights: a bounded update, then a stable state', () => {
    const viewport = 553;
    const heights = [0, 100, 276, 276.5, 277, 300, 553, 600];
    for (const whenPinned of heights) {
      for (const whenNotPinned of heights) {
        for (const start of [200, 400]) {
          // Each state starts from heights that are the same in the two layouts.
          const { sizes, state, applied, changes, measured } = layout(viewport, start);
          state.update();
          Object.assign(sizes, { whenPinned, whenNotPinned });
          const before = [applied.length, changes.length, measured()] as const;
          state.update();
          expect(applied.length - before[0]).toBeLessThanOrEqual(2);
          expect(changes.length - before[1]).toBeLessThanOrEqual(1);
          expect(measured() - before[2]).toBeLessThanOrEqual(3);
          // The state is pinned only if the parts fit in the pinned layout.
          if (state.pinned) expect(whenPinned).toBeLessThanOrEqual(viewport / 2);
          const settled = [state.pinned, applied.length, changes.length] as const;
          for (let i = 0; i < 5; i += 1) state.update();
          expect([state.pinned, applied.length, changes.length]).toEqual(settled);
        }
      }
    }
  });
});

/** Fake browser parts for `pinnedParts`: the viewport, the frames and the resize observer. */
function browser(viewportHeight: number | null, innerHeight = 800) {
  const view =
    viewportHeight === null
      ? null
      : Object.assign(new EventTarget(), { height: viewportHeight, scale: 1 });
  vi.stubGlobal('visualViewport', view);
  vi.stubGlobal('innerHeight', innerHeight);

  const frames = new Map<number, () => void>();
  let lastFrame = 0;
  vi.stubGlobal('requestAnimationFrame', (callback: () => void) => {
    lastFrame += 1;
    frames.set(lastFrame, callback);
    return lastFrame;
  });
  vi.stubGlobal('cancelAnimationFrame', (id: number) => frames.delete(id));

  const observers: { callback: () => void; observed: Map<Element, unknown>; live: boolean }[] = [];
  vi.stubGlobal(
    'ResizeObserver',
    class {
      private readonly entry: (typeof observers)[number];
      constructor(callback: () => void) {
        this.entry = { callback, observed: new Map(), live: true };
        observers.push(this.entry);
      }
      observe(element: Element, options?: unknown) {
        this.entry.observed.set(element, options);
      }
      disconnect() {
        this.entry.live = false;
        this.entry.observed.clear();
      }
    },
  );

  return {
    view,
    frames,
    observers,
    /** Runs the frames that wait. Returns their count. */
    frame(): number {
      const waiting = [...frames.values()];
      frames.clear();
      for (const callback of waiting) callback();
      return waiting.length;
    },
    /** A resize observer notification for each observer that is live. */
    notify(): void {
      for (const observer of observers) if (observer.live) observer.callback();
    },
  };
}

/** True for the element that the helper adds to read `100svh`. */
const isProbe = (element: HTMLElement): boolean => element.style.position === 'fixed';

/**
 * Gives the small viewport (`100svh`) a height. Without this call its height is 0, as in a browser
 * that does not know `svh`.
 */
function smallViewport(height: number): void {
  vi.spyOn(HTMLElement.prototype, 'getBoundingClientRect').mockImplementation(function (
    this: HTMLElement,
  ) {
    return new DOMRect(0, 0, 0, isProbe(this) ? height : 0);
  });
}

/** Each value that the helper writes to `data-pinned` of the element, from this call on. */
function writesOf(root: HTMLElement): string[] {
  const writes: string[] = [];
  const write = root.setAttribute.bind(root);
  root.setAttribute = (name: string, value: string) => {
    if (name === PINNED_ATTRIBUTE) writes.push(value);
    write(name, value);
  };
  return writes;
}

/** An element with a height that the test can change. `measured` counts the reads. */
function part(height: number) {
  const element = document.createElement('div');
  const box = { height, measured: 0 };
  element.getBoundingClientRect = () => {
    box.measured += 1;
    return new DOMRect(0, 0, 360, box.height);
  };
  return { element, box };
}

describe('the attachment', () => {
  it('sets the attribute at once, and keeps parts of 50% at 360 by 553 px', () => {
    browser(553);
    const root = document.createElement('div');
    const header = part(64);
    const places = part(72);
    const actions = part(140.5);
    const changes: boolean[] = [];
    attach(root, () => [header.element, places.element, actions.element], {
      onChange: (pinned) => changes.push(pinned),
    });
    // 276.5 px of 553 px is 50%.
    expect(root.getAttribute(PINNED_ATTRIBUTE)).toBe('true');
    expect(changes).toEqual([true]);
  });

  it('does not pin parts of 50.1% at 360 by 553 px', () => {
    browser(553);
    const root = document.createElement('div');
    attach(root, () => [part(64).element, part(72).element, part(141).element]);
    expect(root.getAttribute(PINNED_ATTRIBUTE)).toBe('false');
  });

  it('follows a resize of the viewport', () => {
    const { view, frame } = browser(553);
    const root = document.createElement('div');
    const changes: boolean[] = [];
    attach(root, () => [part(216).element], { onChange: (pinned) => changes.push(pinned) });
    expect(root.getAttribute(PINNED_ATTRIBUTE)).toBe('true');

    view!.height = 400;
    view!.dispatchEvent(new Event('resize'));
    // The measurement waits for the frame.
    expect(root.getAttribute(PINNED_ATTRIBUTE)).toBe('true');
    expect(frame()).toBe(1);
    expect(root.getAttribute(PINNED_ATTRIBUTE)).toBe('false');

    view!.height = 553;
    window.dispatchEvent(new Event('resize'));
    frame();
    expect(root.getAttribute(PINNED_ATTRIBUTE)).toBe('true');
    expect(changes).toEqual([true, false, true]);
  });

  it('follows a change of the text size and of one part', () => {
    const { frame, notify, observers } = browser(740);
    const root = document.createElement('div');
    const header = part(64);
    const actions = part(152);
    attach(root, () => [header.element, actions.element]);
    expect(root.getAttribute(PINNED_ATTRIBUTE)).toBe('true');
    expect(observers).toHaveLength(1);
    expect([...observers[0]!.observed]).toEqual([
      [header.element, { box: 'border-box' }],
      [actions.element, { box: 'border-box' }],
    ]);

    // Text at 200%: 432 px of 740 px is 58%.
    header.box.height = 128;
    actions.box.height = 304;
    notify();
    frame();
    expect(root.getAttribute(PINNED_ATTRIBUTE)).toBe('false');

    header.box.height = 64;
    actions.box.height = 152;
    notify();
    frame();
    expect(root.getAttribute(PINNED_ATTRIBUTE)).toBe('true');

    // The action bar grows: 64 px and 307 px are 371 px, and 50% is 370 px.
    actions.box.height = 307;
    notify();
    frame();
    expect(root.getAttribute(PINNED_ATTRIBUTE)).toBe('false');
  });

  it('measures one time for many events in one frame', () => {
    const { view, frame, frames, notify } = browser(553);
    const bar = part(200);
    attach(document.createElement('div'), () => [bar.element]);
    bar.box.measured = 0;
    notify();
    notify();
    view!.dispatchEvent(new Event('resize'));
    window.dispatchEvent(new Event('resize'));
    expect(frames.size).toBe(1);
    frame();
    expect(bar.box.measured).toBe(1);
    // A later event asks for a new frame.
    notify();
    expect(frames.size).toBe(1);
  });

  it('stops: no observer, no listener, no frame and no attribute', () => {
    const { view, frame, frames, notify, observers } = browser(553);
    const root = document.createElement('div');
    const bar = part(200);
    const changes: boolean[] = [];
    const stop = attach(root, () => [bar.element], { onChange: (pinned) => changes.push(pinned) });
    // A frame waits when the component goes away.
    notify();
    expect(frames.size).toBe(1);
    stop();
    expect(frames.size).toBe(0);
    expect(observers[0]!.live).toBe(false);
    expect(root.hasAttribute(PINNED_ATTRIBUTE)).toBe(false);

    bar.box.height = 500;
    bar.box.measured = 0;
    view!.height = 300;
    view!.dispatchEvent(new Event('resize'));
    window.dispatchEvent(new Event('resize'));
    expect(frame()).toBe(0);
    expect(bar.box.measured).toBe(0);
    expect(root.hasAttribute(PINNED_ATTRIBUTE)).toBe(false);
    expect(changes).toEqual([true]);
  });

  it('counts a part inside another part one time, and skips an empty entry', () => {
    const { observers } = browser(553);
    const root = document.createElement('div');
    const actions = part(250);
    const result = part(120);
    actions.element.append(result.element);
    attach(root, () => [null, actions.element, result.element, actions.element, undefined]);
    // 250 px fits. 370 px does not.
    expect(root.getAttribute(PINNED_ATTRIBUTE)).toBe('true');
    expect([...observers[0]!.observed.keys()]).toEqual([actions.element]);
  });

  it('with no parts, the state is pinned', () => {
    browser(553);
    const root = document.createElement('div');
    attach(root, () => []);
    expect(root.getAttribute(PINNED_ATTRIBUTE)).toBe('true');
  });

  it('uses the window height when the browser has no visual viewport', () => {
    const { frame } = browser(null, 553);
    const root = document.createElement('div');
    attach(root, () => [part(277).element]);
    expect(root.getAttribute(PINNED_ATTRIBUTE)).toBe('false');
    vi.stubGlobal('innerHeight', 554);
    window.dispatchEvent(new Event('resize'));
    frame();
    expect(root.getAttribute(PINNED_ATTRIBUTE)).toBe('true');
  });

  it('a pinch zoom does not change the state', () => {
    const { view, frame } = browser(553);
    const root = document.createElement('div');
    attach(root, () => [part(216).element]);
    expect(root.getAttribute(PINNED_ATTRIBUTE)).toBe('true');
    const writes = writesOf(root);
    // At a zoom of 2, the visual viewport shows 276.5 CSS px of the layout. The text size did not
    // change: 216 px is still 39% of the 553 px.
    Object.assign(view!, { height: 276.5, scale: 2 });
    view!.dispatchEvent(new Event('resize'));
    frame();
    expect(root.getAttribute(PINNED_ATTRIBUTE)).toBe('true');
    expect(writes).toEqual([]);
  });

  it('a pinch zoom keeps parts of exactly 50% pinned', () => {
    const { view, frame } = browser(553);
    const root = document.createElement('div');
    attach(root, () => [part(276.5).element]);
    expect(root.getAttribute(PINNED_ATTRIBUTE)).toBe('true');
    // A browser can keep the height with less precision. Then the product is not exactly 553, for
    // example 552.99999 at a zoom of 1.1.
    for (const scale of [1.1, 1.37, 2.6, 3.3, 4.9]) {
      const height = Math.fround(553 / scale);
      expect(height * scale).not.toBe(553);
      Object.assign(view!, { height, scale });
      view!.dispatchEvent(new Event('resize'));
      frame();
      expect(root.getAttribute(PINNED_ATTRIBUTE)).toBe('true');
    }
    // A zoom on a viewport that is too short stays "not pinned".
    Object.assign(view!, { height: 552 / 2, scale: 2 });
    view!.dispatchEvent(new Event('resize'));
    frame();
    expect(root.getAttribute(PINNED_ATTRIBUTE)).toBe('false');
  });

  it('settles when the URL bar of a phone follows the state', () => {
    // The small viewport (URL bar in view) is 553 px high, and the parts are 277 px: 50.1%.
    smallViewport(553);
    const { view, frame } = browser(553);
    const root = document.createElement('div');
    const writes = writesOf(root);
    const changes: boolean[] = [];
    attach(root, () => [part(277).element], { onChange: (pinned) => changes.push(pinned) });
    expect(root.getAttribute(PINNED_ATTRIBUTE)).toBe('false');
    // Not pinned: the document scrolls, the URL bar hides, and the viewport is 609 px (277 px is
    // 45%). Pinned: the document does not scroll, the bar shows, and the viewport is 553 px.
    for (let i = 0; i < 10; i += 1) {
      view!.height = root.getAttribute(PINNED_ATTRIBUTE) === 'true' ? 553 : 609;
      view!.dispatchEvent(new Event('resize'));
      frame();
      expect(root.getAttribute(PINNED_ATTRIBUTE)).toBe('false');
    }
    expect(writes).toEqual(['true', 'false']);
    expect(changes).toEqual([false]);
  });

  it('the height is the small viewport at most, and the system keyboard makes it smaller', () => {
    smallViewport(553);
    // The URL bar is hidden: 609 px. 300 px is 49% of that, but 54% of the small viewport.
    const { view, frame } = browser(609);
    const root = document.createElement('div');
    const bar = part(300);
    attach(root, () => [bar.element]);
    expect(root.getAttribute(PINNED_ATTRIBUTE)).toBe('false');
    bar.box.height = 276.5;
    view!.dispatchEvent(new Event('resize'));
    frame();
    expect(root.getAttribute(PINNED_ATTRIBUTE)).toBe('true');
    // The system keyboard leaves 300 px: 276.5 px is 92%.
    view!.height = 300;
    view!.dispatchEvent(new Event('resize'));
    frame();
    expect(root.getAttribute(PINNED_ATTRIBUTE)).toBe('false');
  });

  it('without `svh` in the browser, the height is the visible viewport', () => {
    // The probe has no height here.
    browser(609);
    const root = document.createElement('div');
    attach(root, () => [part(300).element]);
    expect(root.getAttribute(PINNED_ATTRIBUTE)).toBe('true');
  });

  it('adds one element to read the small viewport, and removes it at the stop', () => {
    browser(553);
    const before = document.body.childElementCount;
    const stop = attach(document.createElement('div'), () => [part(200).element]);
    expect(document.body.childElementCount).toBe(before + 1);
    const probe = document.body.lastElementChild as HTMLElement;
    expect(isProbe(probe)).toBe(true);
    expect(probe.style.visibility).toBe('hidden');
    expect(probe.style.pointerEvents).toBe('none');
    stop();
    expect(document.body.childElementCount).toBe(before);
  });

  it('a new start on the same element starts from the last state', () => {
    const { frame, notify } = browser(553);
    const root = document.createElement('div');
    const bar = part(300);
    const stop = attach(root, () => [bar.element]);
    expect(root.getAttribute(PINNED_ATTRIBUTE)).toBe('false');
    stop();
    expect(root.hasAttribute(PINNED_ATTRIBUTE)).toBe(false);

    // The pinned layout must not come back, not even for one write: it would move the scroll.
    const writes = writesOf(root);
    const changes: boolean[] = [];
    const other = part(100);
    const stopSecond = attach(root, () => [bar.element, other.element], {
      onChange: (pinned) => changes.push(pinned),
    });
    expect(root.getAttribute(PINNED_ATTRIBUTE)).toBe('false');
    expect(writes).toEqual(['false']);
    // The new start reports its first state.
    expect(changes).toEqual([false]);

    // It still follows the parts.
    bar.box.height = 100;
    notify();
    frame();
    expect(root.getAttribute(PINNED_ATTRIBUTE)).toBe('true');
    stopSecond();
    writes.length = 0;
    attach(root, () => [bar.element, other.element]);
    expect(writes).toEqual(['true']);

    // Another element starts pinned.
    const fresh = document.createElement('div');
    const freshWrites = writesOf(fresh);
    attach(fresh, () => [part(300).element]);
    expect(freshWrites).toEqual(['true', 'false']);
  });

  it('parts that fit only when they are not pinned stay not pinned, with no more writes', () => {
    const { frame, notify } = browser(553);
    const root = document.createElement('div');
    const bar = part(300);
    // The layout of the caller breaks the rule: the bar is lower when it is not pinned.
    const write = root.setAttribute.bind(root);
    let writes = 0;
    root.setAttribute = (name: string, value: string) => {
      writes += 1;
      write(name, value);
      bar.box.height = value === 'true' ? 300 : 250;
    };
    const changes: boolean[] = [];
    attach(root, () => [bar.element], { onChange: (pinned) => changes.push(pinned) });
    expect(root.getAttribute(PINNED_ATTRIBUTE)).toBe('false');
    expect(writes).toBe(2);
    for (let i = 0; i < 10; i += 1) {
      notify();
      frame();
    }
    expect(root.getAttribute(PINNED_ATTRIBUTE)).toBe('false');
    expect(writes).toBe(2);
    expect(changes).toEqual([false]);
  });
});

describe('the scroll position at a change of the state', () => {
  /**
   * A fake page: a header (the pinned part), then `main` (the scroll box) with a button, then a
   * status line. Pinned: `main` scrolls. Not pinned: the document scrolls, and `main` is `gap` px
   * lower. As in a browser, a box that can no longer scroll goes back to its top. `main` is
   * 100 px below the top of the document and 300 px high. The button is 500 px below the top of
   * the content.
   */
  function fakePage(gap = 0) {
    const root = document.createElement('div');
    const header = part(100);
    const main = document.createElement('main');
    const button = document.createElement('button');
    const status = document.createElement('p');
    main.append(button);
    root.append(header.element, main, status);
    document.body.append(root);

    const scroll = { document: 0, main: 0 };
    const pinned = () => root.getAttribute(PINNED_ATTRIBUTE) !== 'false';
    const write = root.setAttribute.bind(root);
    root.setAttribute = (name: string, value: string) => {
      write(name, value);
      scroll[pinned() ? 'document' : 'main'] = 0;
    };
    const scrolls = (element: Element, key: keyof typeof scroll, can: () => boolean) => {
      Object.defineProperty(element, 'scrollTop', { configurable: true, get: () => scroll[key] });
      element.scrollTo = ((to: ScrollToOptions) => {
        expect(to.behavior).toBe('instant');
        if (can()) scroll[key] = Math.max(0, to.top ?? 0);
      }) as Element['scrollTo'];
    };
    const html = document.documentElement;
    scrolls(html, 'document', () => !pinned());
    scrolls(main, 'main', pinned);
    // The other boxes around `main` do not scroll. The fake DOM would let them.
    const noScroll = (() => undefined) as Element['scrollTo'];
    document.body.scrollTo = noScroll;
    root.scrollTo = noScroll;
    stops.push(() => {
      Reflect.deleteProperty(html, 'scrollTop');
      Reflect.deleteProperty(html, 'scrollTo');
      Reflect.deleteProperty(document.body, 'scrollTo');
    });
    const mainTop = () => 100 + (pinned() ? 0 : gap) - scroll.document;
    const mainHeight = () => (pinned() ? 300 : 2000);
    main.getBoundingClientRect = () => new DOMRect(0, mainTop(), 360, mainHeight());
    Object.defineProperty(main, 'clientHeight', { get: mainHeight });
    const size = { button: 20 };
    button.getBoundingClientRect = () =>
      new DOMRect(0, mainTop() + 500 - scroll.main, 360, size.button);
    // Pinned, the status line is in view below `main`. Not pinned, it is after the content.
    status.getBoundingClientRect = () =>
      new DOMRect(0, pinned() ? 400 : 2100 - scroll.document, 360, 20);
    // The style of the fake layout: only `main` clips its content, while it scrolls.
    vi.spyOn(window, 'getComputedStyle').mockImplementation(
      (element) =>
        ({ overflowY: element === main && pinned() ? 'auto' : 'visible' }) as CSSStyleDeclaration,
    );
    const intoView = vi.fn<(options: ScrollIntoViewOptions) => void>();
    button.scrollIntoView = intoView as Element['scrollIntoView'];
    return { root, header, main, button, scroll, size, intoView };
  }

  /** Sets the height of the visible viewport, and runs the measurement. */
  function resize({ view, frame }: ReturnType<typeof browser>, height: number): void {
    view!.height = height;
    view!.dispatchEvent(new Event('resize'));
    frame();
  }

  it('goes from the scroll box to the document, and back', () => {
    const fake = browser(553);
    const { root, header, main, scroll } = fakePage();
    attach(root, () => [header.element], { scrollBox: () => main });
    expect(root.getAttribute(PINNED_ATTRIBUTE)).toBe('true');
    scroll.main = 400;

    // 100 px of 150 px is 67%.
    resize(fake, 150);
    expect(root.getAttribute(PINNED_ATTRIBUTE)).toBe('false');
    expect(scroll).toEqual({ document: 400, main: 0 });

    resize(fake, 553);
    expect(root.getAttribute(PINNED_ATTRIBUTE)).toBe('true');
    expect(scroll).toEqual({ document: 0, main: 400 });
  });

  it('a scroll box that moves at the change does not show the place: its content does', () => {
    const fake = browser(553);
    // Not pinned, the scroll box is 2 px lower.
    const { root, header, main, scroll } = fakePage(2);
    attach(root, () => [header.element], { scrollBox: () => main });
    scroll.main = 400;

    // The content was 300 px above the viewport. The document scrolls the 2 px too.
    resize(fake, 150);
    expect(scroll).toEqual({ document: 402, main: 0 });
    resize(fake, 553);
    expect(scroll).toEqual({ document: 0, main: 400 });
  });

  it('does not scroll when the page was at its top', () => {
    const fake = browser(553);
    // The status line moves by 1700 px, and the scroll box by 2 px. The page does not follow them.
    const { root, header, main, scroll } = fakePage(2);
    attach(root, () => [header.element], { scrollBox: () => main });
    resize(fake, 150);
    expect(root.getAttribute(PINNED_ATTRIBUTE)).toBe('false');
    expect(scroll).toEqual({ document: 0, main: 0 });
    resize(fake, 553);
    expect(root.getAttribute(PINNED_ATTRIBUTE)).toBe('true');
    expect(scroll).toEqual({ document: 0, main: 0 });
  });

  it('without the option `scrollBox`, it does not scroll', () => {
    const fake = browser(553);
    const { root, header, scroll } = fakePage();
    attach(root, () => [header.element]);
    scroll.main = 400;
    resize(fake, 150);
    expect(root.getAttribute(PINNED_ATTRIBUTE)).toBe('false');
    expect(scroll).toEqual({ document: 0, main: 0 });
  });

  it('reads the option `scrollBox` at each change of the state', () => {
    const fake = browser(553);
    const { root, header, main, scroll } = fakePage();
    const scrollBox = vi.fn(() => main);
    attach(root, () => [header.element], { scrollBox });
    // The first measurement did not change the layout.
    expect(scrollBox).not.toHaveBeenCalled();
    scroll.main = 400;
    resize(fake, 150);
    resize(fake, 553);
    expect(scrollBox).toHaveBeenCalledTimes(2);
  });

  it('brings a control with the focus in the scroll box fully in view, if it showed', () => {
    const fake = browser(553);
    const { root, header, main, button, scroll, intoView } = fakePage();
    attach(root, () => [header.element], { scrollBox: () => main });
    resize(fake, 150);
    button.focus();

    // The button is at 100 + 500 - 100 px, in a viewport of 800 px. Pinned, `main` ends at
    // 400 px, so the button is below the part of `main` that shows.
    scroll.document = 100;
    resize(fake, 553);
    expect(root.getAttribute(PINNED_ATTRIBUTE)).toBe('true');
    expect(scroll).toEqual({ document: 0, main: 100 });
    expect(intoView.mock.calls).toEqual([
      [{ block: 'nearest', inline: 'nearest', behavior: 'instant' }],
    ]);

    // Now the button does not show: `main` clips it. The next change leaves it there.
    intoView.mockClear();
    resize(fake, 150);
    expect(scroll).toEqual({ document: 100, main: 0 });
    expect(intoView).not.toHaveBeenCalled();
  });

  it('does not move the page to an edge of a control that is higher than the view', () => {
    const fake = browser(553);
    const { root, header, main, button, scroll, size, intoView } = fakePage();
    attach(root, () => [header.element], { scrollBox: () => main });
    resize(fake, 150);
    button.focus();
    // The viewport is 800 px high. Pinned, `main` shows 300 px of its content.
    size.button = 301;
    scroll.document = 100;
    resize(fake, 553);
    expect(scroll).toEqual({ document: 0, main: 100 });
    expect(intoView).not.toHaveBeenCalled();
  });

  it('does not bring back a control that the reader scrolled away from', () => {
    const fake = browser(553);
    const { root, header, main, button, scroll, intoView } = fakePage();
    attach(root, () => [header.element], { scrollBox: () => main });
    resize(fake, 150);
    button.focus();
    // The button is at 100 + 500 - 1500 px: above the viewport.
    scroll.document = 1500;
    resize(fake, 553);
    expect(scroll).toEqual({ document: 0, main: 1500 });
    expect(intoView).not.toHaveBeenCalled();
  });
});

describe('in a component', () => {
  it('starts again when a part comes or goes, and stops with the component', () => {
    const { view, frame, observers } = browser(553);
    // The header is 100 px high, and the place bar 300 px: 400 px of 553 px is 72%. The small
    // viewport is 553 px high.
    vi.spyOn(HTMLElement.prototype, 'getBoundingClientRect').mockImplementation(function (
      this: HTMLElement,
    ) {
      const heights: Record<string, number> = { HEADER: 100, NAV: 300 };
      return new DOMRect(0, 0, 360, isProbe(this) ? 553 : (heights[this.tagName] ?? 0));
    });
    const component = mount(PinnedHarness, { target: document.body });
    flushSync();
    const shell = document.querySelector('[data-testid="shell"]')!;
    const output = document.querySelector('output')!;
    const changes = document.querySelector('data')!;
    const observed = () =>
      observers.filter((observer) => observer.live).map((o) => [...o.observed.keys()]);
    expect(shell.getAttribute(PINNED_ATTRIBUTE)).toBe('true');
    expect(output.textContent).toBe('pinned');
    expect(observed()).toEqual([[document.querySelector('header')]]);
    // `onChange` reads a state of the component. That did not start the attachment again.
    expect(changes.textContent).toBe('1');
    expect(observers).toHaveLength(1);

    document.querySelector('button')!.click();
    flushSync();
    expect(shell.getAttribute(PINNED_ATTRIBUTE)).toBe('false');
    expect(output.textContent).toBe('not pinned');
    expect(observed()).toEqual([[document.querySelector('header'), document.querySelector('nav')]]);
    expect(changes.textContent).toBe('2');
    expect(observers).toHaveLength(2);

    document.querySelector('button')!.click();
    flushSync();
    expect(shell.getAttribute(PINNED_ATTRIBUTE)).toBe('true');
    expect(output.textContent).toBe('pinned');
    expect(observed()).toEqual([[document.querySelector('header')]]);
    // This start was "not pinned" at first, from the last state, and then it measured.
    expect(changes.textContent).toBe('3');
    expect(observers).toHaveLength(3);

    void unmount(component);
    flushSync();
    expect(observed()).toEqual([]);
    view!.dispatchEvent(new Event('resize'));
    window.dispatchEvent(new Event('resize'));
    expect(frame()).toBe(0);
  });
});
