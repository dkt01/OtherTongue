// The change of the streak: rows 50 to 58 and 86 of docs/specs/practice-days.md, section 10, and
// the table of section 5.
import { describe, expect, it } from 'vitest';
import { janDay } from '../../test/practice-fixtures';
import { PLACES, readSeenStreak, seenKey, streakChange } from './streak';

/** "Seen 5 from 3 January" is `from(5, 3)`. */
const from = (count: number, date: number) => ({ count, start: janDay(date) });

describe('streakChange', () => {
  it('row 50: one more day in the same streak is a rise with the old number', () => {
    expect(streakChange(from(5, 3), from(6, 3))).toEqual({ kind: 'rise', from: 5 });
  });

  it('row 51: no seen value and a count of 1 is a start', () => {
    expect(streakChange(null, from(1, 10))).toEqual({ kind: 'start' });
  });

  it('row 52: a count of 1 after a break is a start, with no old number', () => {
    const change = streakChange(from(5, 3), from(1, 10));
    expect(change).toEqual({ kind: 'start' });
    expect(JSON.stringify(change)).not.toContain('5');
  });

  it('row 53: 1 after a break from a seen 1 is a start', () => {
    expect(streakChange(from(1, 3), from(1, 10))).toEqual({ kind: 'start' });
  });

  it('row 54: 2 from another start has no old number', () => {
    expect(streakChange(from(1, 3), from(2, 9))).toEqual({ kind: 'other' });
  });

  it('row 55: a change by more than 1 in the same streak', () => {
    expect(streakChange(from(5, 3), from(7, 3))).toEqual({ kind: 'other' });
  });

  it('row 56: a sync that moves the start, with one more day', () => {
    expect(streakChange(from(3, 8), from(4, 7))).toEqual({ kind: 'other' });
  });

  it('row 57: a lower count of 2 or more shows only the new count', () => {
    expect(streakChange(from(6, 3), from(4, 5))).toEqual({ kind: 'other' });
    expect(streakChange(from(6, 3), from(2, 3))).toEqual({ kind: 'other' });
  });

  it('row 86: the same count with another start is no change, and then a rise', () => {
    expect(streakChange(from(5, 3), from(5, 4))).toEqual({ kind: 'none' });
    // The app saved the new start (store.test.ts has the save).
    expect(streakChange(from(5, 4), from(6, 4))).toEqual({ kind: 'rise', from: 5 });
    // Without the save, the next day is not a rise: no old number from another start.
    expect(streakChange(from(5, 3), from(6, 4))).toEqual({ kind: 'other' });
  });

  it('row 58: no seen value and a count of 2 or more', () => {
    expect(streakChange(null, from(5, 3))).toEqual({ kind: 'other' });
    expect(streakChange(null, from(2, 9))).toEqual({ kind: 'other' });
  });

  it('test 1 of the table: no streak now is no change', () => {
    expect(streakChange(null, null)).toEqual({ kind: 'none' });
    expect(streakChange(from(5, 3), null)).toEqual({ kind: 'none' });
  });

  it('test 2 of the table: the same streak is no change, also with a count of 1', () => {
    expect(streakChange(from(5, 3), from(5, 3))).toEqual({ kind: 'none' });
    expect(streakChange(from(1, 10), from(1, 10))).toEqual({ kind: 'none' });
  });

  it('gives an old number only for a rise, and it is the new count minus 1', () => {
    const starts = [3, 4];
    const streaks = [null, ...[1, 2, 3, 6].flatMap((count) => starts.map((s) => from(count, s)))];
    for (const seen of streaks) {
      for (const now of streaks) {
        const change = streakChange(seen, now);
        if (change.kind !== 'rise') {
          expect(change).not.toHaveProperty('from');
          continue;
        }
        expect(change.from).toBe(now!.count - 1);
        expect(seen!.start).toBe(now!.start);
      }
    }
  });
});

describe('a stored seen streak', () => {
  it('has one key for each place', () => {
    expect(PLACES.map(seenKey)).toEqual(['streakSeen:end', 'streakSeen:bar', 'streakSeen:card']);
  });

  it('reads 2 integers with a count of 1 or more', () => {
    expect(readSeenStreak({ count: 5, start: 20821 })).toEqual({ count: 5, start: 20821 });
    expect(readSeenStreak({ count: 1, start: -3, extra: 'x' })).toEqual({ count: 1, start: -3 });
  });

  it('reads a bad value as no seen streak', () => {
    const bad = [
      undefined,
      null,
      5,
      '5',
      [],
      {},
      { count: 0, start: 20821 },
      { count: -1, start: 20821 },
      { count: 1.5, start: 20821 },
      { count: '5', start: 20821 },
      { count: 5 },
      { count: 5, start: 20821.5 },
      { count: 5, start: '2027-01-03' },
      { count: Infinity, start: 20821 },
      { count: 5, start: NaN },
    ];
    for (const value of bad) expect(readSeenStreak(value), JSON.stringify(value)).toBeNull();
  });
});
