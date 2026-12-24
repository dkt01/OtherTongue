/**
 * The scroll keys of a page whose bars are pinned (pinned.ts). Such a page scrolls in a box, and
 * the document does not scroll. A browser sends a scroll key to the box only while the focus is
 * in it. After a load, the focus is on no control, so the keys would do nothing (WCAG 2.1.1).
 * `sendScrollKey` gives those keys to the box.
 */

/** The step of an arrow key in CSS px, as in the browsers. */
const LINE = 40;
/** The share of the box height that a page key scrolls. The rest stays in view. */
const PAGE_SHARE = 0.875;

type Key = Pick<KeyboardEvent, 'key' | 'shiftKey' | 'altKey' | 'ctrlKey' | 'metaKey'>;
type Box = Pick<Element, 'scrollTop' | 'scrollHeight' | 'clientHeight'>;

/** The `scrollTop` of the box after the key. Null for a key that does not scroll. */
export function scrollTarget(key: Key, box: Box): number | null {
  const page = box.clientHeight * PAGE_SHARE;
  const steps: Record<string, number> = {
    ArrowDown: LINE,
    ArrowUp: -LINE,
    PageDown: page,
    PageUp: -page,
    ' ': key.shiftKey ? -page : page,
    End: Infinity,
    Home: -Infinity,
  };
  const step = steps[key.key];
  // With Shift, only the Space key scrolls. Each other modifier key is a command of the browser.
  const command = key.altKey || key.ctrlKey || key.metaKey || (key.shiftKey && key.key !== ' ');
  if (step === undefined || command) return null;
  return Math.min(Math.max(box.scrollTop + step, 0), box.scrollHeight - box.clientHeight);
}

/** Controls that use an arrow key or the Space key themselves. */
const USES_KEYS = 'input, textarea, select, button, summary, [contenteditable]';

/** True if a part between the element and `root` scrolls: the browser sends the key to that part. */
function inOwnScroller(element: Element, root: Element): boolean {
  for (let part: Element | null = element; part && part !== root; part = part.parentElement) {
    const scrolls = /auto|scroll/.test(getComputedStyle(part).overflowY);
    if (scrolls && part.scrollHeight > part.clientHeight) return true;
  }
  return false;
}

/**
 * Scrolls `box` for a scroll key that the browser sends to the document. That is a key with the
 * focus on no control, or on a link of `root` that is not in the box: a skip link, or a link of a
 * bar. Call it for each `keydown` of the window while the document does not scroll.
 */
export function sendScrollKey(event: KeyboardEvent, root: Element, box: HTMLElement): void {
  const target = event.target as Element;
  if (event.defaultPrevented || box.contains(target)) return;
  if (target !== document.body && target !== document.documentElement) {
    if (!root.contains(target) || target.matches(USES_KEYS) || inOwnScroller(target, root)) return;
  }
  const to = scrollTarget(event, box);
  if (to === null) return;
  event.preventDefault();
  box.scrollTop = to;
}
