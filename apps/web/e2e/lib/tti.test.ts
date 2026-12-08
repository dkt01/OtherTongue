import { describe, expect, it } from 'vitest';
import { median, timeToInteractive } from './tti';

describe('timeToInteractive', () => {
  const marks = { firstContentfulPaint: 1300, appRendered: 1200, lastLongTaskEnd: 0 };

  it('is the first paint of the app when there is no long task', () => {
    expect(timeToInteractive(marks)).toBe(1300);
  });

  it('waits for the app to render after an earlier paint', () => {
    expect(timeToInteractive({ ...marks, appRendered: 1500 })).toBe(1500);
  });

  it('waits for the last long task', () => {
    expect(timeToInteractive({ ...marks, lastLongTaskEnd: 4000 })).toBe(4000);
  });
});

describe('median', () => {
  it('ignores one slow run', () => {
    expect(median([1400, 9000, 1300, 1500, 1350])).toBe(1400);
  });

  it('takes the mean of the two middle values of an even count', () => {
    expect(median([4, 1, 3, 2])).toBe(2.5);
  });

  it('refuses an empty list, so that no result cannot pass', () => {
    expect(() => median([])).toThrow('No values');
  });
});
