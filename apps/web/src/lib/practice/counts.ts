/**
 * Days practiced, the streak, the answers of today and "Welcome back."
 * (docs/specs/practice-days.md, sections 2 to 4). Each function is a pure function of the events,
 * the clock and the day function. Nothing here reads `Progress`, the content pack or a database.
 * Import this module from a lazy chunk only (section 8, rule 5).
 */
import { readLessonId } from '../events/payload';
import { compareReplayKeys, parseOccurredAt, uniqueEvents } from '../events/progress';
import type { UserEvent } from '../events/types';
import { readSrsPayload } from '../srs/payload';

/** Days since 1970-01-01 of the calendar date in the zone of the device (section 2). */
export type DayNumber = number;

/** `count` is 1 or more. `start` is the first practice day of the streak. */
export interface Streak {
  count: number;
  start: DayNumber;
}

export interface PracticeCounts {
  /** The number of practice days. */
  days: number;
  /** Null: no streak shows. */
  streak: Streak | null;
  /** The counted `srs.reviewed` events of today, with any grade. */
  answersToday: number;
}

export type DayOf = (ms: number) => DayNumber;

const DAY_MS = 86_400_000;

/** A gap is 2 practice days next to each other with this difference or more: 7 missed days. */
const GAP_DAYS = 8;

/**
 * The day of a time, in the zone that the browser gives now. The local getters apply the clock
 * change (DST) that was valid at that time. No `Intl.DateTimeFormat`: this runs for each event.
 */
export function localDay(ms: number): DayNumber {
  const date = new Date(ms);
  return Date.UTC(date.getFullYear(), date.getMonth(), date.getDate()) / DAY_MS;
}

/** A type, version and payload that can make a practice day (section 2, rule 4). */
function isPractice(event: UserEvent): boolean {
  // `readSrsPayload` accepts v1 and v2 only.
  if (event.type === 'srs.reviewed') return readSrsPayload(event.payload, event.v) !== null;
  return event.type === 'lesson.completed' && event.v === 1 && readLessonId(event.payload) !== null;
}

interface Counted {
  event: UserEvent;
  time: number;
  day: DayNumber;
}

/**
 * The counted events: no rejected event, no bad time, no bad payload, one for each ID by the rule
 * of `rebuildProgress`, and no event of a day after `today`.
 */
function countedEvents(events: Iterable<UserEvent>, today: DayNumber, dayOf: DayOf): Counted[] {
  const counted: Counted[] = [];
  for (const event of uniqueEvents(events)) {
    if (!isPractice(event)) continue;
    const time = parseOccurredAt(event.occurredAt);
    const day = dayOf(time);
    if (day <= today) counted.push({ event, time, day });
  }
  return counted;
}

/** The streak that ends on today, or on yesterday if today is no practice day. */
function streakOf(days: ReadonlySet<DayNumber>, today: DayNumber): Streak | null {
  const end = days.has(today) ? today : today - 1;
  if (!days.has(end)) return null;
  let start = end;
  while (days.has(start - 1)) start--;
  return { count: end - start + 1, start };
}

/**
 * The counts at the time `now` (section 3). The caller reads the device clock one time, after it
 * read the events. The result has no stored zone: each call converts all times again.
 */
export function practiceCounts(
  events: Iterable<UserEvent>,
  now: number,
  dayOf: DayOf = localDay,
): PracticeCounts {
  const today = dayOf(now);
  const days = new Set<DayNumber>();
  let answersToday = 0;
  for (const { event, day } of countedEvents(events, today, dayOf)) {
    days.add(day);
    if (day === today && event.type === 'srs.reviewed') answersToday++;
  }
  return { days: days.size, streak: streakOf(days, today), answersToday };
}

/**
 * True if the lesson end of the run shows "Welcome back." (section 4). `completedId` is the ID of
 * the `lesson.completed` event of the run. Only the counted events up to and including that event
 * count, in `(occurredAt, id)` order. The text shows at the first lesson end after the latest gap
 * of 7 or more missed days. A log without that event gives `false`.
 */
export function welcomeBack(
  events: Iterable<UserEvent>,
  completedId: string,
  now: number,
  dayOf: DayOf = localDay,
): boolean {
  const counted = countedEvents(events, dayOf(now), dayOf);
  const done = counted.find(
    ({ event }) => event.id === completedId && event.type === 'lesson.completed',
  );
  if (!done) return false;
  const upTo = counted.filter(
    (other) => compareReplayKeys(other.time, other.event.id, done.time, done.event.id) <= 0,
  );
  const days = [...new Set(upTo.map((other) => other.day))].sort((a, b) => a - b);
  // The day after the latest gap.
  let back: DayNumber | null = null;
  for (let i = 1; i < days.length; i++) {
    if (days[i]! - days[i - 1]! >= GAP_DAYS) back = days[i]!;
  }
  if (back === null) return false;
  const after = back;
  return !upTo.some(
    (other) => other !== done && other.event.type === 'lesson.completed' && other.day >= after,
  );
}
