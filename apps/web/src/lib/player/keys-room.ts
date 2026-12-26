/**
 * A step with the on-screen keyboard (docs/design-standard, chapter 6, "Pinned parts", rules 7 and
 * 8). The keyboard panel is at the bottom edge. The header and the action bar stay pinned only
 * while the content keeps 30% of the viewport height or more. The action bar is then directly
 * above the panel. When the content would keep less, nothing is pinned: the panel is on top of the
 * page, and the page has a `scroll-padding-bottom` of the panel height (keyboard/placement.ts).
 *
 * layout/pinned.ts measures the pinned parts and has the rule of 50%. This module gives it the
 * keyboard panel as one more part (`keysCount`), and it gives the page the panel height. All of it
 * loads with the lesson, not with the app shell.
 */
import { tick } from 'svelte';
import { KEYBOARD_PANEL_ID } from '../keyboard/controller.svelte';

/** The share of the viewport height that the content keeps while the keyboard panel is open. */
export const KEYS_CONTENT_SHARE = 0.3;

/**
 * The share of the viewport height that the keyboard panel takes and that does not count: 50%
 * (`PINNED_SHARE` of layout/pinned.ts) less `KEYS_CONTENT_SHARE`. Without the panel, the content
 * keeps 50%. With the panel it must keep only 30%, so the panel has the difference for itself.
 */
export const KEYS_FREE_SHARE = 0.2;

/**
 * The height that the open keyboard panel adds to the pinned parts, in px: its height above
 * `KEYS_FREE_SHARE` of the viewport. With this height as one more part, the rule of 50% for the
 * parts is also the rule of 30% for the content:
 *
 *   bars + (keys - 20% of viewport) <= 50% of viewport
 *   is the same as: viewport - keys - bars >= 30% of viewport
 *
 * A closed panel (`keys` 0) adds nothing, so the bars alone have the rule of 50%. A low panel adds
 * nothing either: the rule of 50% for the bars is then the stricter one.
 */
export function keysCount(keys: number, viewport: number): number {
  if (!(keys > 0) || !(viewport > 0)) return 0;
  return Math.max(0, keys - viewport * KEYS_FREE_SHARE);
}

/**
 * The height of the open keyboard panel, in px, from the `scroll-padding-bottom` that
 * keyboard/placement.ts writes on the root element. 0 while the panel is closed.
 */
export function keysHeight(scrollPaddingBottom: string): number {
  const height = parseFloat(scrollPaddingBottom);
  return height > 0 ? height : 0;
}

/** The property of the lesson page that holds the panel height. lesson.css reads it. */
export const KEYS_PROPERTY = '--_keys';

/**
 * The height of the visible viewport, in the px of the layout, as layout/pinned.ts reads it: a
 * pinch zoom does not change it, and the keyboard of the device makes it smaller.
 */
function viewportHeight(): number {
  const view = window.visualViewport;
  return view ? view.height * view.scale : window.innerHeight;
}

/** Brings a control fully into view, with the smallest scroll. */
const show = (control: Element): void =>
  control.scrollIntoView({ block: 'nearest', inline: 'nearest' });

/**
 * Svelte attachment for the measuring element of a step with the on-screen keyboard (`part`). The
 * element is a child of the lesson page, and the style sheet hides it. Give it to `pinnedParts` as
 * a part.
 *
 * - It keeps the height of the element at `keysCount`. So layout/pinned.ts counts the panel.
 * - It writes the panel height on the lesson page (`KEYS_PROPERTY`). While the bars are pinned,
 *   the page ends at the top edge of the panel, so the action bar is directly above the panel.
 * - It calls `onHeight` with each new panel height, and with 0 at its end. The caller starts
 *   `pinnedParts` again then, so that the bars are measured before the browser paints. Without
 *   that, the old layout shows for one or two frames below a new panel.
 * - After the panel opens or grows, the control that has the focus is fully in view again. The
 *   keyboard dock scrolls its field into view before the page has its new height. If the focus is
 *   then already on a key of the panel, the field of those keys is in view again.
 * - A control that gets the focus from the keyboard scrolls fully into view. Firefox does not
 *   scroll for a control that is partly in view, so an edge of the page or the panel can cover a
 *   part of it (WCAG 2.4.11). A press with a mouse or a finger does not scroll: the control must
 *   not move under the pointer before the press ends.
 */
export function followKeys(onHeight: (height: number) => void) {
  return (part: HTMLElement): (() => void) => {
    const lesson = part.parentElement!;
    const page = document.documentElement;
    let last = 0;
    /** The last field of the lesson page that had the focus: the keys of the panel type in it. */
    let field: HTMLInputElement | undefined;

    /** The control to keep in view: the one with the focus, or the field of a focused key. */
    const inUse = (): Element | undefined => {
      const control = document.activeElement;
      if (!control) return;
      if (control !== lesson && lesson.contains(control)) return control;
      const key = document.getElementById(KEYBOARD_PANEL_ID)?.contains(control);
      return key && field && lesson.contains(field) ? field : undefined;
    };

    const measure = (): void => {
      const keys = keysHeight(page.style.scrollPaddingBottom);
      lesson.style.setProperty(KEYS_PROPERTY, `${keys}px`);
      part.style.height = `${keysCount(keys, viewportHeight())}px`;
      if (keys === last) return;
      const grew = keys > last;
      last = keys;
      onHeight(keys);
      if (!grew) return;
      // After the caller measured the bars again.
      void tick().then(() => {
        const control = inUse();
        if (control) show(control);
      });
    };

    const focused = (event: FocusEvent): void => {
      const control = event.target;
      if (control instanceof HTMLInputElement) field = control;
      if (control instanceof Element && control.matches(':focus-visible')) show(control);
    };

    // keyboard/placement.ts writes the padding in the `style` attribute of the root element.
    const observer = new MutationObserver(measure);
    observer.observe(page, { attributes: true, attributeFilter: ['style'] });
    const view = window.visualViewport;
    view?.addEventListener('resize', measure);
    window.addEventListener('resize', measure);
    lesson.addEventListener('focusin', focused);
    measure();

    return () => {
      observer.disconnect();
      view?.removeEventListener('resize', measure);
      window.removeEventListener('resize', measure);
      lesson.removeEventListener('focusin', focused);
      lesson.style.removeProperty(KEYS_PROPERTY);
      if (last !== 0) onHeight(0);
    };
  };
}
