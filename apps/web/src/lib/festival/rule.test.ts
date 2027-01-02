// The rule for the day (docs/specs/festivals.md section 14, row "Unit: the rule for the day").
import { afterEach, describe, expect, it, vi } from 'vitest';
import { today } from './day';
import {
  closedKey,
  festivalOfDay,
  festivalsIn,
  liveClosedKeys,
  rowLength,
  type Device,
  type RuleFestival,
} from './rule';

const row = (start: string, end = start, certainty = 'fixed') => ({ start, end, certainty });

const festival = (id: string, dates: RuleFestival['dates'], extra = {}): RuleFestival => ({
  id,
  skin: id,
  list_order: 1,
  decoration: true,
  dates,
  ...extra,
});

const device = (extra: Partial<Device> = {}): Device => ({
  decorations: true,
  hasSkin: (skin) => skin !== undefined && skin !== 'unknown',
  ...extra,
});

const idOn = (festivals: RuleFestival[], day: string, how = device()) =>
  festivalOfDay(festivals, day, how)?.festival.id ?? null;

describe('the rule for the day', () => {
  afterEach(() => {
    vi.useRealTimers();
    vi.unstubAllEnvs();
  });

  const harvest = festival('harvest', [row('2027-01-14', '2027-01-16')]);

  it('gives the festival on each day of its row, and on no day before or after it', () => {
    expect(idOn([harvest], '2027-01-13')).toBeNull();
    expect(idOn([harvest], '2027-01-14')).toBe('harvest');
    expect(idOn([harvest], '2027-01-15')).toBe('harvest');
    expect(idOn([harvest], '2027-01-16')).toBe('harvest');
    expect(idOn([harvest], '2027-01-17')).toBeNull();
    // A row of another year is not on.
    expect(idOn([harvest], '2026-01-15')).toBeNull();
  });

  it('gives the row that holds the day', () => {
    const rows = [row('2026-01-14', '2026-01-16'), row('2027-01-14', '2027-01-16')];
    const found = festivalOfDay([festival('harvest', rows)], '2027-01-15', device());
    expect(found?.row).toEqual(rows[1]);
  });

  // The day of the rule is the local date of the device. Near midnight it is not the UTC date.
  it.each([
    // 00:10 on the first day, in a zone ahead of UTC: the UTC date is the day before the row.
    { zone: 'Asia/Kolkata', minutes: -330, time: '2027-01-13T18:40:00Z', on: true },
    // 00:10 on the day after the row, in the same zone: the UTC date is the last day of the row.
    { zone: 'Asia/Kolkata', minutes: -330, time: '2027-01-16T18:40:00Z', on: false },
    // 23:50 on the last day, in a zone behind UTC: the UTC date is the day after the row.
    { zone: 'America/Los_Angeles', minutes: 480, time: '2027-01-17T07:50:00Z', on: true },
    // 23:50 on the day before the row, in the same zone: the UTC date is the first day of the row.
    { zone: 'America/Los_Angeles', minutes: 480, time: '2027-01-14T07:50:00Z', on: false },
  ])('uses the local date in $zone at $time', ({ zone, minutes, time, on }) => {
    vi.stubEnv('TZ', zone);
    const now = new Date(time);
    // The zone is in use. Without this check, a run that cannot set the zone tests nothing.
    expect(now.getTimezoneOffset()).toBe(minutes);
    expect(idOn([harvest], today(now))).toBe(on ? 'harvest' : null);
    // The UTC date gives the other answer.
    expect(idOn([harvest], now.toISOString().slice(0, 10))).toBe(on ? null : 'harvest');
  });

  it('gives a festival with an expected row on each of its 3 days', () => {
    const moon = festival('moon', [row('2027-03-09', '2027-03-11', 'expected')]);
    expect(idOn([moon], '2027-03-08')).toBeNull();
    for (const day of ['2027-03-09', '2027-03-10', '2027-03-11']) {
      const found = festivalOfDay([moon], day, device());
      expect(found?.festival.id).toBe('moon');
      expect(found?.row.certainty).toBe('expected');
    }
    expect(idOn([moon], '2027-03-12')).toBeNull();
  });

  it('ignores a row with an unknown certainty', () => {
    const later = festival('later', [row('2027-01-14', '2027-01-16', 'computed')]);
    expect(idOn([later], '2027-01-15')).toBeNull();
    // A known row of the same festival still counts.
    later.dates.push(row('2027-02-01'));
    expect(idOn([later], '2027-02-01')).toBe('later');
  });

  it('gives no festival for a skin that the app does not have', () => {
    expect(idOn([festival('newer', harvest.dates, { skin: 'unknown' })], '2027-01-15')).toBeNull();
    expect(idOn([festival('bare', harvest.dates, { skin: undefined })], '2027-01-15')).toBeNull();
    // A festival whose skin the app has still wins on that day.
    const both = [festival('newer', harvest.dates, { skin: 'unknown' }), harvest];
    expect(idOn(both, '2027-01-15')).toBe('harvest');
  });

  it('gives no festival whose decoration the pack does not allow', () => {
    const noteOnly = festival('quiet', harvest.dates, { decoration: false });
    expect(idOn([noteOnly], '2027-01-15')).toBeNull();
  });

  it('gives the day to the festival with the shorter row, and the other days to the other', () => {
    // The example of the spec: a row of 1 day in the middle of an expected row of 3 days.
    const one = festival('one-day', [row('2027-12-25')], { list_order: 7 });
    const three = festival('three-days', [row('2027-12-24', '2027-12-26', 'expected')], {
      list_order: 3,
    });
    for (const festivals of [
      [one, three],
      [three, one],
    ]) {
      expect(idOn(festivals, '2027-12-24')).toBe('three-days');
      expect(idOn(festivals, '2027-12-25')).toBe('one-day');
      expect(idOn(festivals, '2027-12-26')).toBe('three-days');
    }
    // A row of 2 days wins against a row of 3 days.
    const two = festival('two-days', [row('2027-12-25', '2027-12-26')], { list_order: 9 });
    expect(idOn([three, two], '2027-12-26')).toBe('two-days');
    expect(idOn([three, two], '2027-12-24')).toBe('three-days');
  });

  it('gives the day to the lower list order when the rows have the same length', () => {
    const fourth = festival('fourth', [row('2027-10-16', '2027-10-18')], { list_order: 4 });
    const fifth = festival('fifth', [row('2027-10-18', '2027-10-20')], { list_order: 5 });
    for (const festivals of [
      [fourth, fifth],
      [fifth, fourth],
    ]) {
      expect(idOn(festivals, '2027-10-17')).toBe('fourth');
      expect(idOn(festivals, '2027-10-18')).toBe('fourth');
      expect(idOn(festivals, '2027-10-19')).toBe('fifth');
    }
    // A candidate with no place in the list loses to a candidate that has one.
    const bare = festival('bare', fourth.dates, { list_order: undefined });
    expect(idOn([bare, fourth], '2027-10-17')).toBe('fourth');
  });

  it('counts the dates of a row, with its first and its last date', () => {
    expect(rowLength(row('2027-12-25'))).toBe(1);
    expect(rowLength(row('2027-12-31', '2028-01-02'))).toBe(3);
    // The end of February in a leap year.
    expect(rowLength(row('2028-02-28', '2028-03-01'))).toBe(3);
  });

  it('gives no festival with the setting off', () => {
    expect(idOn([harvest], '2027-01-15', device({ decorations: false }))).toBeNull();
  });

  it('gives no festival for a pack with no festival', () => {
    expect(idOn([], '2027-01-15')).toBeNull();
  });

  it('finds the festival rows of a pack', () => {
    const rows = [{ type: 'lexeme', id: 'te-a' }, { type: 'festival', ...harvest }, { id: 'x' }];
    expect(festivalsIn(rows).map((found) => found.id)).toEqual(['harvest']);
    expect(festivalsIn(undefined)).toEqual([]);
  });
});

describe('the keys of a closed notice', () => {
  it('names the festival and the start of the row that is on', () => {
    expect(closedKey('te-fest-harvest', row('2027-01-14', '2027-01-16'))).toBe(
      'te-fest-harvest:2027-01-14',
    );
  });

  it('keeps a key for 7 days after the start of its row, and removes it after that', () => {
    const keys = ['te-fest-harvest:2027-01-14'];
    expect(liveClosedKeys(keys, '2027-01-14')).toEqual(keys);
    expect(liveClosedKeys(keys, '2027-01-21')).toEqual(keys);
    expect(liveClosedKeys(keys, '2027-01-22')).toEqual([]);
    // Across the end of a year.
    expect(liveClosedKeys(['te-fest-new-year:2027-12-31'], '2028-01-07')).toHaveLength(1);
    expect(liveClosedKeys(['te-fest-new-year:2027-12-31'], '2028-01-08')).toEqual([]);
  });

  it('keeps the key of a row that starts after the day', () => {
    // The clock of the device went back. The app does not correct the clock.
    expect(liveClosedKeys(['te-fest-harvest:2027-01-14'], '2027-01-01')).toHaveLength(1);
  });

  it('removes a value that is not a key, and keeps the order of the other keys', () => {
    const keys = ['te-fest-b:2027-01-15', 'no date', 'te-fest-a:2027-01-14', 'te-fest-c:never'];
    expect(liveClosedKeys(keys, '2027-01-16')).toEqual([
      'te-fest-b:2027-01-15',
      'te-fest-a:2027-01-14',
    ]);
  });
});
