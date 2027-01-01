/**
 * The scroll position of a main page, for each history entry (bead OtherTongue-cdta.64).
 *
 * While the bars are pinned (pinned.ts), a page scrolls in a box, and the document does not
 * scroll. A browser restores only the scroll position of the document. So after "Back", "Forward"
 * or a reload, a long page started at its top. This module saves the position of the page in
 * `history.state`, and it puts the page at that position again when the entry shows again. It is
 * the only code that restores a scroll position of a main page: while a page shell is in the page,
 * the browser restores none (`history.scrollRestoration`). So the 2 layouts and the 3 browser
 * engines do the same.
 *
 * Words in this file:
 * - The box is the element that scrolls while the bars are pinned: `main` of the page shell.
 * - The position is the sum of the scroll positions of the box and of the document, in px. Only
 *   one of the 2 scrolls at a time, so the sum is the same number in the 2 layouts.
 * - The goal is the saved position of the history entry that shows, until the page is there and
 *   its content is complete.
 *
 * Rules:
 * 1. The position is saved when a scroll rests, and before a click does its work. A click can
 *    add a history entry, and the position belongs to the entry before.
 * 2. A history entry with no saved position gets no scroll from this module.
 * 3. The content of a page can come after the page: a lazy file, or data of the device. The page
 *    does not move while it shows only its loading blocks (`ready`). Then it moves each time its
 *    scroll range changes, as near to the goal as the range lets it. A part that comes above the
 *    part in view moves the page in some browsers (their scroll anchor), and each browser stops a
 *    page at the end of a range that is too short. The move after the change corrects both.
 * 4. The goal ends when the range has the goal and did not change for `SETTLE_MS`. It ends
 *    `WAIT_MS` after its start at the latest.
 * 5. The learner wins. A key, a wheel, a touch that moves or a press of a pointer ends the goal.
 * 6. While a goal is there, no position is saved: the scroll events are from this module, or from
 *    content that arrives. When the goal ends, the position of the page is saved.
 * 7. The control that has the focus is in view when the page is at the goal (`showFocused`;
 *    docs/design-standard/accessibility.md, "Focus", rule 12).
 * 8. A scroll that the page makes itself is not undone while the range stays the same. So a title
 *    that gets the focus comes into view (docs/design-standard/accessibility.md, "Focus", rule 4).
 */

/** The field of `history.state` that holds the position, in px. Other fields stay. */
export const SCROLL_KEY = 'otScroll';

/** How long a scroll must rest before its position is saved. */
const REST_MS = 150;

/** How long the scroll range must stay the same before the content counts as complete. */
const SETTLE_MS = 500;

/** How long a page can take to get the content that the goal needs. */
const WAIT_MS = 3000;

/** The events of the learner that end a goal (rule 5). */
const INPUTS = ['wheel', 'touchmove', 'keydown', 'pointerdown'] as const;

/** The boxes in the page. While there is one, the browser restores no scroll position. */
let boxes = 0;

/**
 * Svelte attachment for the box: `<main {@attach keepScroll(() => content)}>`. It saves the
 * position of the page in the history entry, and it restores the position when the box comes into
 * the page and after each `popstate`. It stops when the box goes away.
 *
 * `ready` gives false while the page shows only its loading blocks. A page gives the focus to its
 * title when its content comes, at the latest. The first move is in a frame after that, so the
 * scroll of the browser for that focus does not undo the move.
 */
export function keepScroll(ready: () => boolean = () => true) {
  return (box: HTMLElement): (() => void) => attach(box, ready);
}

function attach(box: HTMLElement, ready: () => boolean): () => void {
  const page = document.documentElement;
  const position = (): number => box.scrollTop + page.scrollTop;
  /** How far the page can scroll now, in px. */
  const range = (): number =>
    box.scrollHeight - box.clientHeight + page.scrollHeight - page.clientHeight;

  let goal: number | null = null;
  /** The range at the last move to the goal, and the time of that move. */
  let moved = -1;
  let movedAt = 0;
  let deadline = 0;
  let frame = 0;
  let timer: ReturnType<typeof setTimeout> | undefined;
  /** The address at the last scroll. A position is not saved to another page. */
  let address = '';

  function save(): void {
    clearTimeout(timer);
    timer = undefined;
    if (location.href !== address) return;
    try {
      history.replaceState({ ...history.state, [SCROLL_KEY]: Math.round(position()) }, '');
    } catch {
      // WebKit limits the number of calls in a period. The next rest saves the position.
    }
  }

  /** Saves a position that waits for its rest, while the history entry is still its own. */
  function saveNow(): void {
    if (timer !== undefined) save();
  }

  function scrolled(): void {
    if (goal !== null) return;
    address = location.href;
    clearTimeout(timer);
    timer = setTimeout(save, REST_MS);
  }

  /**
   * Rule 7. After "Back", a page gives the focus to its title, or to the control that opened the
   * page before. At the goal, that control can be out of view.
   * - A part of it shows: it comes fully into view, with the smallest scroll.
   * - No part of it shows: the box takes the focus. The box is in view at each position, and it is
   *   the target of "Skip to content". The page does not go back to its top for a title.
   */
  function showFocused(): void {
    const control = document.activeElement;
    if (!control || control === box || !box.contains(control)) return;
    const view = box.getBoundingClientRect();
    const { top, bottom } = control.getBoundingClientRect();
    if (bottom > Math.max(view.top, 0) && top < Math.min(view.bottom, window.innerHeight))
      control.scrollIntoView({ block: 'nearest' });
    else box.focus({ preventScroll: true });
  }

  /** One frame of rules 3 and 4. */
  function step(): void {
    if (goal === null) return;
    const time = performance.now();
    let complete = false;
    if (ready()) {
      const now = range();
      if (now !== moved) {
        moved = now;
        movedAt = time;
        // A box that cannot scroll keeps 0, and the document gets the position.
        box.scrollTop = goal;
        page.scrollTop = goal - box.scrollTop;
        if (now >= goal) showFocused();
      }
      complete = now >= goal && time - movedAt >= SETTLE_MS;
    }
    if (!complete && time < deadline) {
      frame = requestAnimationFrame(step);
      return;
    }
    showFocused();
    finish();
  }

  /** The goal ends. The page can be at another position than the saved one: rule 6. */
  function finish(): void {
    if (goal === null) return;
    goal = null;
    scrolled();
  }

  /** A history entry shows. The first move is in the next frame, after the focus of the page. */
  function arrive(): void {
    // A position that waits for its rest is of the entry before.
    clearTimeout(timer);
    timer = undefined;
    cancelAnimationFrame(frame);
    const saved: unknown = history.state?.[SCROLL_KEY];
    goal = typeof saved === 'number' ? saved : null;
    if (goal === null) return;
    moved = -1;
    deadline = performance.now() + WAIT_MS;
    frame = requestAnimationFrame(step);
  }

  const end = new AbortController();
  const on = { signal: end.signal, passive: true };
  box.addEventListener('scroll', scrolled, on);
  window.addEventListener('scroll', scrolled, on);
  window.addEventListener('popstate', arrive, on);
  // In the capture phase: before the handler that adds a history entry.
  window.addEventListener('click', saveNow, { ...on, capture: true });
  window.addEventListener('pagehide', saveNow, on);
  for (const input of INPUTS) window.addEventListener(input, finish, { ...on, capture: true });
  boxes += 1;
  // The mode belongs to the history entry. A new entry gets the mode of the entry before it.
  history.scrollRestoration = 'manual';
  arrive();

  return () => {
    boxes -= 1;
    // The entry that shows now has a page with no page shell, or the next box sets the mode again.
    if (boxes === 0) history.scrollRestoration = 'auto';
    end.abort();
    clearTimeout(timer);
    cancelAnimationFrame(frame);
  };
}
