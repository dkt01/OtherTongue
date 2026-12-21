/**
 * The redo of a lesson (docs/specs/progress.md section 5, design/OtherTongue-6l7.32 screens 6 to
 * 8). "Practice again" only opens the lesson. "Start again from scratch" appends one
 * `lesson.reset`. No event is deleted or changed.
 */
import type { NewEvent } from '../events/log';
import type { LessonProgress } from '../events/progress';
import { lessonState } from './view';

/** The redo actions show on done lessons only (spec section 5, rule 3). */
export const canRedo = (progress: LessonProgress | undefined) => lessonState(progress) === 'done';

/** What the status region says after a reset (screen 8). */
export const resetDoneText = (title: string) =>
  `"${title}" now shows as not done. Your review schedule and your next lesson did not change.`;

/** Appends the reset. It rejects if the device storage fails, and then nothing changed. */
export async function resetLesson(
  log: { appendEvent: (event: NewEvent) => Promise<unknown> },
  lessonId: string,
): Promise<void> {
  await log.appendEvent({ type: 'lesson.reset', payload: { lessonId } });
}
