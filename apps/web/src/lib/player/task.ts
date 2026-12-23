/**
 * What a step screen needs for the layout of a task page (docs/design-standard, chapter 6, "Task
 * pages" and "Pinned parts"). Pure, as session.ts is.
 */
import { isOpen } from '../lesson/engine';
import { stepOnScreen, type Session } from './session';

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
