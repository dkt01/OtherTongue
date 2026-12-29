/**
 * Scrolls a box into the part of the window that nothing covers: not the keyboard panel of the app,
 * which gives the page a `scroll-padding-bottom` (keyboard/placement.ts), and not the keyboard of
 * the device, which makes only the visual viewport smaller.
 */
import { tick } from 'svelte';
import { PINNED_ATTRIBUTE } from '../layout/pinned';
import { keyboardInset } from '../report/report';
import { show } from './focus-in-view';
import { revealScroll, scrollKeyDelta, showsIn, type Span } from './task';

/** The focus ring of a field is outside its box. */
export const RING_PX = 8;

const px = (length: string) => parseFloat(length) || 0;

/** The part of the window that nothing covers. */
export function freeSpan(): Span {
  const page = document.documentElement;
  const style = getComputedStyle(page);
  const free = {
    top: px(style.scrollPaddingTop),
    bottom: page.clientHeight - px(style.scrollPaddingBottom),
  };
  const view = window.visualViewport;
  // A pinch zoom also makes the visual viewport small. It is not a keyboard.
  const inset = view ? keyboardInset(window.innerHeight, view) : 0;
  if (view && inset > 0) {
    free.top = Math.max(free.top, view.offsetTop);
    free.bottom = Math.min(free.bottom, window.innerHeight - inset);
  }
  return free;
}

export function showInFree(box: Span) {
  const down = revealScroll(box, freeSpan());
  if (down !== 0) window.scrollBy({ top: down });
}

/**
 * Scrolls a box of the task into view. `panes` is the part of a step that scrolls while the bars
 * are pinned (`pinned`). The box then shows in the part of `panes` that nothing covers. While the
 * bars are not pinned, the document scrolls, as in `showInFree`.
 */
export function showInTask(box: Span, panes: Element, pinned: boolean) {
  if (!pinned) return showInFree(box);
  const free = freeSpan();
  const { top, bottom } = panes.getBoundingClientRect();
  const down = revealScroll(box, {
    top: Math.max(top, free.top),
    bottom: Math.min(bottom, free.bottom),
  });
  if (down !== 0) panes.scrollBy({ top: down });
}

/** True if all of the element shows in the part of the window that nothing covers. */
export function inFree(element: Element): boolean {
  const { top, bottom } = element.getBoundingClientRect();
  return showsIn({ top, bottom }, freeSpan());
}

/**
 * One look at the page after Enter on a choice gave the text that asks again, and no result
 * (docs/design-standard, chapter 7, "Quiz choice", rule 8). `text` is that text, in the action
 * bar. `panes` is the part of the step that scrolls while the bars are pinned. `main` is the main
 * button, directly after the text.
 *
 * - The focus is on `main`: the step screen moved it there, before the text came. The text can
 *   have more than one line, and the button is then lower than before. The button comes fully
 *   into view again, and the text is directly above it.
 * - The focus is on the choice, and the bars are pinned: the text is in view. It can make the
 *   action bar higher, and the bar takes that height from `panes`. The choice comes fully into
 *   view again.
 * - The focus is on the choice, and the bars are not pinned: the action bar is after the content.
 *   If a part of the text is out of view, the focus moves to `main`. The browser and the lesson
 *   page (focus-in-view.ts) bring the button into view, with the text above it.
 *
 * Gives true while a later look can have more to do: the focus is still on the choice.
 */
export function keepChoiceAsk(text: Element, panes: Element, main: HTMLElement): boolean {
  const control = document.activeElement;
  if (!text.isConnected || !control) return false;
  if (control === main) {
    show(main);
    return false;
  }
  if (!panes.contains(control)) return false;
  if (panes.closest(`[${PINNED_ATTRIBUTE}="true"]`)) show(control);
  else if (!inFree(text)) {
    main.focus();
    return false;
  }
  return true;
}

/**
 * Calls `look` now, and then in each of the next `frames` animation frames. It stops when `look`
 * gives false.
 */
export function eachFrame(look: () => boolean, frames: number): void {
  if (!look() || frames <= 0) return;
  requestAnimationFrame(() => eachFrame(look, frames - 1));
}

/**
 * The key handler of an action bar. While the bars are pinned, the document does not scroll. So a
 * scroll key that is pressed in the action bar scrolls `panes`, the part of the page that scrolls.
 * While they are not pinned, the browser scrolls the page.
 */
export function scrollFromBar(event: KeyboardEvent, panes: Element | undefined) {
  if (!panes?.closest(`[${PINNED_ATTRIBUTE}="true"]`)) return;
  // The field of the retype is in the bar. Its keys type a space and move its cursor.
  if (event.target instanceof HTMLInputElement) return;
  const delta = scrollKeyDelta(event, {
    page: panes.clientHeight,
    all: panes.scrollHeight,
    onButton: event.target instanceof HTMLButtonElement,
  });
  if (delta === null) return;
  event.preventDefault();
  panes.scrollBy({ top: delta });
}

/**
 * Calls `grew` each time that a keyboard covers more of the window: a keyboard opens, or it becomes
 * higher. Returns the function that ends the watch.
 */
export function watchCovered(grew: () => void): () => void {
  const covered = () => document.documentElement.clientHeight - freeSpan().bottom;
  let last = covered();
  let ended = false;
  const measure = () => {
    if (ended) return;
    const now = covered();
    if (now > last) grew();
    last = now;
  };
  // The lesson page takes the height of the keyboard panel in the same round of observers, and its
  // bars are measured again before the browser paints (keys-room.ts). `tick` waits for the 2
  // changes, so `grew` reads the new layout, also when this observer is called first.
  const observer = new MutationObserver(() => void tick().then(measure));
  observer.observe(document.documentElement, { attributes: true, attributeFilter: ['style'] });
  // The keyboard of the device can also end the pinned layout (layout/pinned.ts), one frame after
  // this event. So the measurement is in the frame after that one.
  let frame = 0;
  const resized = () => {
    cancelAnimationFrame(frame);
    frame = requestAnimationFrame(() => (frame = requestAnimationFrame(measure)));
  };
  const view = window.visualViewport;
  view?.addEventListener('resize', resized);
  return () => {
    ended = true;
    observer.disconnect();
    view?.removeEventListener('resize', resized);
    cancelAnimationFrame(frame);
  };
}
