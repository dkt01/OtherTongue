/**
 * Which element shows, from the counts and the settings (docs/specs/practice-days.md, section 3,
 * "When an element shows", and section 6). A pure function: the top bar, the "Today" card and the
 * end screens use it, so they agree.
 */
import type { LearnerSettings } from '../events/types';
import type { PracticeCounts, Streak } from './counts';

export interface PracticeView {
  /** The days practiced, 1 or more. Null: the day count does not show. */
  days: number | null;
  /** The streak, the second fact of the day count. Null: the days show alone, or nothing shows. */
  streak: Streak | null;
  /** The goal chip and the goal row of the "Today" card. `answers` is not limited to `of`. */
  goal: { answers: number; of: Exclude<LearnerSettings['dailyGoal'], 0> } | null;
  /** The goal line at an end: the answers of today are the goal or more. */
  goalReached: boolean;
  /** The "Today" card: 1 or more of its rows shows. */
  card: boolean;
  /**
   * The note "New: days practiced" is due. Only Learn and Script show it. Read this at the start
   * of a page view: the note stays until that page view ends, also after it is stored as seen.
   */
  note: boolean;
}

/**
 * `counts` is null while they are not ready: before the first read, after a failed read and while
 * the data of the account is not ready (section 7, rule 4). Then nothing shows.
 */
export function practiceView(
  counts: PracticeCounts | null,
  settings: LearnerSettings,
  rejectedDayNote = false,
): PracticeView {
  const days = counts && settings.showDayCount && counts.days >= 1 ? counts.days : null;
  const of = settings.dailyGoal;
  const answers = counts?.answersToday ?? 0;
  // A motivation element shows only when its count is 1 or more.
  const goal = of !== 0 && answers >= 1 ? { answers, of } : null;
  return {
    days,
    streak: days === null ? null : counts!.streak,
    goal,
    goalReached: goal !== null && answers >= of,
    card: days !== null || goal !== null,
    note: days !== null && !settings.dayNoteSeen && !rejectedDayNote,
  };
}
