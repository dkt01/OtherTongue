import type { LoadedLesson } from './types';

/** The lesson is not on this device. The player shows "This lesson needs a content update". */
export class LessonUnavailableError extends Error {
  constructor(lessonId: string) {
    super(`Lesson ${lessonId} is not on this device`);
    this.name = 'LessonUnavailableError';
  }
}

/**
 * Loads one lesson. The app cannot install a lesson pack yet (beads OtherTongue-uei.29 and
 * OtherTongue-6l7.49), so only an `e2e` build has lessons: the test puts them on `window` before
 * the app starts. Bead OtherTongue-4yh makes this read the installed pack.
 */
export async function loadLesson(lessonId: string): Promise<LoadedLesson> {
  if (import.meta.env.MODE === 'e2e') {
    const lessons = window.otLessons;
    if (lessons && Object.hasOwn(lessons, lessonId)) return structuredClone(lessons[lessonId]!);
  }
  throw new LessonUnavailableError(lessonId);
}
