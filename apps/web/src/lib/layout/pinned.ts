/**
 * Pinned parts. The rule is in design/OtherTongue-cdta.1/README.md, section "For the build",
 * "Pinned parts". Bead OtherTongue-cdta.3 writes the design standard, which will hold this rule.
 *
 * A pinned part stays in view while the page scrolls. The pinned parts are the top bar or step
 * header, the place bar, the action bar and the result in the action bar. They stay pinned only
 * while they take 50% or less of the visible viewport height at the current text size. When they
 * take more, nothing is pinned.
 *
 * This module measures the heights. An `em` media query is not sufficient, because it does not
 * follow the text size setting of each phone.
 *
 * Words in this file:
 * - The layout element holds the parts and the content. The caller attaches `pinnedParts` to it.
 * - A layout is how the CSS of the caller puts the parts and the content on the page. There are 2:
 *   the pinned layout, and the layout that is not pinned.
 * - The scroll box is the element that scrolls the content while the parts are pinned. When they
 *   are not pinned, the document scrolls.
 *
 * The exception for the Telugu keyboard ("The Telugu keyboard" in the same section) is not here.
 * It is in player/keys-room.ts, which loads with the lesson: the keyboard panel counts as one more
 * part there.
 */
// The only import. The end-to-end test page gives the browser this file alone, with a stub for
// `svelte` (e2e/pinned-parts.spec.ts). A second import needs a stub there too.
import { untrack } from 'svelte';

/** The largest share of the visible viewport height that the pinned parts can take. */
export const PINNED_SHARE = 0.5;

/** The attribute that `pinnedParts` sets on its element: `"true"` or `"false"`. */
export const PINNED_ATTRIBUTE = 'data-pinned';

/** One measurement, in CSS px. */
export interface PinnedMeasure {
  /** The height of the visible viewport. */
  viewport: number;
  /** The sum of the heights of the pinned parts, in the layout of the current state. */
  parts: number;
}

/** True if the parts can stay pinned. Exactly 50% is pinned. */
export function fitsPinned({ viewport, parts }: PinnedMeasure): boolean {
  return parts <= viewport * PINNED_SHARE;
}

export interface PinnedState {
  readonly pinned: boolean;
  /** Measures and sets the state. Call it after a change of the viewport or of a part. */
  update(): void;
}

export interface PinnedStateOptions {
  /** The first state. The default is pinned. */
  initial?: boolean;
  measure: () => PinnedMeasure;
  /**
   * Puts the layout in the state. The layout must change before this function returns (for
   * example, it sets an attribute that CSS reads), because the next `measure` reads the new
   * layout. Do not send the state through a Svelte state: that changes the layout later.
   */
  apply: (pinned: boolean) => void;
  /**
   * Called in an `update`, before its first `apply`. It gives a function that the same `update`
   * calls after its last `apply`, before `onChange`. For example, the first function reads the
   * scroll position and the second one puts it back.
   */
  keep?: () => () => void;
  /** Called with the first state, and then with each new state. */
  onChange?: (pinned: boolean) => void;
}

/**
 * The state of the pinned parts. It starts pinned, or in the state `initial`.
 *
 * No loop: the parts should have the same heights in the two states, but CSS can break that. So
 * the state is "pinned" only after a measurement in the pinned layout fits. If the parts fit only
 * in the layout that is not pinned, the state is "not pinned". That measurement is kept, and the
 * pinned layout is not tried again until the measurement changes. One `update` calls `apply` at
 * most 2 times, and `keep` and `onChange` at most 1 time each. A second `update` with the same
 * heights calls none of them.
 */
export function createPinnedState({
  initial = true,
  measure,
  apply,
  keep,
  onChange,
}: PinnedStateOptions): PinnedState {
  let pinned = initial;
  let reported: boolean | undefined;
  /** A measurement in the layout that is not pinned, for which the pinned layout does not fit. */
  let failedAt: PinnedMeasure | null = null;
  /** From `keep`, while an `update` changes the layout. */
  let restore: (() => void) | undefined;

  function set(next: boolean): void {
    restore ??= keep?.();
    pinned = next;
    apply(next);
  }

  function settle(): void {
    const now = measure();
    // No layout yet (for example a hidden page): no decision.
    if (!(now.viewport > 0)) return;
    if (pinned) {
      if (fitsPinned(now)) return;
      set(false);
      const after = measure();
      failedAt = fitsPinned(after) ? after : null;
      return;
    }
    if (!fitsPinned(now)) {
      failedAt = null;
      return;
    }
    if (failedAt?.viewport === now.viewport && failedAt.parts === now.parts) return;
    // The parts fit in this layout. Try the pinned layout, and keep it only if they fit there too.
    // The two calls of `apply` are in one task, so the browser does not paint between them.
    set(true);
    if (fitsPinned(measure())) {
      failedAt = null;
      return;
    }
    set(false);
    failedAt = measure();
  }

  apply(pinned);
  return {
    get pinned() {
      return pinned;
    },
    update() {
      settle();
      restore?.();
      restore = undefined;
      if (pinned === reported) return;
      reported = pinned;
      onChange?.(pinned);
    },
  };
}

/** The parts with no empty entry, each one time. A part inside another part does not count. */
function outermost(parts: Iterable<Element | null | undefined>): Element[] {
  const all = [...new Set(parts)].filter((part): part is Element => part != null);
  return all.filter((part) => !all.some((other) => other !== part && other.contains(part)));
}

/**
 * An element that is as high as the small viewport (`100svh`). On a phone, that is the viewport
 * while the URL bar of the browser shows. Its height is 0 in a browser that does not know `svh`.
 */
function smallViewportProbe(): HTMLElement {
  const probe = document.createElement('div');
  probe.style.cssText =
    'position:fixed;top:0;left:0;width:0;height:100svh;visibility:hidden;pointer-events:none';
  document.body.append(probe);
  return probe;
}

/**
 * The viewport height for the 50% rule, in the px of the layout.
 *
 * - A pinch zoom does not change it. `height` gets smaller in the zoom and `scale` gets larger, so
 *   their product stays. The text size did not change, so the state must not change.
 * - The system keyboard makes it smaller, as for the keyboard panel (keyboard spec section 5.3,
 *   rule 3).
 * - The URL bar of a phone browser does not change it: the height is never more than `100svh`.
 *   That bar can hide when the document scrolls (not pinned) and show when it does not (pinned).
 *   Without the limit, the state would change the height, and the height the state, with no end.
 */
function viewportHeight(view: VisualViewport | null, probe: HTMLElement): number {
  const visible = view ? view.height * view.scale : window.innerHeight;
  const small = probe.getBoundingClientRect().height;
  // 1/100 px: the product can differ from the layout height in a late decimal place.
  return Math.round((small > 0 ? Math.min(visible, small) : visible) * 100) / 100;
}

const topOf = (element: Element): number => element.getBoundingClientRect().top;

/** The boxes around the element, from the document down to its parent. */
function boxesAround(element: Element): Element[] {
  const boxes: Element[] = [];
  for (let box = element.parentElement; box; box = box.parentElement) boxes.unshift(box);
  return boxes;
}

/** True if a part of the element shows: it is in the viewport, and in each box that clips it. */
function shows(element: Element): boolean {
  const { top, bottom } = element.getBoundingClientRect();
  // An element that the page does not show has a box of 0 px at 0 px.
  if (bottom <= 0 || top >= window.innerHeight) return false;
  return boxesAround(element).every((box) => {
    if (getComputedStyle(box).overflowY === 'visible') return true;
    const clip = box.getBoundingClientRect();
    return bottom > clip.top && top < clip.bottom;
  });
}

/** A point of the page, and where it was before the change. */
interface Place {
  /** The y position of the point in the viewport now, in px. */
  at: () => number;
  before: number;
  /** The boxes that can scroll the point, from the document down. */
  boxes: Element[];
}

/** Scrolls the boxes, the first one first, until the point is back at its place. */
function moveBack({ at, before, boxes }: Place): void {
  for (const box of boxes) {
    const moved = at() - before;
    if (Math.abs(moved) < 1) return;
    // "instant": no animation, also if the CSS of the caller asks for a smooth scroll.
    box.scrollTo({ top: box.scrollTop + moved, behavior: 'instant' });
  }
}

/**
 * Keeps the place of the reader across a change of the state. The change moves the scroll between
 * the scroll box and the document, and the browser then starts each of them at its top. Call this
 * function before the change. Call the function that it gives after the change.
 *
 * 1. The content. The top of the content of the scroll box goes back to where it was in the
 *    viewport. If the new scroll range is too short, it goes as near as the range lets it. This
 *    step reads no other element. An element outside the scroll box does not show the place: it
 *    can be at a different place of the page in each state. A page at its top stays at its top,
 *    as with the scroll anchoring of a browser. Without a scroll box, there is no step 1.
 * 2. The control with the focus, if a part of it showed before the change.
 *    - In a part, when the new state is "not pinned": the control goes back to where it was. A bar
 *      can move far, for example to the end of the page. The control in use is more important
 *      than the place in the content, so step 1 can lose to this step. In the state "pinned", each
 *      bar is in view at each scroll position.
 *    - In the scroll box: the control is fully in view after the change. In the state "pinned",
 *      its old place can be under a bar (WCAG 2.4.11). `scrollIntoView` obeys the
 *      `scroll-padding` of the caller. A control that is higher than the view does not move.
 *
 * Step 1 scrolls only the scroll box and the boxes around it (the document is one). A box in the
 * content, for example a list, keeps its own scroll position.
 */
function keepPlace(
  root: HTMLElement,
  parts: Element[],
  scrollBox: Element | null | undefined,
): () => void {
  let content: Place | undefined;
  if (scrollBox) {
    const at = (): number => topOf(scrollBox) + scrollBox.clientTop - scrollBox.scrollTop;
    const boxes = [...boxesAround(scrollBox), scrollBox];
    if (boxes.some((box) => box.scrollTop >= 1)) content = { at, before: at(), boxes };
  }
  const focus = document.activeElement;
  const control = focus && root.contains(focus) && shows(focus) ? focus : null;
  const bar = control && parts.find((part) => part.contains(control));
  const inBar: Place | undefined =
    control && bar
      ? { at: () => topOf(control), before: topOf(control), boxes: boxesAround(bar) }
      : undefined;

  return () => {
    if (content) moveBack(content);
    if (inBar) {
      if (root.getAttribute(PINNED_ATTRIBUTE) !== 'true') moveBack(inBar);
    } else if (control && scrollBox && control !== scrollBox && scrollBox.contains(control)) {
      // A control that is higher than the view cannot be fully in view: `nearest` would move the
      // page to one edge of it. Not pinned, the scroll box is as high as its content.
      const view = Math.min(window.innerHeight, scrollBox.clientHeight);
      if (control.getBoundingClientRect().height > view) return;
      control.scrollIntoView({ block: 'nearest', inline: 'nearest', behavior: 'instant' });
    }
  };
}

/**
 * The last state of each layout element. A restart of the attachment starts from it. If each
 * restart started pinned, a layout that is not pinned would lose its scroll position.
 */
const lastState = new WeakMap<Element, boolean>();

export interface PinnedPartsOptions {
  /**
   * Gives the scroll box: the element that scrolls the content while the parts are pinned. Give it
   * in each layout where the document scrolls when the parts are not pinned. Without it, a change
   * of the state puts the content at its top. The helper calls this function at each change of the
   * state, so a state that it reads does not start the attachment again.
   */
  scrollBox?: () => Element | null | undefined;
  /** Called with the first state, and then with each new state. */
  onChange?: (pinned: boolean) => void;
}

/**
 * Svelte attachment for the layout element, for example
 * `<div {@attach pinnedParts(() => [header, placeBar, actionBar], { scrollBox: () => main })}>`.
 * It sets `data-pinned` on the element to `"true"` or `"false"`. The CSS of the caller reads that
 * attribute: it pins the parts or not, and gives them the same heights in the two states.
 * `onChange` gives the same state to the script, for example to show "Skip to places". A state
 * that `onChange` reads does not start the attachment again.
 *
 * `getParts` gives the parts that take height from the page when they are pinned. A part inside
 * another part counts one time, with the outer part. The attachment reads `getParts` one time. In
 * a component, a change of a state that `getParts` reads starts the attachment again. The new
 * start keeps the state and the scroll position.
 *
 * It measures again when a part changes its size, and when the visible viewport changes. A change
 * of the text size or of a font changes the size of a part. A pinch zoom and the URL bar of a
 * phone browser do not change the state. The system keyboard can.
 *
 * When the state changes, the content of the scroll box (option `scrollBox`) stays where it was
 * in the viewport. A control with the focus stays in view if it was in view. In the scroll box,
 * it is then fully in view, with no bar on it. In a part, when the new state is "not pinned", it
 * stays where it was, and the content moves for that. `keepPlace` has the rules.
 *
 * It stops when the element goes away, and then removes the attribute.
 */
export function pinnedParts(
  getParts: () => Iterable<Element | null | undefined>,
  options: PinnedPartsOptions = {},
) {
  return (root: HTMLElement): (() => void) => {
    let parts: Element[] = [];
    const probe = smallViewportProbe();
    const view = window.visualViewport;
    // The state writes the attribute here, before `getParts` runs. After a restart the element has
    // no attribute. A `getParts` that reads the layout would then get the pinned layout, and the
    // scroll position would go.
    const state = createPinnedState({
      initial: lastState.get(root),
      measure: () => ({
        viewport: viewportHeight(view, probe),
        parts: parts.reduce((sum, part) => sum + part.getBoundingClientRect().height, 0),
      }),
      apply: (pinned) => {
        lastState.set(root, pinned);
        root.setAttribute(PINNED_ATTRIBUTE, String(pinned));
      },
      keep: () => keepPlace(root, parts, options.scrollBox?.()),
      onChange: options.onChange,
    });
    parts = outermost(getParts());

    // One measurement for each frame. It runs in the next frame, not in the observer. A change of
    // the layout inside the observer can make the browser report a ResizeObserver loop.
    let frame = 0;
    const run = (): void => {
      frame = 0;
      state.update();
    };
    const schedule = (): void => {
      if (frame === 0) frame = requestAnimationFrame(run);
    };
    // The border box is the box that `measure` reads.
    const observer = new ResizeObserver(schedule);
    for (const part of parts) observer.observe(part, { box: 'border-box' });
    view?.addEventListener('resize', schedule);
    window.addEventListener('resize', schedule);
    // Not tracked: the attachment runs in an effect, and a state that `onChange` reads must not
    // start it again.
    untrack(() => state.update());

    return () => {
      observer.disconnect();
      cancelAnimationFrame(frame);
      view?.removeEventListener('resize', schedule);
      window.removeEventListener('resize', schedule);
      probe.remove();
      root.removeAttribute(PINNED_ATTRIBUTE);
    };
  };
}
