/**
 * Scrolls a box into the part of the window that nothing covers: not the keyboard panel of the app,
 * which gives the page a `scroll-padding-bottom` (keyboard/placement.ts), and not the keyboard of
 * the device, which makes only the visual viewport smaller.
 */
import { keyboardInset } from '../report/report';
import { revealScroll, type Span } from './task';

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
 * Calls `grew` each time that a keyboard covers more of the window: a keyboard opens, or it becomes
 * higher. Returns the function that ends the watch.
 */
export function watchCovered(grew: () => void): () => void {
  const covered = () => document.documentElement.clientHeight - freeSpan().bottom;
  let last = covered();
  const measure = () => {
    const now = covered();
    if (now > last) grew();
    last = now;
  };
  const observer = new MutationObserver(measure);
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
    observer.disconnect();
    view?.removeEventListener('resize', resized);
    cancelAnimationFrame(frame);
  };
}
