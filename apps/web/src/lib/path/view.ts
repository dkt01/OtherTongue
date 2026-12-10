/** The words that the home screen shows, built from the course and the progress. */
import type { LessonProgress } from '../events/progress';
import type { CourseLesson } from './course';

export type LessonState = 'done' | 'started' | 'not-started';

export function lessonState(progress: LessonProgress | undefined): LessonState {
  if (progress?.status === 'completed') return 'done';
  return progress?.status === 'in-progress' ? 'started' : 'not-started';
}

export const STATE_WORDS: Record<LessonState, string> = {
  done: 'Done',
  started: 'Started, not finished',
  'not-started': 'Not started',
};

export const strandWord = (lesson: CourseLesson) =>
  lesson.strand === 'script' ? 'Script' : 'Speech';

/** The small line above a lesson title. `lead` says why the lesson shows, for example "Next lesson". */
export function kicker(lesson: CourseLesson, lead?: string, withStrand = true): string {
  const parts = [lead, `Unit ${lesson.unitNumber}`, `Lesson ${lesson.number}`];
  if (withStrand) parts.push(strandWord(lesson));
  return parts.filter(Boolean).join(' · ');
}

/** For example "Done · 1 time · last activity 3 December". The date is the local date. */
export function statusLine(progress: LessonProgress | undefined, locale = 'en-GB'): string {
  const state = lessonState(progress);
  const parts = [STATE_WORDS[state]];
  if (state === 'done') {
    parts.push(`${progress!.completions} ${progress!.completions === 1 ? 'time' : 'times'}`);
  }
  if (progress) {
    const when = new Date(progress.lastActivityAt);
    parts.push(
      `last activity ${when.toLocaleDateString(locale, { day: 'numeric', month: 'long' })}`,
    );
  }
  return parts.join(' · ');
}

export const plural = (count: number, one: string, many = `${one}s`) =>
  `${count} ${count === 1 ? one : many}`;
