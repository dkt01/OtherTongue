/**
 * What a step screen needs for the layout of a task page (docs/design-standard, chapter 6, "Task
 * pages" and "Pinned parts"). Pure, as session.ts is.
 */
import { isOpen, isRetyping } from '../lesson/engine';
import { stepOnScreen, type Session } from './session';

/** The px that one press of an arrow key scrolls, as in a browser. */
const LINE_PX = 40;

/**
 * How far a key press scrolls the part that scrolls, in px down. `null` if the key does not
 * scroll. `page` is the height of the part and `all` is the height of its content. Space on a
 * button presses the button. A key with Ctrl, Alt or the Meta key belongs to the browser.
 */
export function scrollKeyDelta(
  press: Pick<KeyboardEvent, 'key' | 'shiftKey' | 'ctrlKey' | 'altKey' | 'metaKey'>,
  { page, all, onButton }: { page: number; all: number; onButton: boolean },
): number | null {
  if (press.ctrlKey || press.altKey || press.metaKey) return null;
  // A page key keeps some lines of the old page in view.
  const step = Math.round(page * 0.9);
  switch (press.key) {
    case 'ArrowDown':
      return LINE_PX;
    case 'ArrowUp':
      return -LINE_PX;
    case 'PageDown':
      return step;
    case 'PageUp':
      return -step;
    case 'End':
      return all;
    case 'Home':
      return -all;
    case ' ':
      if (onButton) return null;
      return press.shiftKey ? -step : step;
    default:
      return null;
  }
}

/** A part of the window height, in px from the top edge of the window. */
export interface Span {
  top: number;
  bottom: number;
}

/**
 * How far to scroll the page, in px down, so that `box` shows in `free`. `box` is the answer field
 * with the text that asks again after it. `free` is the part of the window that nothing covers. If
 * the box fits, the smallest scroll shows all of it. If the box is too high, its top goes to the
 * top of the free part: the field stays in view, with as much of the text as fits.
 */
export function revealScroll(box: Span, free: Span): number {
  const tooHigh = box.bottom - box.top > free.bottom - free.top;
  if (tooHigh || box.top < free.top) return box.top - free.top;
  return Math.max(0, box.bottom - free.bottom);
}

/**
 * True when the action bar shows a result: the quiz step on the screen took its answer, or the
 * learner skipped it. An open step has no result, also when it asks again. A reading version and a
 * tracing step have none.
 */
export function showsResult(session: Session): boolean {
  const step = stepOnScreen(session);
  if (!step || !('quiz' in step) || step.kind === 'tracing') return false;
  return !session.reading[session.view] && !isOpen(step);
}

/**
 * True while the screen has the Telugu keyboard: the current step is a typing step that takes an
 * answer or a retype. While the keyboard panel is open, it is at the bottom edge, and the bars of
 * the screen have the rule of keys-room.ts.
 */
export function hasKeyboard(session: Session): boolean {
  const { position, step } = session.engine;
  if (session.view !== position || session.reading[position]) return false;
  if (!isOpen(step) && !isRetyping(step)) return false;
  return step?.kind === 'recall' && step.quiz.type === 'typing';
}
