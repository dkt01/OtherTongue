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
 *    add a history entry, and the position belongs to the entry before. A click saves the
 *    position also when no scroll came before it.
 * 2. A history entry with no saved position gets no scroll from this module. One box can show 2
 *    entries, and the new entry then starts where the page is: the Dictionary shows a word beside
 *    its list. The entry gets the position of the page as its saved position, `REST_MS` after it
 *    shows (`keep`). An entry shows when the box comes, at `popstate`, and after a click. So each
 *    entry has a position, also when a button of the browser takes the learner away from it.
 * 3. The content of a page can come after the page: a lazy file, or data of the device. The page
 *    does not move while it shows only its loading blocks (`ready`). Then it moves each time its
 *    scroll range changes, as near to the goal as the range lets it. A part that comes above the
 *    part in view moves the page in some browsers (their scroll anchor), and each browser stops a
 *    page at the end of a range that is too short. The move after the change corrects both.
 * 4. The goal ends when the range has the goal and did not change for `SETTLE_MS`. It ends
 *    `WAIT_MS` after its start at the latest.
 * 5. The learner wins. A key, a wheel, a touch that moves, a press of a pointer or a click ends
 *    the goal. Assistive technology can send a click with no key and no press of a pointer. The
 *    goal also ends when the address changes: it is the goal of another entry.
 * 6. While a goal is there, no position is saved: the scroll events are from this module, or from
 *    content that arrives. When the goal ends, the position of the page is saved. If the goal
 *    ends before its content is there, the saved position stays until the next scroll (`held`).
 * 7. The control that has the focus is in view when the page is at the goal (`showFocused`;
 *    docs/design-standard/accessibility.md, "Focus", rule 12).
 * 8. A scroll that the page makes itself is not undone while the range stays the same. So a title
 *    that gets the focus comes into view (docs/design-standard/accessibility.md, "Focus", rule 4).
 */

/** The field of `history.state` that holds the position, in px. Other fields stay. */
export const SCROLL_KEY = 'otScroll';

/** The `id` that this module gives to a title with no `id`, for the name of the box. */
const TITLE_ID = 'page-title';

/** How long a scroll must rest before its position is saved. */
const REST_MS = 150;

/** How long the scroll range must stay the same before the content counts as complete. */
const SETTLE_MS = 500;

/** How long a page can take to get the content that the goal needs. */
const WAIT_MS = 3000;

/** The events of the learner that end a goal (rule 5). A click has its own handler. */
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
  let lastRange = -1;
  let movedAt = 0;
  let deadline = 0;
  let frame = 0;
  let timer: ReturnType<typeof setTimeout> | undefined;
  /** The address of the entry that the position is for. It is not saved to another entry. */
  let address = '';
  /** The goal ended before its content was there (rule 6). */
  let held = false;

  function save(): void {
    clearTimeout(timer);
    timer = undefined;
    const now = Math.round(position());
    // A click that does not move the page writes nothing.
    if (location.href !== address || history.state?.[SCROLL_KEY] === now) return;
    try {
      history.replaceState({ ...history.state, [SCROLL_KEY]: now }, '');
    } catch {
      // WebKit limits the number of calls in a period. The next rest saves the position.
    }
  }

  /** Runs `then` after a rest. A new rest takes the place of one that waits. */
  function rest(then: () => void): void {
    clearTimeout(timer);
    timer = setTimeout(then, REST_MS);
  }

  function scrolled(): void {
    if (goal !== null) return;
    held = false;
    address = location.href;
    rest(save);
  }

  /** Saves the position for the entry that shows, with no rest: the learner can leave it now. */
  function saveNow(): void {
    if (goal !== null || held) return;
    address = location.href;
    save();
  }

  /** Rule 2. The entry that shows now gets the position of the page, if it has none. */
  function keep(): void {
    timer = undefined;
    if (typeof history.state?.[SCROLL_KEY] === 'number') return;
    held = false;
    saveNow();
  }

  /**
   * Rules 1 and 5. The goal ends first, so the position is saved for the entry that the click
   * leaves. The click can show another entry in this box: that entry gets its position (rule 2).
   */
  function clicked(): void {
    finish();
    saveNow();
    rest(keep);
  }

  /**
   * Rule 7. After "Back", a page gives the focus to its title, or to the control that opened the
   * page before. At the goal, that control can be out of view.
   * - No part of the title shows: the box takes the focus, and the title gives the box its name
   *   for that time. The box is in view at each position, and it is the target of "Skip to
   *   content". The page does not go back to its top for a title.
   * - Each other case: the control keeps the focus. It comes fully into view, with the smallest
   *   scroll.
   */
  function showFocused(): void {
    const control = document.activeElement;
    if (!control || control === box || !box.contains(control)) return;
    const title = box.querySelector('h1');
    if (control === title) {
      const view = box.getBoundingClientRect();
      const { top, bottom } = title.getBoundingClientRect();
      if (bottom <= Math.max(view.top, 0) || top >= Math.min(view.bottom, window.innerHeight)) {
        title.id ||= TITLE_ID;
        box.setAttribute('aria-labelledby', title.id);
        // A later page in this box can have another title.
        box.addEventListener('blur', () => box.removeAttribute('aria-labelledby'), { once: true });
        box.focus({ preventScroll: true });
        return;
      }
    }
    control.scrollIntoView({ block: 'nearest' });
  }

  /** One frame of rules 3 and 4. */
  function step(): void {
    if (goal === null) return;
    if (location.href !== address) {
      // Rule 5. Another entry shows, with no `popstate` and no click.
      goal = null;
      rest(keep);
      return;
    }
    const time = performance.now();
    let complete = false;
    if (ready()) {
      const now = range();
      if (now !== lastRange) {
        lastRange = now;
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

  /** The goal ends: rule 6. The page can be at another position than the saved one. */
  function finish(): void {
    if (goal === null) return;
    held = !ready() || range() < goal;
    goal = null;
    if (!held) scrolled();
  }

  /** A history entry shows. The first move is in the next frame, after the focus of the page. */
  function arrive(): void {
    // A position that waits for its rest is of the entry before. This entry gets one: rule 2.
    rest(keep);
    cancelAnimationFrame(frame);
    held = false;
    address = location.href;
    const saved: unknown = history.state?.[SCROLL_KEY];
    goal = typeof saved === 'number' ? saved : null;
    if (goal === null) return;
    lastRange = -1;
    deadline = performance.now() + WAIT_MS;
    frame = requestAnimationFrame(step);
  }

  const end = new AbortController();
  const on = { signal: end.signal, passive: true };
  box.addEventListener('scroll', scrolled, on);
  window.addEventListener('scroll', scrolled, on);
  window.addEventListener('popstate', arrive, on);
  // In the capture phase: before the handler that adds a history entry.
  window.addEventListener('click', clicked, { ...on, capture: true });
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
