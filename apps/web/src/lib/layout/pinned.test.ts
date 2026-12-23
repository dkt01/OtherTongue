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

  it('parts that fit only when they are pinned keep each state', () => {
    // Pinned: 250 px. Not pinned: 300 px.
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
    viewportHeight === null ? null : Object.assign(new EventTarget(), { height: viewportHeight });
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

describe('in a component', () => {
  it('starts again when a part comes or goes, and stops with the component', () => {
    const { view, frame, observers } = browser(553);
    // The header is 100 px high, and the place bar 300 px: 400 px of 553 px is 72%.
    vi.spyOn(HTMLElement.prototype, 'getBoundingClientRect').mockImplementation(function (
      this: HTMLElement,
    ) {
      return new DOMRect(0, 0, 360, this.tagName === 'NAV' ? 300 : 100);
    });
    const component = mount(PinnedHarness, { target: document.body });
    flushSync();
    const shell = document.querySelector('[data-testid="shell"]')!;
    const output = document.querySelector('output')!;
    const observed = () =>
      observers.filter((observer) => observer.live).map((o) => [...o.observed.keys()]);
    expect(shell.getAttribute(PINNED_ATTRIBUTE)).toBe('true');
    expect(output.textContent).toBe('pinned');
    expect(observed()).toEqual([[document.querySelector('header')]]);

    document.querySelector('button')!.click();
    flushSync();
    expect(shell.getAttribute(PINNED_ATTRIBUTE)).toBe('false');
    expect(output.textContent).toBe('not pinned');
    expect(observed()).toEqual([[document.querySelector('header'), document.querySelector('nav')]]);

    document.querySelector('button')!.click();
    flushSync();
    expect(shell.getAttribute(PINNED_ATTRIBUTE)).toBe('true');
    expect(output.textContent).toBe('pinned');
    expect(observed()).toEqual([[document.querySelector('header')]]);

    void unmount(component);
    flushSync();
    expect(observed()).toEqual([]);
    view!.dispatchEvent(new Event('resize'));
    window.dispatchEvent(new Event('resize'));
    expect(frame()).toBe(0);
  });
});
