import { afterEach, describe, expect, it, vi } from 'vitest';
import { knownRows, rowOn, today } from './day';
import { hasSkin } from './skins';

const row = (start: string, end: string, certainty = 'fixed') => ({ start, end, certainty });

describe('the day of a festival', () => {
  afterEach(() => {
    vi.useRealTimers();
    vi.unstubAllEnvs();
  });

  it('gives the parts of a local date, with 4 digits for the year', () => {
    expect(today(new Date(2027, 0, 5, 0, 10))).toBe('2027-01-05');
    expect(today(new Date(2027, 11, 31, 23, 50))).toBe('2027-12-31');
    expect(today(new Date(987, 2, 9))).toBe('0987-03-09');
    expect(today()).toMatch(/^\d{4}-\d\d-\d\d$/);
  });

  // Near midnight, the local date is not the UTC date. The test sets the zone, so it also fails
  // for a UTC date on a computer whose zone is UTC (CI).
  it.each([
    // 00:10 in a zone that is 5 hours 30 minutes ahead of UTC: the UTC date is the day before.
    { zone: 'Asia/Kolkata', minutes: -330, time: '2027-01-14T18:40:00Z', local: '2027-01-15' },
    // 23:50 in a zone that is 8 hours behind UTC: the UTC date is the next day.
    {
      zone: 'America/Los_Angeles',
      minutes: 480,
      time: '2027-01-16T07:50:00Z',
      local: '2027-01-15',
    },
  ])('gives the local date in $zone, not the UTC date', ({ zone, minutes, time, local }) => {
    vi.stubEnv('TZ', zone);
    const now = new Date(time);
    // The zone is in use. Without this check, a run that cannot set the zone tests nothing.
    expect(now.getTimezoneOffset()).toBe(minutes);
    expect(now.toISOString().slice(0, 10)).not.toBe(local);
    expect(today(now)).toBe(local);
    // The date of the clock of the device.
    vi.useFakeTimers({ now });
    expect(today()).toBe(local);
  });

  it('finds the row of a day: the first day, a day in the row and the last day', () => {
    const dates = [row('2027-01-14', '2027-01-16'), row('2028-01-15', '2028-01-15', 'official')];
    expect(rowOn(dates, '2027-01-13')).toBeUndefined();
    expect(rowOn(dates, '2027-01-14')).toBe(dates[0]);
    expect(rowOn(dates, '2027-01-15')).toBe(dates[0]);
    expect(rowOn(dates, '2027-01-16')).toBe(dates[0]);
    expect(rowOn(dates, '2027-01-17')).toBeUndefined();
    expect(rowOn(dates, '2028-01-15')).toBe(dates[1]);
    expect(rowOn([], '2027-01-14')).toBeUndefined();
  });

  it('reads an expected row, and ignores a row with an unknown certainty', () => {
    const expected = row('2027-03-01', '2027-03-01', 'expected');
    const unknown = row('2027-03-01', '2027-03-01', 'a-later-kind');
    expect(knownRows([unknown, expected])).toEqual([expected]);
    expect(rowOn([unknown, expected], '2027-03-01')).toBe(expected);
    expect(rowOn([unknown], '2027-03-01')).toBeUndefined();
  });
});

describe('the skins of the app', () => {
  afterEach(() => {
    vi.unstubAllEnvs();
    localStorage.clear();
  });

  it('has no skin in this build, also with the list of a test', () => {
    localStorage.setItem('otE2eSkins', '["sankranti"]');
    expect(hasSkin('te', 'sankranti')).toBe(false);
    expect(hasSkin('te', undefined)).toBe(false);
    expect(hasSkin('te', '')).toBe(false);
  });

  it('reads the list of a test in the test build only', () => {
    vi.stubEnv('MODE', 'e2e');
    expect(hasSkin('te', 'sankranti')).toBe(false);
    localStorage.setItem('otE2eSkins', '["sankranti"]');
    expect(hasSkin('te', 'sankranti')).toBe(true);
    expect(hasSkin('te', 'ugadi')).toBe(false);
    expect(hasSkin('te', undefined)).toBe(false);
    for (const bad of ['{', '"sankranti"', 'null']) {
      localStorage.setItem('otE2eSkins', bad);
      expect(hasSkin('te', 'sankranti')).toBe(false);
    }
  });
});
