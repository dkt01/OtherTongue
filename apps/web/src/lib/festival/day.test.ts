import { afterEach, describe, expect, it, vi } from 'vitest';
import { knownRows, rowOn, today } from './day';
import { hasSkin } from './skins';

const row = (start: string, end: string, certainty = 'fixed') => ({ start, end, certainty });

describe('the day of a festival', () => {
  it('gives the local date, not the UTC date', () => {
    // The parts of a local date. A zone ahead of UTC is in the next day near midnight.
    expect(today(new Date(2027, 0, 5, 0, 10))).toBe('2027-01-05');
    expect(today(new Date(2027, 11, 31, 23, 50))).toBe('2027-12-31');
    expect(today(new Date(987, 2, 9))).toBe('0987-03-09');
    expect(today()).toMatch(/^\d{4}-\d\d-\d\d$/);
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
