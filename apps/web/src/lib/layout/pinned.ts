/**
 * Pinned parts (design standard, chapter "Layout and navigation", section "Pinned parts", rules 1
 * to 3). A pinned part stays in view while the page scrolls: the top bar or step header, the place
 * bar, the action bar and the result in the action bar. The parts stay pinned only while they take
 * 50% or less of the visible viewport height at the current text size. When they take more,
 * nothing is pinned.
 *
 * This module measures the heights. An `em` media query is not sufficient, because it does not
 * follow the text size setting of each phone.
 *
 * The keyboard exception (rule 7) is not here.
 */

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
  measure: () => PinnedMeasure;
  /**
   * Puts the layout in the state. The layout must change before this function returns (for
   * example, it sets an attribute that CSS reads), because the next `measure` reads the new
   * layout. Do not send the state through a Svelte state: that changes the layout later.
   */
  apply: (pinned: boolean) => void;
  /** Called with the first state, and then with each new state. */
  onChange?: (pinned: boolean) => void;
}

/**
 * The state of the pinned parts. It starts pinned.
 *
 * No loop: the parts should have the same heights in the two states, but CSS can break that. So
 * the state is "pinned" only after a measurement in the pinned layout fits. If the parts fit only
 * in the layout that is not pinned, the state is "not pinned". That measurement is kept, and the
 * pinned layout is not tried again until the measurement changes. One `update` calls `apply` at
 * most 2 times and `onChange` at most 1 time. A second `update` with the same heights calls
 * neither.
 */
export function createPinnedState({ measure, apply, onChange }: PinnedStateOptions): PinnedState {
  let pinned = true;
  let reported: boolean | undefined;
  /** A measurement in the layout that is not pinned, for which the pinned layout does not fit. */
  let blocked: PinnedMeasure | null = null;

  function set(next: boolean): void {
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
      blocked = fitsPinned(after) ? after : null;
      return;
    }
    if (!fitsPinned(now)) {
      blocked = null;
      return;
    }
    if (blocked?.viewport === now.viewport && blocked.parts === now.parts) return;
    // The parts fit in this layout. Try the pinned layout, and keep it only if they fit there too.
    // The two calls of `apply` are in one task, so the browser does not paint between them.
    set(true);
    if (fitsPinned(measure())) {
      blocked = null;
      return;
    }
    set(false);
    blocked = measure();
  }

  apply(pinned);
  return {
    get pinned() {
      return pinned;
    },
    update() {
      settle();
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

export interface PinnedPartsOptions {
  /** Called with the first state, and then with each new state. */
  onChange?: (pinned: boolean) => void;
}

/**
 * Svelte attachment for the element that holds the layout, for example
 * `<div {@attach pinnedParts(() => [header, placeBar, actionBar])}>`. It sets `data-pinned` on the
 * element to `"true"` or `"false"`. The CSS of the caller pins the parts or not from that
 * attribute, and gives the parts the same heights in the two states. `onChange` gives the same
 * state to the script, for example to show "Skip to places".
 *
 * `getParts` gives the parts that take height from the page when they are pinned. A part inside
 * another part counts one time, with the outer part. The attachment reads `getParts` one time. In
 * a component, a change of a state that `getParts` reads starts the attachment again.
 *
 * It measures again when a part changes its size (also from a change of the text size or of a
 * font) and when the visible viewport changes. It stops when the element goes away, and then
 * removes the attribute.
 */
export function pinnedParts(
  getParts: () => Iterable<Element | null | undefined>,
  options: PinnedPartsOptions = {},
) {
  return (root: HTMLElement): (() => void) => {
    const parts = outermost(getParts());
    // The same height as the keyboard panel uses (keyboard spec section 5.3, rule 3).
    const view = window.visualViewport;
    const state = createPinnedState({
      measure: () => ({
        viewport: view?.height ?? window.innerHeight,
        parts: parts.reduce((sum, part) => sum + part.getBoundingClientRect().height, 0),
      }),
      apply: (pinned) => root.setAttribute(PINNED_ATTRIBUTE, String(pinned)),
      onChange: options.onChange,
    });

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
    state.update();

    return () => {
      observer.disconnect();
      cancelAnimationFrame(frame);
      view?.removeEventListener('resize', schedule);
      window.removeEventListener('resize', schedule);
      root.removeAttribute(PINNED_ATTRIBUTE);
    };
  };
}
