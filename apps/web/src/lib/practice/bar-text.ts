/**
 * The 2 numbers of the goal chip and of the goal row of the "Today" card, and the ring of the goal
 * (docs/design-standard/words.md, "Texts of the day counts and the daily goal";
 * docs/design-standard/components/learning.md, "Goal chip"). Pure functions. The words of the
 * counts are in texts.ts.
 */

/** "14 of 20". The count is not limited to the goal: "22 of 20". */
export const goalText = (answers: number, of: number) => `${answers} of ${of}`;

/** The radius of the ring, in a box of 40 x 40. Its line is 10% of the box. */
export const RING_RADIUS = 15;

const RING_LENGTH = 2 * Math.PI * RING_RADIUS;

/**
 * `stroke-dasharray` of the fill of the ring: the count divided by the goal, and the full ring for
 * a count that is the goal or more.
 */
export function ringDash(answers: number, of: number): string {
  const part = of > 0 ? Math.min(Math.max(answers / of, 0), 1) : 0;
  return `${(part * RING_LENGTH).toFixed(1)} ${RING_LENGTH.toFixed(1)}`;
}
