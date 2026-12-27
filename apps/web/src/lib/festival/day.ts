/**
 * The day of a festival (docs/specs/festivals.md section 6, rules 1 and 2). The culture notes use
 * it for the order of their list and for the tag "Today". Bead OtherTongue-cdta.36 adds the rule
 * for the festival of the day to this folder.
 */

/** A date row of a festival in the pack (spec section 4). */
export interface DateRow {
  start: string;
  end: string;
  certainty: string;
}

/** The app ignores a row with another certainty (spec section 5, rule 7). */
const CERTAINTIES = ['fixed', 'official', 'expected'];

const digits = (value: number, length: number) => String(value).padStart(length, '0');

/**
 * The local calendar date of the device, as `YYYY-MM-DD`. Not the UTC date of `toISOString`. The
 * app does not correct a wrong device clock. A test replaces the clock.
 */
export function today(now = new Date()): string {
  return `${digits(now.getFullYear(), 4)}-${digits(now.getMonth() + 1, 2)}-${digits(now.getDate(), 2)}`;
}

/** The rows that the app reads. */
export const knownRows = (dates: readonly DateRow[]): DateRow[] =>
  dates.filter((row) => CERTAINTIES.includes(row.certainty));

/** The row that holds the day: the festival is on. The compare is a string compare. */
export const rowOn = (dates: readonly DateRow[], day: string): DateRow | undefined =>
  knownRows(dates).find((row) => row.start <= day && day <= row.end);
