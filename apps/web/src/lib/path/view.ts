/** The words that the home screen shows, built from the course and the progress. */
import type { LessonProgress } from '../events/progress';
import type { CourseLesson, Unit } from './course';
import type { Tab } from './routes';
import type { Visible } from './visible';
import { longestWordClusters } from './word-fit';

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

/**
 * A new learner has no progress on a lesson: nothing is started, done or reset. The home page then
 * shows no zero and no empty box (docs/design-standard/patterns/README.md, "The first run").
 */
export function isNewLearner(
  lessons: readonly Pick<CourseLesson, 'id'>[],
  progress: Readonly<Record<string, LessonProgress>>,
): boolean {
  return lessons.length > 0 && !lessons.some((lesson) => progress[lesson.id]);
}

/**
 * The words of a lesson card: the line above the title, the state line and the button
 * (docs/design-standard/components/learning.md, "Next-lesson card", rule 3). `newLearner` is for
 * the place Learn only.
 */
export function cardText(
  lesson: CourseLesson,
  {
    tab,
    isNext,
    newLearner,
    progress,
  }: { tab: Tab; isNext: boolean; newLearner: boolean; progress: LessonProgress | undefined },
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
    lead: kicker(lesson, newLearner ? 'Start here' : 'Next lesson'),
    status: undefined,
    openLabel: newLearner ? `Open lesson ${lesson.number}` : 'Open next lesson',
  };
}

/** The word of the next-lesson card, with the helper lines that show. */
export interface CardWord {
  /** Text in the script of the language. Show it with its `lang`. */
  script: string;
  /** The count of clusters of its longest word, for the fit rule. */
  clusters: number;
  romanization?: string;
  meaning?: string;
}

/**
 * The first new word of the lesson. In the place Script, the letters of the lesson
 * (docs/design-standard/skins/telugu.md, "Script page"). The name of a letter is not a meaning: it
 * shows also with "English" off, because without it a learner cannot tell a long vowel from a
 * short one. A lesson with no new word has no word on its card.
 */
export function cardWord(lesson: CourseLesson, tab: Tab, visible: Visible): CardWord | undefined {
  const letters = tab === 'script' ? lesson.words.filter((word) => word.akshara) : [];
  const words = letters.length > 0 ? letters : lesson.words.slice(0, 1);
  if (words.length === 0) return undefined;
  const list = (parts: string[]) => parts.filter(Boolean).join(', ') || undefined;
  const script = words.map((word) => word.script).join(' ');
  return {
    script,
    clusters: longestWordClusters(script),
    romanization: visible.romanization ? list(words.map((word) => word.romanization)) : undefined,
    meaning: list(
      words.filter((word) => word.akshara || visible.english).map((word) => word.meaning),
    ),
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
        ? `1 ${kind} is not done. Open it from the path.`
        : `${notDone} ${kind}s are not done. Open them from the path.`,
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

/**
 * The banner of a draft lesson on its card of the home page. ADR-0012 section 5 owns the text. A
 * test compares it with the text of the lesson player, so this file does not load the player.
 */
export const DRAFT_LESSON = 'Draft lesson, not yet checked by a native speaker';

/** The card "Good to know" of a new learner on desktop ("The first run", rule 7). */
export const GOOD_TO_KNOW = [
  { icon: 'path', text: 'Each lesson is open. Start where you want.' },
  { icon: 'review', text: 'Words that you answer come back for review. Your reviews show here.' },
  { icon: 'offline', text: 'The app works offline.' },
] as const;
