/**
 * The facts of the last line of the "Today" card: "44 items in review · 21 of 127 lessons done"
 * (docs/design-standard/words.md, "Texts of the day counts and the daily goal";
 * docs/design-standard/components/learning.md, '"Today" card'). A pure function.
 */
import { reviewLine } from '../path/progress-view';

/**
 * The facts in their order. A fact is not in the line for a count of 0: a motivation element
 * shows only when its count is 1 or more (docs/design-standard/patterns/motivation.md, rule 3).
 * So the list can be empty, and the card then has no last line.
 *
 * - `inReview`: the items that have a review state.
 * - `done` and `total`: the lessons of the installed pack that are done now, and all its lessons.
 */
export function lastFacts(inReview: number, done: number, total: number): string[] {
  const facts: string[] = [];
  if (inReview >= 1) facts.push(`${inReview} ${reviewLine(inReview)}`);
  if (done >= 1) facts.push(`${done} of ${total} ${total === 1 ? 'lesson' : 'lessons'} done`);
  return facts;
}
