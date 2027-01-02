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
 *    That first position is not a goal for a box that comes later in the same visit: a page can
 *    show its loading blocks in one box and its content in the next one (`returned`).
 * 3. The content of a page can come after the page: a lazy file, or data of the device. The page
 *    does not move while it shows only its loading blocks (`ready`). Then it moves each time its
 *    scroll range changes, as near to the goal as the range lets it. A part that comes above the
 *    part in view moves the page in some browsers (their scroll anchor), and each browser stops a
 *    page at the end of a range that is too short. The move after the change corrects both.
 * 4. The goal ends when the range has the goal and did not change for `SETTLE_MS`. It ends
 *    `WAIT_MS` after its start at the latest.
 * 5. The learner wins. A key, a wheel, a touch that moves, a press of a pointer or a click ends
 *    the goal. Assistive technology can send a click with no key and no press of a pointer. The
 *    goal also ends when another page shows with no click and no `popstate`: the address is new,
 *    and the entry does not have the saved position that the goal started with. An entry that
 *    gets a new address and keeps its state is the same entry, and its goal stays.
 * 6. While a goal is there, no position is saved: the scroll events are from this module, or from
 *    content that arrives. When the goal ends, the position of the page is saved. If the goal
 *    ends before its content is there, the saved position stays until the learner scrolls the
 *    page away from the position where the goal ended (`held`).
 * 7. The focus is in view when the page is at the goal, and the page stays at the goal
 *    (`showFocused`; docs/design-standard/accessibility.md, "Focus", rule 12).
 * 8. A scroll that the page makes itself is not undone while the range stays the same. So a title
 *    that gets the focus comes into view (docs/design-standard/accessibility.md, "Focus", rule 4).
 * 9. A part of a page can give the goal (`PlaceBox`). A number of px is not sufficient for a list
 *    whose parts out of view have an estimated height: the word list of the Dictionary gives the
 *    position that puts a row at its saved distance (docs/specs/dictionary.md, section 16.5). This
 *    module stays the only code that moves the page to a goal. It tells that part each time it
 *    saved a position, and the part then writes its place in the same task. So the place and the
 *    position in a history entry are of the same moment, also when the learner leaves before a
 *    scroll rests.
 * 10. A new layout gives the rows of such a part other heights (`otLayout`). The page then goes
 *    to the place of the part again. This goal moves no focus (dictionary.md, section 16.5, rule
 *    7.11).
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

/**
 * Rule 9. The box of the page, with the 2 functions that a part of the page can put on it.
 * - `otPlace` gives the position of the place that the page must show, in px, or nothing when the
 *   saved position is the goal. It runs in each frame of a goal, so it must be fast.
 * - `otSaved` runs each time this module saved a position in the history entry, in the same task.
 *   The part writes its place to that entry then. It does not run while a goal is there (rule 6).
 */
export type PlaceBox = HTMLElement & {
  /** `layout` is true for the goal of a new layout (rule 10). */
  otPlace?: (layout?: boolean) => number | undefined;
  otSaved?: () => void;
  /** A part of the page calls it when the layout changed (rule 10). This module puts it here. */
  otLayout?: () => void;
};

/** The boxes in the page. While there is one, the browser restores no scroll position. */
let boxes = 0;

/**
 * True while the entry that shows came from the history: the document loaded, or a `popstate`
 * came. False after a click, and after an entry got its first position: the learner opened the
 * page, and a box that comes then keeps no goal (rule 2).
 */
let returned = true;

/** A `popstate` can come while no box is in the page, so the first box adds this for all time. */
function cameBack(): void {
  returned = true;
}

/**
 * For a Svelte attachment of the box: `<main {@attach (box) => keepScroll(box, () => content)}>`.
 * It saves the position of the page in the history entry, and it restores the position when the
 * box comes into the page and after each `popstate`. It stops when the box goes away.
 *
 * `ready` gives false while the page shows only its loading blocks. A page gives the focus to its
 * title when its content comes, at the latest. The first move is in a frame after that, so the
 * scroll of the browser for that focus does not undo the move.
 */
export function keepScroll(box: PlaceBox, ready: () => boolean): () => void {
  const page = document.documentElement;
  const position = (): number => box.scrollTop + page.scrollTop;
  /** How far the page can scroll now, in px. */
  const range = (): number =>
    box.scrollHeight - box.clientHeight + page.scrollHeight - page.clientHeight;

  let goal: number | null = null;
  /**
   * The saved position of the entry that the goal is for. The goal starts as this position. A part
   * of the page can then give the goal another position (rule 9), and the entry keeps this one.
   */
  let entry: unknown;
  /** The range at the last move to the goal, and the time of that move. */
  let lastRange = -1;
  let movedAt = 0;
  let deadline = 0;
  let frame = 0;
  let timer: ReturnType<typeof setTimeout> | undefined;
  /** The address of the entry that the position is for. It is not saved to another entry. */
  let address = '';
  /** Where the page was when a goal ended before its content was there (rule 6). Else -1. */
  let held = -1;
  /** True while the goal is for a new layout (rule 10). */
  let layout = false;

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
      return;
    }
    // Rule 9.
    box.otSaved?.();
  }

  /** Runs `then` after a rest. A new rest takes the place of one that waits. */
  function rest(then: () => void): void {
    clearTimeout(timer);
    timer = setTimeout(then, REST_MS);
  }

  function scrolled(): void {
    // Rule 6. The scroll event of `showFocused` comes after the goal ended. It is not a scroll
    // of the learner: the page is where the goal ended.
    if (goal !== null || position() === held) return;
    held = -1;
    address = location.href;
    rest(save);
  }

  /** Saves the position for the entry that shows, with no rest: the learner can leave it now. */
  function saveNow(): void {
    if (goal !== null || held >= 0) return;
    address = location.href;
    save();
  }

  /** Rule 2. The entry that shows now gets the position of the page, if it has none. */
  function keep(): void {
    timer = undefined;
    if (typeof history.state?.[SCROLL_KEY] === 'number') return;
    held = -1;
    returned = false;
    saveNow();
  }

  /**
   * Rules 1 and 5. The goal ends first, so the position is saved for the entry that the click
   * leaves. The click can show another entry in this box: that entry gets its position (rule 2).
   */
  function clicked(): void {
    finish();
    saveNow();
    returned = false;
    rest(keep);
  }

  /**
   * Rule 7. After "Back", a page gives the focus to its title, or to the control that opened the
   * page before: the row of a word. At the goal, that control can be out of view.
   * - A part of the control shows: it keeps the focus. It comes fully into view, with the
   *   smallest scroll.
   * - No part of it shows: the box takes the focus, and the title gives the box its name for that
   *   time. The box is in view at each position, and it is the target of "Skip to content". The
   *   page does not leave the goal for a title, or for a row that the learner scrolled away from.
   */
  function showFocused(): void {
    const control = document.activeElement;
    if (layout || !control || control === box || !box.contains(control)) return;
    const view = box.getBoundingClientRect();
    const { top, bottom } = control.getBoundingClientRect();
    if (bottom > Math.max(view.top, 0) && top < Math.min(view.bottom, window.innerHeight)) {
      control.scrollIntoView({ block: 'nearest' });
      return;
    }
    const title = box.querySelector('h1');
    if (title) {
      title.id ||= TITLE_ID;
      box.setAttribute('aria-labelledby', title.id);
    }
    box.focus({ preventScroll: true });
  }

  /**
   * The box loses the focus: a later page in this box can have another title. The event also
   * comes when the window loses the focus. The box is the active element then, and keeps its name.
   */
  function unnamed(): void {
    if (document.activeElement !== box) box.removeAttribute('aria-labelledby');
  }

  /** One frame of rules 3 and 4. */
  function step(): void {
    if (goal === null) return;
    if (!returned && !layout) {
      // Rule 2. The learner opened this page, and the box came later. This check is in a frame:
      // the page of a "Back" can bring its box before the `popstate` gets to `cameBack`.
      goal = null;
      return;
    }
    if (location.href !== address) {
      if (history.state?.[SCROLL_KEY] !== entry) {
        // Rule 5. Another page shows, with no `popstate` and no click.
        goal = null;
        rest(keep);
        return;
      }
      // The same entry has a new address: a word of the Dictionary got the address of its lexeme.
      address = location.href;
    }
    const time = performance.now();
    let complete = false;
    if (ready()) {
      // Rule 9.
      goal = box.otPlace?.(layout) ?? goal;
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
    held = !ready() || range() < goal ? position() : -1;
    goal = null;
    if (held < 0) scrolled();
  }

  /** A history entry shows. The first move is in the next frame, after the focus of the page. */
  function arrive(): void {
    layout = false;
    // A position that waits for its rest is of the entry before. This entry gets one: rule 2.
    rest(keep);
    cancelAnimationFrame(frame);
    held = -1;
    address = location.href;
    entry = history.state?.[SCROLL_KEY];
    goal = typeof entry === 'number' ? entry : null;
    if (goal === null) return;
    lastRange = -1;
    deadline = performance.now() + WAIT_MS;
    frame = requestAnimationFrame(step);
  }

  const end = new AbortController();
  const on = { signal: end.signal, passive: true };
  box.addEventListener('scroll', scrolled, on);
  window.addEventListener('scroll', scrolled, on);
  box.addEventListener('blur', unnamed, on);
  // A second call adds nothing.
  window.addEventListener('popstate', cameBack, true);
  window.addEventListener('popstate', arrive, on);
  // In the capture phase: before the handler that adds a history entry.
  window.addEventListener('click', clicked, { ...on, capture: true });
  window.addEventListener('pagehide', saveNow, on);
  // The events of the learner that end a goal (rule 5). A click has its own handler.
  for (const input of ['wheel', 'touchmove', 'keydown', 'pointerdown']) {
    window.addEventListener(input, finish, { ...on, capture: true });
  }
  boxes += 1;
  // The mode belongs to the history entry. A new entry gets the mode of the entry before it.
  history.scrollRestoration = 'manual';
  arrive();
  // Rule 10. The first move of the goal is in a frame, so the flag is set in time.
  box.otLayout = () => {
    arrive();
    layout = true;
  };

  return () => {
    boxes -= 1;
    // The entry that shows now has a page with no page shell, or the next box sets the mode again.
    if (boxes === 0) history.scrollRestoration = 'auto';
    end.abort();
    clearTimeout(timer);
    cancelAnimationFrame(frame);
  };
}
