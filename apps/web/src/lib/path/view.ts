/** The words that the home screen shows, built from the course and the progress. */
import type { LessonProgress } from '../events/progress';
import type { CourseLesson, Unit } from './course';
import type { Tab } from './routes';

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

/** The place "Script" has the script lessons only. */
export function lessonsInTab(lessons: readonly CourseLesson[], tab: Tab): CourseLesson[] {
  return lessons.filter((l) => tab !== 'script' || l.strand === 'script');
}

/** The units with a lesson in the tab, each with those lessons only. */
export function unitsInTab(units: readonly Unit[], tab: Tab): Unit[] {
  return units
    .map((unit) => ({ ...unit, lessons: lessonsInTab(unit.lessons, tab) }))
    .filter((unit) => unit.lessons.length > 0);
}

/** The words of a lesson card: the line above the title, the state line and the button. */
export function cardText(
  lesson: CourseLesson,
  {
    tab,
    isNext,
    firstRun,
    progress,
  }: { tab: Tab; isNext: boolean; firstRun: boolean; progress: LessonProgress | undefined },
): { lead: string; status: string | undefined; openLabel: string } {
  if (!isNext) {
    return { lead: kicker(lesson), status: statusLine(progress), openLabel: 'Open lesson' };
  }
  if (tab === 'script') {
    return {
      lead: kicker(lesson, 'Next script lesson', false),
      status: undefined,
      openLabel: 'Open script lesson',
    };
  }
  return {
    lead: kicker(lesson, firstRun ? 'First lesson' : 'Next lesson'),
    status: undefined,
    openLabel: firstRun ? `Start lesson ${lesson.number}` : 'Open next lesson',
  };
}

/** What takes the place of the next lesson when there is none. */
export function noNextText(tab: Tab, total: number, notDone: number) {
  const kind = tab === 'script' ? 'script lesson' : 'lesson';
  if (notDone === 0) {
    const which = total === 1 ? `the 1 ${kind} that is` : `all ${total} ${kind}s that are`;
    return { heading: `All ${kind}s done`, text: `You did ${which} in the app now.` };
  }
  return {
    heading: `No next ${kind}`,
    text:
      notDone === 1
        ? `1 ${kind} is not done. Open it from the list.`
        : `${notDone} ${kind}s are not done. Open them from the list.`,
  };
}

/**
 * What the due box says after the count (design/OtherTongue-6l7.32, screens 2, 9 and 11). The 10
 * is `MAX_DUE_IN_LESSON`. A test compares them, so this file does not load the scheduler.
 */
export function dueNote(hasNext: boolean, notDone: number): string {
  if (hasNext) return 'Your next lesson starts with up to 10 of them.';
  const how = notDone === 0 ? 'Practice a lesson again' : 'Open or practice a lesson';
  return `Reviews come inside lessons. ${how}, and it starts with up to 10 of them.`;
}

/** The due box of the home screen and of the page "You". With no due item, there is no note. */
export function dueText(due: number, hasNext: boolean, notDone: number) {
  if (due === 0) return { lead: 'No items are due for review.', note: '' };
  return {
    lead: `${plural(due, 'item is', 'items are')} due for review.`,
    note: dueNote(hasNext, notDone),
  };
}
