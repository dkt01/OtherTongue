// The scroll position of a main page for each history entry. A real browser checks "Back",
// "Forward" and a reload in the frame of the main pages (e2e/places.spec.ts).
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { keepScroll, SCROLL_KEY } from './scroll-memory';

const html = document.documentElement;
let box: HTMLElement;
let stop = () => {};
/** The frames that wait, as the browser holds them, each with its number. */
const frames = new Map<number, () => void>();
let lastFrame = 0;
/** The time of `performance.now()`, in ms. */
let clock = 0;

/** Runs the frames that wait now. A frame that they ask for waits for the next call. */
function frame() {
  const now = [...frames.values()];
  frames.clear();
  for (const run of now) run();
}

/** A part that scrolls: `height` px of content in a view of `view` px. It clamps, as a browser. */
function scroller(element: HTMLElement, height: number, view: number) {
  let top = 0;
  const size = { height };
  Object.defineProperties(element, {
    clientHeight: { configurable: true, get: () => view },
    scrollHeight: { configurable: true, get: () => Math.max(size.height, view) },
    scrollTop: {
      configurable: true,
      get: () => top,
      set: (to: number) => (top = Math.min(Math.max(to, 0), Math.max(size.height - view, 0))),
    },
  });
  return size;
}

/** The learner scrolls the part to this position. */
function scrollTo(element: HTMLElement, top: number) {
  element.scrollTop = top;
  (element === html ? window : element).dispatchEvent(new Event('scroll'));
}

/** The rectangle of an element, from its top to its bottom in the window. */
function place(element: Element, top: number, bottom: number) {
  element.getBoundingClientRect = () => new DOMRect(0, top, 360, bottom - top);
}

const saved = (): unknown => (history.state as Record<string, unknown> | null)?.[SCROLL_KEY];

/** The page shell with a `main` of 400 px between the bars, and a page of `height` px in it. */
function pinned(height = 2000) {
  const page = scroller(box, height, 400);
  scroller(html, 600, 600);
  place(box, 100, 500);
  return page;
}

/** Nothing is pinned: `main` is as high as its content, and the document scrolls. */
function notPinned(height = 2000) {
  scroller(box, height, height);
  return scroller(html, height + 200, 600);
}

/** `ready`: the page shows its content, not only its loading blocks. */
function start(ready?: () => boolean) {
  const end = keepScroll(ready)(box);
  // Svelte ends an attachment one time.
  stop = () => {
    stop = () => {};
    end();
  };
}

beforeEach(() => {
  vi.useFakeTimers();
  clock = 0;
  frames.clear();
  vi.spyOn(performance, 'now').mockImplementation(() => clock);
  vi.stubGlobal('requestAnimationFrame', (run: () => void) => {
    frames.set(++lastFrame, run);
    return lastFrame;
  });
  vi.stubGlobal('cancelAnimationFrame', (id: number) => frames.delete(id));
  vi.stubGlobal('innerHeight', 600);
  history.replaceState(null, '', '/');
  history.scrollRestoration = 'auto';
  box = document.body.appendChild(document.createElement('main'));
  box.tabIndex = -1;
  box.innerHTML = '<h1 tabindex="-1">Learn</h1><a href="/you">You</a>';
});

afterEach(() => {
  stop();
  stop = () => {};
  box.remove();
  for (const name of ['clientHeight', 'scrollHeight', 'scrollTop'])
    Reflect.deleteProperty(html, name);
  vi.useRealTimers();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

describe('keepScroll saves the position', () => {
  it('when a scroll of the box rests, and keeps the other fields of the history entry', () => {
    pinned();
    history.replaceState({ otFromList: true }, '');
    start();
    scrollTo(box, 300);
    vi.advanceTimersByTime(100);
    scrollTo(box, 640.4);
    vi.advanceTimersByTime(149);
    expect(saved()).toBeUndefined();
    vi.advanceTimersByTime(1);
    expect(history.state).toEqual({ otFromList: true, [SCROLL_KEY]: 640 });
  });

  it('of the document while nothing is pinned', () => {
    notPinned();
    start();
    scrollTo(html, 480);
    vi.advanceTimersByTime(150);
    expect(saved()).toBe(480);
  });

  it('as 0 after a scroll back to the top', () => {
    pinned();
    start();
    scrollTo(box, 300);
    vi.advanceTimersByTime(150);
    scrollTo(box, 0);
    vi.advanceTimersByTime(150);
    expect(saved()).toBe(0);
  });

  it('at a click, before the click adds a history entry', () => {
    pinned();
    start();
    scrollTo(box, 300);
    const link = box.querySelector('a')!;
    link.addEventListener('click', (event) => {
      event.preventDefault();
      expect(saved()).toBe(300);
      history.pushState(null, '', '/you');
    });
    link.click();
    vi.advanceTimersByTime(150);
    // The new entry has no position.
    expect(saved()).toBeUndefined();
  });

  it('when the page goes away before the scroll rests', () => {
    pinned();
    start();
    scrollTo(box, 300);
    window.dispatchEvent(new Event('pagehide'));
    expect(saved()).toBe(300);
  });

  it('not to the entry of another page', () => {
    pinned();
    start();
    scrollTo(box, 300);
    // A script, not a click, opened the page.
    history.pushState(null, '', '/settings');
    vi.advanceTimersByTime(150);
    expect(saved()).toBeUndefined();
  });

  it('not at a click with no scroll before it', () => {
    pinned();
    start();
    box.querySelector('a')!.dispatchEvent(new Event('click', { bubbles: true }));
    expect(history.state).toBeNull();
  });

  it('not after the box went away', () => {
    pinned();
    start();
    scrollTo(box, 300);
    stop();
    vi.advanceTimersByTime(150);
    scrollTo(box, 500);
    vi.advanceTimersByTime(150);
    expect(saved()).toBeUndefined();
  });

  it('and goes on when the browser refuses a call', () => {
    pinned();
    start();
    const refuse = vi.spyOn(history, 'replaceState').mockImplementationOnce(() => {
      throw new DOMException('too many calls', 'SecurityError');
    });
    scrollTo(box, 300);
    vi.advanceTimersByTime(150);
    expect(refuse).toHaveBeenCalledTimes(1);
    scrollTo(box, 320);
    vi.advanceTimersByTime(150);
    expect(saved()).toBe(320);
  });
});

describe('keepScroll restores the position', () => {
  it('of the box when the page comes, in the next frame', () => {
    pinned();
    history.replaceState({ [SCROLL_KEY]: 640 }, '');
    start();
    expect(box.scrollTop).toBe(0);
    frame();
    expect(box.scrollTop).toBe(640);
    expect(html.scrollTop).toBe(0);
  });

  it('of the document while nothing is pinned, also when the position is from the pinned layout', () => {
    notPinned();
    history.replaceState({ [SCROLL_KEY]: 640 }, '');
    start();
    frame();
    expect(box.scrollTop).toBe(0);
    expect(html.scrollTop).toBe(640);
  });

  it('after "Back" in the same page shell, also to the top', () => {
    pinned();
    history.replaceState({ [SCROLL_KEY]: 0 }, '');
    start();
    frame();
    history.replaceState({ [SCROLL_KEY]: 700 }, '');
    window.dispatchEvent(new PopStateEvent('popstate'));
    frame();
    expect(box.scrollTop).toBe(700);
    history.replaceState({ [SCROLL_KEY]: 0 }, '');
    window.dispatchEvent(new PopStateEvent('popstate'));
    frame();
    expect(box.scrollTop).toBe(0);
  });

  it('not for an entry with no position: the page stays where it is', () => {
    pinned();
    start();
    scrollTo(box, 300);
    history.pushState(null, '', '/script');
    window.dispatchEvent(new PopStateEvent('popstate'));
    frame();
    expect(box.scrollTop).toBe(300);
    expect(frames.size).toBe(0);
  });

  it('as near as the page lets it, each time more content comes', () => {
    const page = pinned(500);
    history.replaceState({ [SCROLL_KEY]: 640 }, '');
    start();
    frame();
    expect(box.scrollTop).toBe(100);
    // A scroll of the page itself, for example to a title that got the focus, is not undone
    // while no content comes.
    box.scrollTop = 0;
    frame();
    expect(box.scrollTop).toBe(0);
    page.height = 800;
    frame();
    expect(box.scrollTop).toBe(400);
    page.height = 2000;
    frame();
    expect(box.scrollTop).toBe(640);
  });

  it('again when a part comes above the part in view and the browser moves the page', () => {
    const page = pinned();
    history.replaceState({ [SCROLL_KEY]: 640 }, '');
    start();
    frame();
    clock = 400;
    // The path of Learn comes after the card, and the scroll anchor keeps the part below it.
    page.height = 2900;
    box.scrollTop = 1540;
    frame();
    expect(box.scrollTop).toBe(640);
    // The content must be the same for half a second again.
    clock = 899;
    frame();
    page.height = 2950;
    box.scrollTop = 1590;
    frame();
    expect(box.scrollTop).toBe(640);
  });

  it('until the content is the same for half a second', () => {
    const page = pinned();
    history.replaceState({ [SCROLL_KEY]: 640 }, '');
    start();
    frame();
    clock = 499;
    frame();
    expect(frames.size).toBe(1);
    clock = 500;
    frame();
    expect(frames.size).toBe(0);
    // The goal ended: a later change of the page moves nothing.
    page.height = 2900;
    box.scrollTop = 1540;
    frame();
    expect(box.scrollTop).toBe(1540);
  });

  it('only when the page shows its content, after the focus that the content brings', () => {
    pinned();
    history.replaceState({ [SCROLL_KEY]: 640 }, '');
    let content = false;
    start(() => content);
    // The loading blocks are high enough for the position. The page does not move yet.
    frame();
    clock = 600;
    frame();
    expect(box.scrollTop).toBe(0);
    expect(frames.size).toBe(1);
    content = true;
    frame();
    expect(box.scrollTop).toBe(640);
  });

  it('not when the content comes after 3 seconds', () => {
    pinned();
    history.replaceState({ [SCROLL_KEY]: 640 }, '');
    let content = false;
    start(() => content);
    frame();
    clock = 3000;
    frame();
    content = true;
    frame();
    expect(box.scrollTop).toBe(0);
    expect(frames.size).toBe(0);
  });

  it('for 3 seconds at most, when the page stays too short', () => {
    const page = pinned(500);
    history.replaceState({ [SCROLL_KEY]: 640 }, '');
    start();
    frame();
    clock = 2999;
    frame();
    expect(frames.size).toBe(1);
    clock = 3000;
    frame();
    expect(frames.size).toBe(0);
    page.height = 2000;
    frame();
    expect(box.scrollTop).toBe(100);
  });

  it('for 3 seconds at most, when the content does not stop to change', () => {
    const page = pinned();
    history.replaceState({ [SCROLL_KEY]: 640 }, '');
    start();
    for (clock = 0; clock < 3000; clock += 400) {
      page.height += 10;
      frame();
      expect(frames.size).toBe(1);
    }
    frame();
    expect(frames.size).toBe(0);
  });

  it.each(['wheel', 'touchmove', 'keydown', 'pointerdown'])(
    'not after the learner used the page: %s',
    (input) => {
      const page = pinned(500);
      history.replaceState({ [SCROLL_KEY]: 640 }, '');
      start();
      frame();
      box.dispatchEvent(new Event(input, { bubbles: true }));
      page.height = 2000;
      frame();
      expect(box.scrollTop).toBe(100);
      expect(frames.size).toBe(0);
      // The scroll of the learner is saved again.
      scrollTo(box, 250);
      vi.advanceTimersByTime(150);
      expect(saved()).toBe(250);
    },
  );

  it('and saves no position before the goal ends', () => {
    const page = pinned(500);
    history.replaceState({ [SCROLL_KEY]: 640 }, '');
    start();
    frame();
    // The move of this module, and a scroll that the content caused.
    scrollTo(box, 0);
    vi.advanceTimersByTime(150);
    expect(saved()).toBe(640);
    page.height = 2000;
    frame();
    box.dispatchEvent(new Event('scroll'));
    vi.advanceTimersByTime(150);
    expect(saved()).toBe(640);
    // After the goal, a scroll is saved again.
    clock = 500;
    frame();
    scrollTo(box, 700);
    vi.advanceTimersByTime(150);
    expect(saved()).toBe(700);
  });

  it('and saves the position of the page when the goal ends at another position', () => {
    pinned(500);
    history.replaceState({ [SCROLL_KEY]: 640 }, '');
    start();
    frame();
    clock = 3000;
    frame();
    expect(saved()).toBe(640);
    vi.advanceTimersByTime(150);
    expect(saved()).toBe(100);
  });

  it('and saves the position of the page when the learner ends the goal with no scroll', () => {
    pinned(500);
    history.replaceState({ [SCROLL_KEY]: 640 }, '');
    start();
    frame();
    box.dispatchEvent(new Event('keydown', { bubbles: true }));
    vi.advanceTimersByTime(150);
    expect(saved()).toBe(100);
    // A later key with no goal saves nothing.
    history.replaceState(null, '');
    box.dispatchEvent(new Event('keydown', { bubbles: true }));
    vi.advanceTimersByTime(150);
    expect(saved()).toBeUndefined();
  });

  it('and drops a position that waited for its rest at "Back"', () => {
    pinned();
    start();
    scrollTo(box, 300);
    window.dispatchEvent(new PopStateEvent('popstate'));
    vi.advanceTimersByTime(150);
    expect(saved()).toBeUndefined();
  });

  it('not after the box went away', () => {
    pinned();
    history.replaceState({ [SCROLL_KEY]: 640 }, '');
    start();
    stop();
    frame();
    window.dispatchEvent(new PopStateEvent('popstate'));
    frame();
    expect(box.scrollTop).toBe(0);
  });

  it('not from a field that is not a number', () => {
    pinned();
    history.replaceState({ [SCROLL_KEY]: '640' }, '');
    start();
    expect(frames.size).toBe(0);
  });
});

describe('keepScroll keeps the focus in view at the restored position', () => {
  let title: HTMLElement;

  /** The page comes back at 640 px with the focus on the title, which is at `top` in the window. */
  function arriveWithTitleAt(top: number, bottom: number) {
    pinned();
    history.replaceState({ [SCROLL_KEY]: 640 }, '');
    title = box.querySelector('h1')!;
    title.scrollIntoView = vi.fn();
    start();
    title.focus();
    place(title, top, bottom);
    frame();
  }

  it('gives the focus to the box, with no scroll, when no part of the title shows', () => {
    const focus = vi.spyOn(box, 'focus');
    // Above the box, which starts at 100 px.
    arriveWithTitleAt(-540, -500);
    expect(document.activeElement).toBe(box);
    expect(focus).toHaveBeenCalledExactlyOnceWith({ preventScroll: true });
    expect(title.scrollIntoView).not.toHaveBeenCalled();
    expect(box.scrollTop).toBe(640);
    // The end of the goal moves no focus again.
    clock = 500;
    frame();
    expect(focus).toHaveBeenCalledTimes(1);
  });

  it('counts a title under a bar as out of view', () => {
    // In the window, but above the top of the box: the top bar is there.
    arriveWithTitleAt(60, 100);
    expect(document.activeElement).toBe(box);
  });

  it('brings a title that shows partly fully into view, and it keeps the focus', () => {
    arriveWithTitleAt(80, 120);
    expect(document.activeElement).toBe(title);
    expect(title.scrollIntoView).toHaveBeenCalledWith({ block: 'nearest' });
  });

  it('leaves the focus on a title that gets it after the move and is in view', () => {
    pinned();
    history.replaceState({ [SCROLL_KEY]: 640 }, '');
    title = box.querySelector('h1')!;
    title.scrollIntoView = vi.fn();
    start();
    frame();
    // The browser scrolled to the title when it got the focus.
    title.focus();
    box.scrollTop = 0;
    place(title, 110, 150);
    clock = 500;
    frame();
    expect(document.activeElement).toBe(title);
    expect(box.scrollTop).toBe(0);
    expect(frames.size).toBe(0);
  });

  it('counts a control below the window as out of view while nothing is pinned', () => {
    notPinned();
    place(box, -640, 1360);
    history.replaceState({ [SCROLL_KEY]: 640 }, '');
    const link = box.querySelector('a')!;
    start();
    link.focus();
    place(link, 700, 740);
    frame();
    expect(document.activeElement).toBe(box);
  });

  it('moves no focus that is outside the box, or on the box, or on no control', () => {
    const outside = document.body.appendChild(document.createElement('button'));
    pinned();
    history.replaceState({ [SCROLL_KEY]: 640 }, '');
    const focus = vi.spyOn(box, 'focus');
    start();
    for (const control of [outside, box, null]) {
      if (control) control.focus();
      else (document.activeElement as HTMLElement).blur();
      focus.mockClear();
      window.dispatchEvent(new PopStateEvent('popstate'));
      frame();
      clock += 500;
      frame();
      expect(focus).not.toHaveBeenCalled();
      expect(document.activeElement).toBe(control ?? document.body);
    }
    outside.remove();
  });

  it('also when the content did not come in time', () => {
    const page = pinned(500);
    history.replaceState({ [SCROLL_KEY]: 640 }, '');
    title = box.querySelector('h1')!;
    start();
    title.focus();
    place(title, -60, -20);
    frame();
    expect(document.activeElement).toBe(title);
    clock = 3000;
    frame();
    expect(document.activeElement).toBe(box);
    expect(page.height).toBe(500);
  });
});

describe('keepScroll takes the scroll position from the browser', () => {
  it('while a box is in the page, and gives it back after the last one', () => {
    pinned();
    start();
    expect(history.scrollRestoration).toBe('manual');
    // The page shell of the next page comes before the one of this page goes away.
    const next = document.body.appendChild(document.createElement('main'));
    const stopNext = keepScroll()(next);
    stop();
    expect(history.scrollRestoration).toBe('manual');
    stopNext();
    expect(history.scrollRestoration).toBe('auto');
    next.remove();
  });

  it('again when a page shell comes after a page with none', () => {
    pinned();
    start();
    stop();
    expect(history.scrollRestoration).toBe('auto');
    start();
    expect(history.scrollRestoration).toBe('manual');
  });
});
