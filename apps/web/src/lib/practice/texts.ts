/**
 * The words of the day counts and the daily goal, the text "Welcome back.", and the texts of the
 * group "Motivation" of Settings (docs/design-standard/words.md, "Texts of the day counts and the
 * daily goal").
 *
 * The chips of the top bar (TopChips.svelte), the "Today" card (TodayCard.svelte) and an end
 * (../player/Gains.svelte) take each word of a count from this file. So a word is the same in the
 * 3 places. A change of a word is a change of one line.
 *
 * Not in this file:
 * - the 2 numbers of the goal chip and of the goal row, "14 of 20" (bar-text.ts)
 * - the last line of the card (card-text.ts)
 * - the title "Today" of the card (TodayCard.svelte)
 * - the note "New: days practiced" (DayNote.svelte)
 */

/**
 * "12 days", and "1 day" for a count of 1. The chip and the card show `PRACTICED` after it. An end
 * shows `PRACTICED` after it too, because an end uses `daysPracticed`.
 */
export const daysText = (days: number) => `${days} ${days === 1 ? 'day' : 'days'}`;

/** The word that follows the days: "12 days practiced". */
export const PRACTICED = 'practiced';

/** "12 days practiced". A count of 1 has the singular. */
export const daysPracticed = (days: number) => `${daysText(days)} ${PRACTICED}`;

/** The words of the streak. They follow its number: "5 in a row". */
export const IN_A_ROW = 'in a row';

/**
 * The text for a screen reader of the day count, and the text of the status region of an end:
 * "12 days practiced, 5 in a row". With no streak in view: "12 days practiced".
 */
export const dayCountText = (days: number, streak: number | null) =>
  streak === null ? daysPracticed(days) : `${daysPracticed(days)}, ${streak} ${IN_A_ROW}`;

/** The words of the goal. In the chip and on the card, they follow "14 of 20". */
export const ANSWERS_TODAY = 'answers today';

/** The first sentence of the goal line at an end. The least goal is 10, so it has no singular. */
export const answersToday = (answers: number) => `${answers} ${ANSWERS_TODAY}.`;

/** The second sentence of the goal line at an end. */
export const reachedGoal = (goal: number) => `You reached your goal of ${goal}.`;

/** The text of a lesson end after 7 or more missed days. It names no day and no count. */
export const WELCOME_BACK = 'Welcome back.';

/** The name of the group of Settings that has the 2 controls. */
export const MOTIVATION = 'Motivation';

/** The name of the first control of the group. */
export const DAILY_GOAL = 'Daily goal';

/** The choices of "Daily goal", in the order of the row. `0` is Off. */
export const GOAL_CHOICES = [
  [0, 'Off'],
  [10, '10 answers'],
  [20, '20 answers'],
  [30, '30 answers'],
] as const;

/** The hint of "Daily goal". It names the 3 places, and it says where the value is saved. */
export const DAILY_GOAL_HINT =
  'Counts the answers that you give each day. Nothing happens when you miss the goal. “Off” hides the goal at the top, on the “Today” card on desktop, and at the end of a lesson or a short review. Saved with your progress.';

/** The name of the second control: one control for the days practiced and the days in a row. */
export const SHOW_DAY_COUNT = 'Show the day count';

/** The hint of "Show the day count". It does not say what occurs after a day with no practice. */
export const SHOW_DAY_COUNT_HINT =
  'Counts the days on which you answered 1 item or more, and the days in a row up to today. Turn this off to hide the 2 counts at the top, on the “Today” card on desktop, and after a lesson or a short review. The app sends no reminders. Saved with your progress.';
