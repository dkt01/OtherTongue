/**
 * The rule for the day (docs/specs/festivals.md section 6, rules 2 to 4 and 8), and the keys of a
 * closed notice (section 9). Pure functions of the pack rows, the day, the 2 settings and the skin
 * list: no clock, no storage and no page.
 */
import { rowOn, type DateRow } from './day';

/** The fields of a festival row of the pack that the rule reads (spec section 5, rule 1). */
export interface RuleFestival {
  id: string;
  skin?: string;
  list_order?: number;
  decoration: boolean;
  dates: DateRow[];
}

/** The festival of the day, with its date row that holds the day. */
export interface OfDay<T extends RuleFestival> {
  festival: T;
  row: DateRow;
}

export interface Device {
  /** The setting "Show festival decorations". Off: no day has a festival of the day. */
  decorations: boolean;
  /** True if the app has the drawings of the skin. */
  hasSkin: (skin: string | undefined) => boolean;
}

const MS_PER_DAY = 86_400_000;

/** A calendar date as a count of days. The date has no time and no zone, so UTC does the count. */
const dayNumber = (date: string) => Date.parse(`${date}T00:00:00Z`) / MS_PER_DAY;

/** The number of calendar dates of a row, with its first and its last date. */
export const rowLength = (row: DateRow) => dayNumber(row.end) - dayNumber(row.start) + 1;

/**
 * The one festival that decorates the app on `day`, or null. A candidate is on, has its
 * decoration in the pack, and has a skin that the app has. Of 2 candidates, the one with the
 * shorter row wins, then the one with the lower `list_order`.
 */
export function festivalOfDay<T extends RuleFestival>(
  festivals: Iterable<T>,
  day: string,
  device: Device,
): OfDay<T> | null {
  if (!device.decorations) return null;
  let best: OfDay<T> | null = null;
  for (const festival of festivals) {
    if (!festival.decoration || !device.hasSkin(festival.skin)) continue;
    const row = rowOn(festival.dates, day);
    if (!row) continue;
    if (!best) {
      best = { festival, row };
      continue;
    }
    const [length, least] = [rowLength(row), rowLength(best.row)];
    if (length < least || (length === least && order(festival) < order(best.festival)))
      best = { festival, row };
  }
  return best;
}

/** The place in the list of the human. A festival with no place is after each festival with one. */
const order = (festival: RuleFestival) => festival.list_order ?? Infinity;

/** The festival rows among the rows of a pack. */
export const festivalsIn = <T extends RuleFestival>(rows: readonly object[] | undefined): T[] =>
  ((rows ?? []) as (T & { type?: string })[]).filter((row) => row.type === 'festival');

/** The key of a closed notice: the festival and the row that is on (spec section 7, rule 4). */
export const closedKey = (festivalId: string, row: DateRow) => `${festivalId}:${row.start}`;

/** The most days from the start of a row to a day on which its key stays in the list. */
export const CLOSED_DAYS = 7;

/**
 * The keys that stay in the list on `day`: a key goes when its `start` is more than 7 days
 * before the day. A row has 3 days at most, so such a key has no use. A value that is not a key
 * goes too.
 */
export function liveClosedKeys(keys: readonly unknown[], day: string): string[] {
  const oldest = dayNumber(day) - CLOSED_DAYS;
  return keys.filter(
    (key): key is string =>
      typeof key === 'string' && dayNumber(key.slice(key.lastIndexOf(':') + 1)) >= oldest,
  );
}

/**
 * The mark in the address of Settings that the link "Festival settings" of a Home page adds (spec
 * section 7, rule 5). With the mark, the title of the group "Festivals" takes the focus
 * (../settings/FestivalsGroup.svelte). The mark is no part of the rule for the day. It is in this
 * file because the Settings page and the festival chunk (`store.svelte.ts`) both load this file:
 * a file of its own is one more request on a festival day.
 */
export const FESTIVALS_HASH = '#festivals';
