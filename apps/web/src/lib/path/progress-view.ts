/**
 * The words of the Progress tab (design/OtherTongue-6l7.32, option B, screen 5). Counts only: no
 * level, duration, percentage, score or streak.
 */
import type { AnswerCounts, Progress } from '../events/progress';
import type { Course } from './course';
import { dueNote, lessonState, plural } from './view';

export interface UnitCount {
  id: string;
  number: number;
  title: string;
  done: number;
  total: number;
}

export interface ProgressView {
  /** Lessons of the installed pack that are done now. An event for another ID does not count. */
  done: number;
  total: number;
  inReview: number;
  units: UnitCount[];
  skills: { name: string; text: string }[];
  /** True if a lesson of the installed pack is not done. */
  hasNotDone: boolean;
}

/** For example "38 right, 3 with a hint, 5 wrong". */
export const answerText = ({ correct, hint, wrong }: AnswerCounts): string =>
  `${correct} right, ${hint} with a hint, ${wrong} wrong`;

export function progressView(
  course: Course,
  progress: Progress['lessons'],
  skills: Progress['skills'],
  inReview: number,
): ProgressView {
  const units = course.units.map((unit) => ({
    id: unit.id,
    number: unit.number,
    title: unit.title,
    done: unit.lessons.filter((l) => lessonState(progress[l.id]) === 'done').length,
    total: unit.lessons.length,
  }));
  const done = units.reduce((sum, u) => sum + u.done, 0);
  const total = course.lessons.length;
  return {
    done,
    total,
    inReview,
    units,
    hasNotDone: done < total,
    skills: [
      { name: 'Listening', text: answerText(skills.listening) },
      { name: 'Reading script', text: answerText(skills.readingScript) },
      { name: 'Typed recall', text: answerText(skills.typedRecall) },
    ],
  };
}

/** The words after the number in bold: "lessons done of 81 in the app now". */
export const doneLine = (done: number, total: number) =>
  `${done === 1 ? 'lesson' : 'lessons'} done of ${total} in the app now`;

/** The words after the number in bold: "items in review". */
export const reviewLine = (count: number) => `${count === 1 ? 'item' : 'items'} in review`;

/** The due box: the count and, when there is a count, the note of the home screen. */
export function dueText(due: number, hasNext: boolean, notDone: number) {
  if (due === 0) return { lead: 'No items are due for review.', note: '' };
  return {
    lead: `${plural(due, 'item is', 'items are')} due for review.`,
    note: dueNote(hasNext, notDone),
  };
}
