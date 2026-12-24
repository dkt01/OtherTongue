/**
 * What a step screen needs for the layout of a task page (docs/design-standard, chapter 6, "Task
 * pages" and "Pinned parts"). Pure, as session.ts is.
 */
import { isOpen } from '../lesson/engine';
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
 * True while the screen has the Telugu keyboard: the current step is an open typing step. The
 * keyboard panel is at the bottom edge then, so the screen pins no other part.
 */
export function hasKeyboard(session: Session): boolean {
  const { position, step } = session.engine;
  if (session.view !== position || session.reading[position] || !isOpen(step)) return false;
  return step?.kind === 'recall' && step.quiz.type === 'typing';
}
