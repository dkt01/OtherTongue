/**
 * The fixed texts of the day counts and the daily goal (docs/design-standard/words.md, "Texts of
 * the day counts and the daily goal"). Each place that shows a count uses these, so the words are
 * the same in the top bar, on the "Today" card and at an end.
 */

/** "12 days practiced". A count of 1 has the singular. */
export const daysPracticed = (days: number) => `${days} ${days === 1 ? 'day' : 'days'} practiced`;

/** The words of the streak. They follow its number: "5 in a row". */
export const IN_A_ROW = 'in a row';

/**
 * The text for a screen reader of the day count, and the text of the status region of an end:
 * "12 days practiced, 5 in a row". With no streak in view: "12 days practiced".
 */
export const dayCountText = (days: number, streak: number | null) =>
  streak === null ? daysPracticed(days) : `${daysPracticed(days)}, ${streak} ${IN_A_ROW}`;

/** The first sentence of the goal line at an end. The least goal is 10, so it has no singular. */
export const answersToday = (answers: number) => `${answers} answers today.`;

/** The second sentence of the goal line at an end. */
export const reachedGoal = (goal: number) => `You reached your goal of ${goal}.`;

/** The text of a lesson end after 7 or more missed days. It names no day and no count. */
export const WELCOME_BACK = 'Welcome back.';
