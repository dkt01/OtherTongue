/**
 * The change of the streak since the learner saw it in one place, and the stored form of a seen
 * streak (docs/specs/practice-days.md, sections 5 and 7).
 */
import type { Streak } from './counts';

/** A place that shows the streak: a lesson end or a review end, the top bar, the "Today" card. */
export const PLACES = ['end', 'bar', 'card'] as const;
export type Place = (typeof PLACES)[number];

/** The `kv` key of the last streak that a place showed, in the user database. */
export const seenKey = (place: Place) => `streakSeen:${place}`;

/** Only `rise` gives an old number: the new count minus 1, in the same streak. */
export type StreakChange = { kind: 'none' | 'start' | 'other' } | { kind: 'rise'; from: number };

/**
 * The kind of the change from the streak that a place showed last (`seen`) to the streak now. The
 * first test that matches gives the result (section 5, the table).
 */
export function streakChange(seen: Streak | null, now: Streak | null): StreakChange {
  // 1. No streak shows.
  if (!now) return { kind: 'none' };
  // 2. The number in view does not change. A count of 1 with another start is a new streak.
  if (seen?.count === now.count && (seen.start === now.start || now.count >= 2)) {
    return { kind: 'none' };
  }
  // 3. A first practice day, or the first one after a break: only the 1 comes in.
  if (now.count === 1) return { kind: 'start' };
  // 4. One more day in the same streak.
  if (seen?.start === now.start && now.count === seen.count + 1) {
    return { kind: 'rise', from: seen.count };
  }
  // 5. A change by more than 1, a lower count, another start, or no seen value.
  return { kind: 'other' };
}

/** A stored seen streak: 2 integers, `count` is 1 or more. A bad value is no seen streak. */
export function readSeenStreak(value: unknown): Streak | null {
  if (typeof value !== 'object' || value === null) return null;
  const { count, start } = value as Record<string, unknown>;
  if (!Number.isSafeInteger(count) || !Number.isSafeInteger(start)) return null;
  return (count as number) >= 1 ? { count: count as number, start: start as number } : null;
}
