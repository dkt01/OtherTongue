/**
 * Pinned parts. The rules are in the design standard of bead OtherTongue-cdta.3
 * (docs/design-standard/, chapter "Layout and navigation", section "Pinned parts", rules 1 to 3).
 * A pinned part stays in view while the page scrolls: the top bar or step header, the place bar,
 * the action bar and the result in the action bar. The parts stay pinned only while they take 50%
 * or less of the visible viewport height at the current text size. When they take more, nothing is
 * pinned.
 *
 * This module measures the heights. An `em` media query is not sufficient, because it does not
 * follow the text size setting of each phone.
 *
 * The keyboard exception (rule 7) is not here.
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

/** An element, and the top of its box in the viewport before the change. */
interface Place {
  element: Element;
  top: number;
}

/**
 * Keeps the place of the reader across a change of the state. The change moves the scroll between
 * a part of the page and the document, and the browser then starts each of them at the top. Call
 * this function before the change, and the function that it gives after the change.
 *
 * It puts the top of one element back where it was in the viewport:
 * 1. The content: each element in view that is not in a part. The element with the focus is first,
 *    then the order of the document. The first element that moved, and that a scroll can move, is
 *    used. If the scroll range is too short, that element goes as near as the range lets it. An
 *    element that did not move is not in the box that scrolls (a dialog, for example), so it does
 *    not show the place. There is no hit test: a modal dialog hides the page from a hit test.
 * 2. Then the control with the focus in a part, if it was in view and the new state is "not
 *    pinned". A bar can move far, for example to the end of the page. The control in use is more
 *    important than the place in the content, so step 1 can lose to this step. In the state
 *    "pinned" each bar is in view at each scroll position, so there is no step 2.
 *
 * It scrolls only the boxes that get or lose the scroll in a change of the state: each box around
 * a part (the document is one) and, in the state "pinned", the first box below them that scrolls.
 * A box inside that one, for example a list in the content, keeps its own scroll position.
 */
function keepPlace(root: HTMLElement, parts: Element[]): () => void {
  const aroundPart = (element: Element): boolean =>
    parts.some((part) => part !== element && element.contains(part));
  const height = window.innerHeight;
  const focus = document.activeElement;
  const content: Place[] = [];
  let control: Place | undefined;
  for (const element of root.querySelectorAll('*')) {
    if (aroundPart(element)) continue;
    const bar = parts.some((part) => part.contains(element));
    if (bar && element !== focus) continue;
    const box = element.getBoundingClientRect();
    // Not in view. An element that the page does not show has a box of 0 px at 0 px.
    if (box.bottom <= 0 || box.top >= height) continue;
    const place = { element, top: box.top };
    if (bar) control = place;
    else if (element === focus) content.unshift(place);
    else content.push(place);
  }

  return () => {
    const pinned = root.getAttribute(PINNED_ATTRIBUTE) === 'true';
    /** Moves the element back to its place. True if a scroll moved it. */
    const back = ({ element, top }: Place): boolean => {
      const moved = (): number => topOf(element) - top;
      const start = moved();
      if (Math.abs(start) < 1) return false;
      // From the document to the parent.
      const boxes: Element[] = [];
      for (let box = element.parentElement; box; box = box.parentElement) boxes.unshift(box);
      for (const box of boxes) {
        const layout = aroundPart(box);
        if (!layout && !pinned) break;
        // "instant": no animation, also if the CSS of the caller asks for a smooth scroll.
        box.scrollTo({ top: box.scrollTop + moved(), behavior: 'instant' });
        if (Math.abs(moved()) < 1) break;
        if (!layout && /auto|scroll/.test(getComputedStyle(box).overflowY)) break;
      }
      return moved() !== start;
    };
    content.some(back);
    if (control && !pinned) back(control);
  };
}

/**
 * The last state of each layout element. A restart of the attachment starts from it. If each
 * restart started pinned, a layout that is not pinned would lose its scroll position.
 */
const lastState = new WeakMap<Element, boolean>();

export interface PinnedPartsOptions {
  /** Called with the first state, and then with each new state. */
  onChange?: (pinned: boolean) => void;
}

/**
 * Svelte attachment for the element that holds the layout, for example
 * `<div {@attach pinnedParts(() => [header, placeBar, actionBar])}>`. It sets `data-pinned` on the
 * element to `"true"` or `"false"`. The CSS of the caller pins the parts or not from that
 * attribute, and gives the parts the same heights in the two states. `onChange` gives the same
 * state to the script, for example to show "Skip to places". A state that `onChange` reads does
 * not start the attachment again.
 *
 * `getParts` gives the parts that take height from the page when they are pinned. A part inside
 * another part counts one time, with the outer part. The attachment reads `getParts` one time. In
 * a component, a change of a state that `getParts` reads starts the attachment again. The new
 * start keeps the state and the scroll position.
 *
 * It measures again when a part changes its size (also from a change of the text size or of a
 * font) and when the visible viewport changes. A pinch zoom and the URL bar of a phone browser do
 * not change the state. The system keyboard can.
 *
 * When the state changes, the content in view stays where it was in the viewport. If the new state
 * is "not pinned" and the focus is on a control in a part, that control stays where it was
 * instead. For this, the box that scrolls while the parts are pinned must be the first box with
 * `overflow-y: auto` or `scroll` between the layout and the content.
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
      keep: () => keepPlace(root, parts),
      onChange: options.onChange,
    });
    parts = outermost(getParts());

    // One measurement for each frame. It runs in the next frame, not in the observer: a change of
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
