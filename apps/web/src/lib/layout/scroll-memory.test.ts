// The scroll position of a main page for each history entry. A real browser checks "Back",
// "Forward" and a reload in the frame of the main pages (e2e/places.spec.ts).
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { keepScroll, SCROLL_KEY, type PlaceBox } from './scroll-memory';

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
function start(ready: () => boolean = () => true) {
  const end = keepScroll(box, ready);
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
  // Each test starts as a document that loaded: the entry that shows came from the history.
  window.dispatchEvent(new PopStateEvent('popstate'));
  box = document.body.appendChild(document.createElement('main'));
  box.tabIndex = -1;
  box.innerHTML = '<h1 tabindex="-1">Learn</h1><a href="/you">You</a>';
  // The app opens each page itself (plain-click.ts): the browser follows no link.
  box.addEventListener('click', (event) => event.preventDefault());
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
    // The new entry has no position yet.
    expect(saved()).toBeUndefined();
  });

  it('at a click with no scroll before it, also with no press of a pointer', () => {
    pinned();
    start();
    const link = box.querySelector('a')!;
    link.addEventListener('click', () => {
      expect(saved()).toBe(0);
      history.pushState(null, '', '/you');
    });
    // Assistive technology sends a click with no `pointerdown` and no `keydown`.
    link.dispatchEvent(new Event('click', { bubbles: true }));
    expect(saved()).toBeUndefined();
  });

  it('for a new entry in the same box, after a rest: it starts where the page is', () => {
    pinned();
    start();
    scrollTo(box, 300);
    vi.advanceTimersByTime(150);
    const link = box.querySelector('a')!;
    // The Dictionary shows a word beside its list, and the list keeps its position.
    link.addEventListener('click', () => history.pushState({ otFromResults: true }, '', '/you'));
    link.click();
    vi.advanceTimersByTime(149);
    expect(saved()).toBeUndefined();
    vi.advanceTimersByTime(1);
    expect(history.state).toEqual({ otFromResults: true, [SCROLL_KEY]: 300 });
  });

  it('for a new entry, from the scroll of its page and not from the rest of the click', () => {
    pinned();
    start();
    scrollTo(box, 300);
    const link = box.querySelector('a')!;
    link.addEventListener('click', () => history.pushState(null, '', '/you'));
    link.click();
    vi.advanceTimersByTime(100);
    // On a phone, a word starts at its top.
    scrollTo(box, 0);
    vi.advanceTimersByTime(149);
    expect(saved()).toBeUndefined();
    vi.advanceTimersByTime(1);
    expect(saved()).toBe(0);
  });

  it('for an entry with no position when the box comes, after a rest', () => {
    pinned();
    history.replaceState({ otFromList: true }, '');
    start();
    vi.advanceTimersByTime(149);
    expect(saved()).toBeUndefined();
    vi.advanceTimersByTime(1);
    // "Back" and "Forward" of the browser can leave the entry with no click.
    expect(history.state).toEqual({ otFromList: true, [SCROLL_KEY]: 0 });
  });

  it('with no call when the entry has the position already', () => {
    pinned();
    start();
    scrollTo(box, 300);
    vi.advanceTimersByTime(150);
    const write = vi.spyOn(history, 'replaceState');
    box.querySelector('a')!.dispatchEvent(new Event('click', { bubbles: true }));
    window.dispatchEvent(new Event('pagehide'));
    vi.advanceTimersByTime(150);
    expect(write).not.toHaveBeenCalled();
    expect(saved()).toBe(300);
  });

  it('when the page goes away before the scroll rests', () => {
    pinned();
    start();
    scrollTo(box, 300);
    window.dispatchEvent(new Event('pagehide'));
    expect(saved()).toBe(300);
  });

  it('when the page goes away with no scroll before it', () => {
    pinned();
    start();
    window.dispatchEvent(new Event('pagehide'));
    expect(saved()).toBe(0);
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
    // That position is then the position of the entry.
    vi.advanceTimersByTime(150);
    expect(saved()).toBe(300);
  });

  it('not in a box that comes after a click: the learner opened that page', () => {
    pinned();
    start();
    const link = box.querySelector('a')!;
    link.addEventListener('click', () => history.pushState(null, '', '/you'));
    link.click();
    // The page shows its loading blocks in this box, and its entry gets its first position.
    vi.advanceTimersByTime(150);
    expect(saved()).toBe(0);
    stop();
    // The content comes in a new box. The page did a scroll of its own before that.
    box.scrollTop = 300;
    start();
    frame();
    expect(box.scrollTop).toBe(300);
    expect(frames.size).toBe(0);
    // A scroll is saved again.
    scrollTo(box, 400);
    vi.advanceTimersByTime(150);
    expect(saved()).toBe(400);
  });

  it('not in a second box of an entry that got its first position in this visit', () => {
    pinned();
    start();
    vi.advanceTimersByTime(150);
    expect(saved()).toBe(0);
    stop();
    box.scrollTop = 300;
    start();
    frame();
    expect(box.scrollTop).toBe(300);
    expect(frames.size).toBe(0);
  });

  it('in a box that came after a click, when a "Back" follows in the same frame', () => {
    pinned();
    start();
    box.querySelector('a')!.click();
    stop();
    history.replaceState({ [SCROLL_KEY]: 640 }, '');
    // The page of a "Back" can bring its box before the `popstate` gets to this module.
    start();
    window.dispatchEvent(new PopStateEvent('popstate'));
    frame();
    expect(box.scrollTop).toBe(640);
  });

  it('in each box that comes after "Back", also when no box was there at the "Back"', () => {
    pinned();
    start();
    const link = box.querySelector('a')!;
    link.addEventListener('click', () => history.pushState(null, '', '/lesson'));
    link.click();
    // The lesson has no page shell.
    stop();
    history.replaceState({ [SCROLL_KEY]: 640 }, '', '/');
    window.dispatchEvent(new PopStateEvent('popstate'));
    // The loading blocks, then the content in a new box.
    for (const ready of [false, true]) {
      start(() => ready);
      frame();
      expect(box.scrollTop).toBe(ready ? 640 : 0);
      stop();
    }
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
    // The entry keeps its position for the next time.
    vi.advanceTimersByTime(150);
    expect(saved()).toBe(640);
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

  it.each(['wheel', 'touchmove', 'keydown', 'pointerdown', 'click'])(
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
    pinned();
    history.replaceState({ [SCROLL_KEY]: 640 }, '');
    start();
    frame();
    // The page scrolled to a title that got the focus.
    box.scrollTop = 600;
    clock = 500;
    frame();
    expect(saved()).toBe(640);
    vi.advanceTimersByTime(150);
    expect(saved()).toBe(600);
  });

  it('and saves the position of the page when the learner ends the goal with no scroll', () => {
    pinned();
    history.replaceState({ [SCROLL_KEY]: 640 }, '');
    start();
    frame();
    box.scrollTop = 600;
    box.dispatchEvent(new Event('keydown', { bubbles: true }));
    vi.advanceTimersByTime(150);
    expect(saved()).toBe(600);
    // A later key with no goal saves nothing.
    history.replaceState(null, '');
    box.dispatchEvent(new Event('keydown', { bubbles: true }));
    vi.advanceTimersByTime(150);
    expect(saved()).toBeUndefined();
  });

  it.each(['the 3 seconds end', 'the learner presses a key'])(
    'and keeps the saved position when the goal ends before its content is there: %s',
    (how) => {
      const page = pinned(500);
      history.replaceState({ [SCROLL_KEY]: 640 }, '');
      start();
      frame();
      expect(box.scrollTop).toBe(100);
      if (how === 'the 3 seconds end') {
        clock = 3000;
        frame();
      } else box.dispatchEvent(new Event('keydown', { bubbles: true }));
      frame();
      expect(frames.size).toBe(0);
      expect(box.scrollTop).toBe(100);
      vi.advanceTimersByTime(150);
      expect(saved()).toBe(640);
      // A click to another page and the end of the page do not save the short position.
      box.querySelector('a')!.click();
      window.dispatchEvent(new Event('pagehide'));
      vi.advanceTimersByTime(150);
      expect(saved()).toBe(640);
      // The learner scrolls: that position is saved.
      page.height = 2000;
      scrollTo(box, 250);
      vi.advanceTimersByTime(150);
      expect(saved()).toBe(250);
    },
  );

  it('and keeps the saved position while the page shows only its loading blocks', () => {
    pinned();
    history.replaceState({ [SCROLL_KEY]: 640 }, '');
    start(() => false);
    frame();
    // The blocks are high enough for the position, but the content is not there.
    box.querySelector('a')!.click();
    frame();
    expect(frames.size).toBe(0);
    vi.advanceTimersByTime(150);
    expect(saved()).toBe(640);
  });

  it('not after a click with no press of a pointer, and the click saves the position', () => {
    const page = pinned();
    history.replaceState({ [SCROLL_KEY]: 640 }, '');
    start();
    frame();
    // The page scrolled to a title that got the focus.
    box.scrollTop = 600;
    const link = box.querySelector('a')!;
    link.addEventListener('click', () => {
      // The goal ended before the save of the click: the entry has the position of the page.
      expect(saved()).toBe(600);
      history.pushState(null, '', '/you');
    });
    link.dispatchEvent(new Event('click', { bubbles: true }));
    // The new page gets its content. It does not go to the position of the page before.
    page.height = 2900;
    box.scrollTop = 0;
    frame();
    expect(box.scrollTop).toBe(0);
    expect(frames.size).toBe(0);
    vi.advanceTimersByTime(150);
    expect(saved()).toBe(0);
  });

  it('not after the address changed with no click and no "Back"', () => {
    const page = pinned(500);
    history.replaceState({ [SCROLL_KEY]: 640 }, '');
    start();
    frame();
    expect(box.scrollTop).toBe(100);
    // A script opened another page in the same box.
    history.pushState(null, '', '/script');
    page.height = 2000;
    frame();
    expect(box.scrollTop).toBe(100);
    expect(frames.size).toBe(0);
    // The new entry gets the position of the page.
    vi.advanceTimersByTime(150);
    expect(saved()).toBe(100);
  });

  it('not after the app put another page in the entry, with a new address and no state', () => {
    const page = pinned(500);
    history.replaceState({ [SCROLL_KEY]: 640 }, '');
    start();
    frame();
    // "Back to the path" with no entry to go back to (App.svelte).
    history.replaceState(null, '', '/script');
    page.height = 2000;
    frame();
    expect(box.scrollTop).toBe(100);
    expect(frames.size).toBe(0);
    vi.advanceTimersByTime(150);
    expect(saved()).toBe(100);
  });

  it('also after the entry got a new address and kept its state', () => {
    const page = pinned(500);
    history.replaceState({ otFromResults: true, [SCROLL_KEY]: 640 }, '');
    start();
    frame();
    expect(box.scrollTop).toBe(100);
    // A word of the Dictionary gets the address of its lexeme (DictionaryEntry.svelte).
    history.replaceState(history.state, '', '/dictionary/te-word');
    page.height = 2000;
    frame();
    expect(box.scrollTop).toBe(640);
    expect(frames.size).toBe(1);
    // The goal ends as each other one. A later scroll is saved under the new address.
    clock = 500;
    frame();
    expect(frames.size).toBe(0);
    scrollTo(box, 700);
    vi.advanceTimersByTime(150);
    expect(history.state).toEqual({ otFromResults: true, [SCROLL_KEY]: 700 });
    expect(location.pathname).toBe('/dictionary/te-word');
  });

  it('and drops a position that waited for its rest at "Back"', () => {
    pinned();
    start();
    scrollTo(box, 300);
    // The browser shows another entry, which has its own position.
    history.replaceState({ [SCROLL_KEY]: 700 }, '');
    window.dispatchEvent(new PopStateEvent('popstate'));
    vi.advanceTimersByTime(150);
    expect(saved()).toBe(700);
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

describe('keepScroll goes to the place that a part of the page gives', () => {
  /** The part gives this position. Nothing: the saved position is the goal. */
  const give = (at: () => number | undefined) => ((box as PlaceBox).otPlace = at);

  it('in place of the saved position', () => {
    pinned();
    history.replaceState({ [SCROLL_KEY]: 640 }, '');
    give(() => 900);
    start();
    frame();
    expect(box.scrollTop).toBe(900);
    expect(html.scrollTop).toBe(0);
  });

  it('in the document while nothing is pinned', () => {
    notPinned();
    history.replaceState({ [SCROLL_KEY]: 640 }, '');
    give(() => 900);
    start();
    frame();
    expect(box.scrollTop).toBe(0);
    expect(html.scrollTop).toBe(900);
  });

  it('at the saved position when the part gives none', () => {
    pinned();
    history.replaceState({ [SCROLL_KEY]: 640 }, '');
    give(() => undefined);
    start();
    frame();
    expect(box.scrollTop).toBe(640);
  });

  it('not for an entry with no saved position, and not for a page that the learner opened', () => {
    pinned();
    const at = vi.fn(() => 900);
    give(at);
    start();
    frame();
    expect(box.scrollTop).toBe(0);
    box.querySelector('a')!.click();
    frame();
    expect(box.scrollTop).toBe(0);
    expect(at).not.toHaveBeenCalled();
  });

  it('again when the place moves with new content, and not while the content stays the same', () => {
    const page = pinned();
    history.replaceState({ [SCROLL_KEY]: 640 }, '');
    let at = 900;
    give(() => at);
    start();
    frame();
    expect(box.scrollTop).toBe(900);
    // The row of the place is lower in the page, but no content came: rule 8.
    at = 1100;
    frame();
    expect(box.scrollTop).toBe(900);
    // Rows came above the row of the place.
    page.height = 2600;
    frame();
    expect(box.scrollTop).toBe(1100);
  });

  it('also after the entry got a new address and kept its state', () => {
    const page = pinned();
    history.replaceState({ otFromResults: true, [SCROLL_KEY]: 640 }, '');
    let at = 900;
    give(() => at);
    start();
    frame();
    expect(box.scrollTop).toBe(900);
    // A word of the Dictionary gets the address of its lexeme (DictionaryEntry.svelte). The goal is
    // the position of the place now. The entry still has its saved position, so it is the same
    // entry, and the goal stays.
    history.replaceState(history.state, '', '/dictionary/te-word');
    at = 1100;
    page.height = 2600;
    frame();
    expect(box.scrollTop).toBe(1100);
    expect(frames.size).toBe(1);
  });

  it('not after the app put another page in the entry, with a new address and no state', () => {
    const page = pinned();
    history.replaceState({ [SCROLL_KEY]: 640 }, '');
    let at = 900;
    give(() => at);
    start();
    frame();
    expect(box.scrollTop).toBe(900);
    history.replaceState(null, '', '/script');
    at = 1100;
    page.height = 2600;
    frame();
    expect(box.scrollTop).toBe(900);
    expect(frames.size).toBe(0);
  });

  it('until the goal ends, and then saves the position of the page', () => {
    pinned();
    history.replaceState({ [SCROLL_KEY]: 640 }, '');
    const at = vi.fn(() => 900);
    give(at);
    start();
    frame();
    clock = 500;
    frame();
    expect(frames.size).toBe(0);
    const asked = at.mock.calls.length;
    vi.advanceTimersByTime(150);
    expect(saved()).toBe(900);
    // A later scroll of the learner asks for no place.
    scrollTo(box, 300);
    vi.advanceTimersByTime(150);
    expect(saved()).toBe(300);
    expect(at.mock.calls.length).toBe(asked);
  });

  it('as near as the page lets it, and keeps the saved position when the place is out of reach', () => {
    // The page can scroll 1600 px.
    pinned();
    history.replaceState({ [SCROLL_KEY]: 640 }, '');
    give(() => 1900);
    start();
    frame();
    expect(box.scrollTop).toBe(1600);
    clock = 3000;
    frame();
    expect(frames.size).toBe(0);
    vi.advanceTimersByTime(150);
    expect(saved()).toBe(640);
  });
});

describe('keepScroll goes to the place of a part again after a new layout', () => {
  it('after a click, and gives the part the sign of a new layout', () => {
    pinned();
    const at = vi.fn((layout?: boolean) => (layout ? 900 : undefined));
    (box as PlaceBox).otPlace = at;
    start();
    scrollTo(box, 300);
    box.querySelector('a')!.click();
    vi.advanceTimersByTime(150);
    (box as PlaceBox).otLayout!();
    frame();
    expect(box.scrollTop).toBe(900);
    expect(at).toHaveBeenLastCalledWith(true);
  });

  it('and does not give the box the focus of a control that is out of view', () => {
    pinned();
    history.replaceState({ [SCROLL_KEY]: 300 }, '');
    (box as PlaceBox).otPlace = () => 900;
    start();
    clock = 5000;
    frame();
    const title = box.querySelector('h1')!;
    title.tabIndex = -1;
    title.focus();
    place(title, -600, -560);
    (box as PlaceBox).otLayout!();
    frame();
    clock = 10_000;
    frame();
    expect(document.activeElement).toBe(title);
  });
});

describe('keepScroll tells a part of the page each time it saved a position', () => {
  /** The saved position at each call. */
  let told: unknown[];
  const listen = () => ((box as PlaceBox).otSaved = () => told.push(saved()));

  beforeEach(() => {
    told = [];
  });

  it('in the same task: when a scroll rests, at a click and when the page goes away', () => {
    pinned();
    listen();
    start();
    scrollTo(box, 300);
    vi.advanceTimersByTime(149);
    expect(told).toEqual([]);
    vi.advanceTimersByTime(1);
    expect(told).toEqual([300]);
    // The learner leaves before the next scroll rests.
    scrollTo(box, 500);
    box.querySelector('a')!.click();
    expect(told).toEqual([300, 500]);
    scrollTo(box, 700);
    window.dispatchEvent(new Event('pagehide'));
    expect(told).toEqual([300, 500, 700]);
  });

  it('when a new history entry gets its first position', () => {
    pinned();
    listen();
    start();
    scrollTo(box, 300);
    vi.advanceTimersByTime(150);
    // The click opens another page in this box, and the page does not move.
    box.querySelector('a')!.click();
    history.pushState(null, '', '/dictionary/te-word');
    expect(told).toEqual([300]);
    vi.advanceTimersByTime(150);
    expect(saved()).toBe(300);
    expect(told).toEqual([300, 300]);
  });

  it('not when it wrote nothing, because the entry has the position of the page', () => {
    pinned();
    listen();
    start();
    scrollTo(box, 300);
    vi.advanceTimersByTime(150);
    box.querySelector('a')!.click();
    window.dispatchEvent(new Event('pagehide'));
    vi.advanceTimersByTime(150);
    expect(told).toEqual([300]);
  });

  it('not while it goes to a goal, and then when the goal ends at another position', () => {
    pinned();
    history.replaceState({ [SCROLL_KEY]: 640 }, '');
    (box as PlaceBox).otPlace = () => 900;
    listen();
    start();
    frame();
    expect(box.scrollTop).toBe(900);
    // The scroll event of the move is not a scroll of the learner.
    box.dispatchEvent(new Event('scroll'));
    vi.advanceTimersByTime(400);
    expect(told).toEqual([]);
    clock = 500;
    frame();
    expect(frames.size).toBe(0);
    vi.advanceTimersByTime(150);
    expect(told).toEqual([900]);
  });

  it('not when the browser refuses the write', () => {
    pinned();
    listen();
    start();
    vi.spyOn(history, 'replaceState').mockImplementation(() => {
      throw new DOMException('test', 'SecurityError');
    });
    scrollTo(box, 300);
    vi.advanceTimersByTime(150);
    expect(told).toEqual([]);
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

  it('gives the box the name of the page while the box has the focus', () => {
    const named: (string | null)[] = [];
    box.addEventListener('focus', () => named.push(box.getAttribute('aria-labelledby')));
    arriveWithTitleAt(-540, -500);
    // The name is there before the focus: a screen reader says it with the focus.
    expect(title.id).not.toBe('');
    expect(named).toEqual([title.id]);
    expect(document.getElementById(title.id)).toBe(title);
    // Another page in this box can have another title.
    title.focus();
    expect(box.hasAttribute('aria-labelledby')).toBe(false);
  });

  it('keeps the name of the box while the window does not have the focus', () => {
    arriveWithTitleAt(-540, -500);
    // The learner goes to another window. The box gets the event and stays the active element.
    box.dispatchEvent(new FocusEvent('blur'));
    expect(document.activeElement).toBe(box);
    expect(box.getAttribute('aria-labelledby')).toBe(title.id);
    // The listener is there for each later time. The name goes when another control has the focus.
    box.dispatchEvent(new FocusEvent('blur'));
    expect(box.getAttribute('aria-labelledby')).toBe(title.id);
    title.focus();
    expect(box.hasAttribute('aria-labelledby')).toBe(false);
  });

  it('keeps the id of a title that has one', () => {
    box.querySelector('h1')!.id = 'dictionary-title';
    arriveWithTitleAt(-540, -500);
    expect(box.getAttribute('aria-labelledby')).toBe('dictionary-title');
    expect(title.id).toBe('dictionary-title');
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

  it('counts a title below the window as out of view while nothing is pinned', () => {
    notPinned();
    place(box, -640, 1360);
    history.replaceState({ [SCROLL_KEY]: 640 }, '');
    title = box.querySelector('h1')!;
    start();
    title.focus();
    place(title, 700, 740);
    frame();
    expect(document.activeElement).toBe(box);
  });

  /** The page comes back at 640 px with the focus on the row of a word, which opened a page. */
  function arriveWithRowAt(top: number, bottom: number) {
    pinned();
    history.replaceState({ [SCROLL_KEY]: 640 }, '');
    const row = box.querySelector('a')!;
    row.scrollIntoView = vi.fn();
    start();
    row.focus();
    place(row, top, bottom);
    frame();
    return row;
  }

  it('keeps the focus on a row that shows partly, and brings it fully into view', () => {
    const focus = vi.spyOn(box, 'focus');
    // The last 20 px of the row are below the box, which ends at 500 px.
    const row = arriveWithRowAt(480, 520);
    expect(document.activeElement).toBe(row);
    expect(row.scrollIntoView).toHaveBeenCalledWith({ block: 'nearest' });
    expect(focus).not.toHaveBeenCalled();
    expect(box.hasAttribute('aria-labelledby')).toBe(false);
  });

  it.each([
    ['below', 900, 940],
    ['above', -300, -260],
  ])('gives the focus to the box, with no scroll, when the row is %s the part in view', (...at) => {
    // The learner scrolled away from the row before they left the page.
    const row = arriveWithRowAt(at[1], at[2]);
    expect(document.activeElement).toBe(box);
    expect(row.scrollIntoView).not.toHaveBeenCalled();
    expect(box.scrollTop).toBe(640);
    // The box has the name of the page.
    const title = box.querySelector('h1')!;
    expect(title.id).not.toBe('');
    expect(box.getAttribute('aria-labelledby')).toBe(title.id);
    // The position stays the saved one.
    clock = 500;
    frame();
    vi.advanceTimersByTime(150);
    expect(saved()).toBe(640);
    expect(box.scrollTop).toBe(640);
  });

  it('keeps the focus on a row that gets it when the content comes, before the goal', () => {
    const page = pinned(500);
    history.replaceState({ [SCROLL_KEY]: 640 }, '');
    start();
    frame();
    expect(box.scrollTop).toBe(100);
    // The page gives the focus to the row when its content comes.
    const row = box.querySelector('a')!;
    row.scrollIntoView = vi.fn();
    row.focus();
    place(row, 300, 340);
    page.height = 2000;
    frame();
    expect(box.scrollTop).toBe(640);
    expect(document.activeElement).toBe(row);
    expect(row.scrollIntoView).toHaveBeenCalledWith({ block: 'nearest' });
    expect(frames.size).toBe(1);
  });

  it('gives the focus to a box with no name on a page with no title', () => {
    pinned();
    history.replaceState({ [SCROLL_KEY]: 640 }, '');
    box.querySelector('h1')!.remove();
    const row = box.querySelector('a')!;
    start();
    row.focus();
    place(row, 900, 940);
    frame();
    expect(document.activeElement).toBe(box);
    expect(box.hasAttribute('aria-labelledby')).toBe(false);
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

  it('and keeps the saved position when the content did not come in time and the title moves the page', () => {
    pinned(500);
    history.replaceState({ [SCROLL_KEY]: 640 }, '');
    title = box.querySelector('h1')!;
    start();
    title.focus();
    // The page is too short for the position: it stops at 100 px. A part of the title shows.
    place(title, 80, 120);
    // The browser sends the scroll event of the move after the call.
    let sent = false;
    title.scrollIntoView = () => {
      box.scrollTop = 80;
      sent = true;
    };
    frame();
    expect(box.scrollTop).toBe(100);
    expect(sent).toBe(false);
    clock = 3000;
    frame();
    expect(sent).toBe(true);
    expect(frames.size).toBe(0);
    box.dispatchEvent(new Event('scroll'));
    vi.advanceTimersByTime(150);
    // The position of the short page does not replace the saved one.
    expect(saved()).toBe(640);
    window.dispatchEvent(new Event('pagehide'));
    expect(saved()).toBe(640);
    // The learner scrolls: that position is saved.
    scrollTo(box, 40);
    vi.advanceTimersByTime(150);
    expect(saved()).toBe(40);
  });
});

describe('keepScroll takes the scroll position from the browser', () => {
  it('while a box is in the page, and gives it back after the last one', () => {
    pinned();
    start();
    expect(history.scrollRestoration).toBe('manual');
    // The page shell of the next page comes before the one of this page goes away.
    const next = document.body.appendChild(document.createElement('main'));
    const stopNext = keepScroll(next, () => true);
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
