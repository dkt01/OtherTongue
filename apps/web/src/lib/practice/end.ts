/**
 * The day counts of an end: a lesson end or a review end (docs/specs/practice-days.md, sections 4
 * and 5; docs/design-standard/components/learning.md, "Lines at an end"). The caller reads the
 * events one time before the end renders, gives them to the practice store, and then takes the
 * values here. The end does not change after its first render, so these are plain values and not
 * views of the store.
 */
import type { Streak } from './counts';
import type { PracticeStore } from './store.svelte';
import type { StreakChange } from './streak';
import type { PracticeView } from './view';

export interface EndPractice {
  /** The days practiced, for the day line. Null: the end has no day line. */
  days: number | null;
  /** The streak, the second fact of the day line. Null: the day line has one fact. */
  streak: Streak | null;
  /** The goal that the learner reached, for the goal line. Null: the end has no goal line. */
  goal: { answers: number; of: number } | null;
  /** The lesson end shows "Welcome back.". A review end never does. */
  welcomeBack: boolean;
}

/** An end with no data: the read failed, was too late, or the data of the account is not ready. */
export const NO_PRACTICE: EndPractice = Object.freeze({
  days: null,
  streak: null,
  goal: null,
  welcomeBack: false,
});

/** No motion and no announcement. */
export const NO_CHANGE: StreakChange = Object.freeze({ kind: 'none' });

/**
 * The values of an end, from the view of the store after the read of this end. A goal that the
 * learner did not reach gives no goal line.
 */
export function endPractice(view: PracticeView, welcomeBack: boolean): EndPractice {
  return {
    days: view.days,
    streak: view.streak,
    goal: view.goalReached && view.goal ? { answers: view.goal.answers, of: view.goal.of } : null,
    welcomeBack,
  };
}

/**
 * The end is about to render: it shows the streak in the place `end`. This gives the kind of the
 * change for the motion and the announcement, and the store saves the streak as seen (section 5,
 * rule 3). Call it one time, in the task that renders the end, and not for an end that does not
 * show. An end with no streak in view saves nothing. The same is true if a later read changed the
 * streak of the store: this end then shows its own count with no motion.
 */
export function showEndStreak(
  store: Pick<PracticeStore, 'view' | 'showStreak'>,
  practice: EndPractice,
): StreakChange {
  const shown = practice.streak;
  const now = store.view.streak;
  if (!shown || now?.count !== shown.count || now.start !== shown.start) return NO_CHANGE;
  return store.showStreak('end');
}
