/**
 * The control that has the focus is fully in view (WCAG 2.4.11;
 * docs/design-standard/accessibility.md, "Focus", rule 3). A browser scrolls to a control that gets
 * the focus only if it must. Firefox does not scroll for a control that is partly in view. So an
 * edge of the part that scrolls, with a pinned bar beside it, can cut a part of the control. The
 * same applies to an edge of the window and to the keyboard panel.
 *
 * The lesson player uses this module on each of its screens: the lesson start, the letter names
 * notice, each step and the lesson end. It loads with the lesson, not with the app shell. The pages
 * with the place bar have a handler of their own for their `main` part (`reveal` in
 * src/lib/path/PageShell.svelte).
 */
import { PINNED_ATTRIBUTE } from '../layout/pinned';

const NEAREST = { block: 'nearest', inline: 'nearest' } as const;
const START = { block: 'start', inline: 'nearest' } as const;

/**
 * The box that shows a control to the learner. For a radio button or a checkbox in a label, this
 * is the label: an answer choice is a card (`label.opt` in lesson.css) that has the touch target
 * and the focus ring, and the radio button is a small part of it. For each other control, it is
 * the control.
 */
function boxOf(control: Element): Element {
  const inCard = control.matches('input[type="radio"], input[type="checkbox"]');
  return (inCard && control.closest('label')) || control;
}

/**
 * True if `box` is higher than the area where it can show: the window, or a part around it that
 * scrolls or cuts its content. The 1 px is for a height that the browser gives as a whole number.
 */
function higherThanView(box: Element): boolean {
  const { height } = box.getBoundingClientRect();
  if (height > window.innerHeight) return true;
  for (let part = box.parentElement; part; part = part.parentElement) {
    if (part.clientHeight + 1 >= height) continue;
    if (/auto|scroll|hidden|clip/.test(getComputedStyle(part).overflowY)) return true;
  }
  return false;
}

/**
 * Brings a control fully into view, with the smallest scroll. It scrolls each box that cuts the
 * control: the part that scrolls while the bars are pinned, and the document while they are not.
 * It obeys the `scroll-padding-bottom` that the page has for the keyboard panel
 * (src/lib/keyboard/placement.ts). A control that is fully in view does not move.
 *
 * For a radio button or a checkbox in a label, the label comes fully into view (`boxOf`). A label
 * that is higher than the view cannot. Its start then comes to the start of the view, so that the
 * start of its text shows. After that, the control itself comes into view, if it is not.
 */
export function show(control: Element): void {
  const box = boxOf(control);
  box.scrollIntoView(NEAREST);
  if (box === control || !higherThanView(box)) return;
  box.scrollIntoView(START);
  control.scrollIntoView(NEAREST);
}

/**
 * Brings a text that comes after a press into view: the alert of the letter names notice. The
 * button that the learner pressed is in the action bar, below the text. It keeps the focus, so it
 * must stay in view too.
 *
 * - While the bars are pinned, the action bar stays in view. The text comes into view with the
 *   smallest scroll of the part that scrolls (`show`).
 * - While nothing is pinned, the document scrolls. The smallest scroll can put the text at the
 *   bottom edge of the window, and the button is then below that edge. So the start of the text
 *   goes to the start of the window, and all that is below the text shows as far as the window has
 *   room. The browser stops at the end of the document, so a button that is in view with the text
 *   does not move more than it must. If the text and the button do not fit together, the text
 *   shows.
 */
export function showMessage(text: Element): void {
  const pinned = text.closest(`[${PINNED_ATTRIBUTE}]`)?.getAttribute(PINNED_ATTRIBUTE) !== 'false';
  if (pinned) show(text);
  else text.scrollIntoView(START);
}

/**
 * The `focusin` handler of the lesson page. A control that shows its focus ring (`:focus-visible`)
 * scrolls fully into view. The browser gives `:focus-visible` to these controls:
 *
 * - A control that gets the focus from the keyboard, or from a script after a key.
 * - A text field or a text area, after each kind of focus. So a press with a mouse or a finger in
 *   such a field scrolls it fully into view too.
 *
 * A press with a mouse or a finger on another control (a button, an answer choice) does not
 * scroll: the control has no `:focus-visible`, and it must not move under the pointer before the
 * press ends.
 *
 * `focus({ preventScroll: true })` does not stop this handler. It stops only the scroll of the
 * browser. After a key, or on a text field, the control that a script gives the focus has
 * `:focus-visible`, so it scrolls fully into view here, with the smallest scroll. Thus the
 * `preventScroll` of `checkRetype` in LessonPlayer.svelte has no effect after a key.
 */
export function showFocused(event: FocusEvent): void {
  const control = event.target;
  if (control instanceof Element && control.matches(':focus-visible')) show(control);
}
