/**
 * The control that has the focus is fully in view (WCAG 2.4.11, docs/design-standard,
 * accessibility.md, "Focus", rule 3). A browser scrolls to a control that gets the focus only if it
 * must. Firefox does not scroll for a control that is partly in view. So an edge of the part that
 * scrolls, with a pinned bar beside it, can cut a part of the control. The same applies to an edge
 * of the window and to the keyboard panel.
 *
 * The lesson player uses this module on each of its screens: the lesson start, each step and the
 * lesson end. It loads with the lesson, not with the app shell.
 */

/**
 * Brings a control fully into view, with the smallest scroll. It scrolls each box that cuts the
 * control: the part that scrolls while the bars are pinned, and the document while they are not.
 * It obeys the `scroll-padding-bottom` that the page has for the keyboard panel
 * (keyboard/placement.ts). A control that is fully in view does not move.
 */
export function show(control: Element): void {
  control.scrollIntoView({ block: 'nearest', inline: 'nearest' });
}

/**
 * The `focusin` handler of the lesson page. A control that gets the focus from the keyboard, or
 * from a script after a key, scrolls fully into view. A press with a mouse or a finger does not
 * scroll: the control must not move under the pointer before the press ends. The browser gives
 * such a control no `:focus-visible`, which is also the rule for the focus ring.
 */
export function showFocused(event: FocusEvent): void {
  const control = event.target;
  if (control instanceof Element && control.matches(':focus-visible')) show(control);
}
