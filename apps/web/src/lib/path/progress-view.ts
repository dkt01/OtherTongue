/**
 * The words of the progress on the page "You" (design/OtherTongue-6l7.32, option B, screen 5).
 * Counts only: no level, duration, percentage, score or streak.
 */
import type { AnswerCounts, Progress } from '../events/progress';
import type { Course } from './course';
import { lessonState } from './view';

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
  const total = course.lessons.length;
  const done = course.lessons.filter((l) => lessonState(progress[l.id]) === 'done').length;
  return {
    done,
    total,
    inReview,
    units,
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
