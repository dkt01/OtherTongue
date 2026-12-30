/**
 * Events and zones for the tests of docs/specs/practice-days.md, section 10. Test data only. The
 * times are UTC, and the dates are in January 2027 if a test does not say otherwise.
 */
import type { DayOf } from '../lib/practice/counts';
import type { UserEvent } from '../lib/events/types';

const DAY_MS = 86_400_000;
const MINUTE_MS = 60_000;

/** A zone with one fixed offset, in minutes east of UTC. */
const zone =
  (minutesEast: number): DayOf =>
  (ms) =>
    Math.floor((ms + minutesEast * MINUTE_MS) / DAY_MS);

export const UTC = zone(0);
/** K: `Asia/Kolkata`, UTC+5:30. */
export const K = zone(330);
/** N: `America/New_York` in January, UTC-5. */
export const N = zone(-300);

/** A time in January 2027, UTC. */
export const jan = (date: number, hour = 12, minute = 0) => Date.UTC(2027, 0, date, hour, minute);

/** The day number of a date in January 2027. */
export const janDay = (date: number) => Date.UTC(2027, 0, date) / DAY_MS;

/** "Today is 2027-01-10." */
export const NOW = jan(10, 18);

let next = 0;

export function event(
  type: string,
  time: number,
  payload: Record<string, unknown>,
  over: Partial<UserEvent> = {},
): UserEvent {
  return {
    id: `01900000-0000-7000-8000-${String(next++).padStart(12, '0')}`,
    userId: 'u1',
    deviceId: 'd1',
    type,
    v: 1,
    occurredAt: new Date(time).toISOString(),
    payload,
    ...over,
  };
}

/** "Practice on a day": one `lesson.completed` event. */
export const lesson = (time: number, over: Partial<UserEvent> = {}) =>
  event('lesson.completed', time, { lessonId: 'lesson-1' }, over);

/** One answer: an `srs.reviewed` event. */
export const answer = (time: number, grade = 'correct', over: Partial<UserEvent> = {}) =>
  event(
    'srs.reviewed',
    time,
    {
      itemRef: 'item-1',
      quizType: 'recognition',
      promptFacet: 'script',
      answerFacet: 'gloss',
      grade,
      lessonId: 'lesson-1',
    },
    over,
  );

/** `count` answers of one day, one minute apart from `time`. */
export const answers = (count: number, time: number) =>
  Array.from({ length: count }, (_, i) => answer(time + i * MINUTE_MS));

export const setting = (time: number, payload: Record<string, unknown>) =>
  event('setting.changed', time, payload);
