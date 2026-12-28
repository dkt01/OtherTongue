// The texts of the chips of the top bar (docs/design-standard/words.md, "Texts of the day counts
// and the daily goal") and the fill of the ring.
import { describe, expect, it } from 'vitest';
import { daysText, goalText, RING_RADIUS, ringDash } from './bar-text';

describe('daysText', () => {
  it('has the singular for a count of 1', () => {
    expect(daysText(1)).toBe('1 day');
    expect(daysText(2)).toBe('2 days');
    expect(daysText(143)).toBe('143 days');
  });
});

describe('goalText', () => {
  it('does not limit the count to the goal', () => {
    expect(goalText(1, 20)).toBe('1 of 20');
    expect(goalText(14, 20)).toBe('14 of 20');
    expect(goalText(22, 20)).toBe('22 of 20');
  });
});

describe('ringDash', () => {
  const full = 2 * Math.PI * RING_RADIUS;
  /** The length of the fill, then the length of the gap. */
  const dash = (answers: number, of: number) => ringDash(answers, of).split(' ').map(Number);

  it('is the count divided by the goal', () => {
    expect(dash(14, 20)[0]).toBeCloseTo(0.7 * full, 1);
    expect(dash(5, 10)[0]).toBeCloseTo(0.5 * full, 1);
  });

  it('is the full ring for a count that is the goal or more', () => {
    expect(dash(20, 20)[0]).toBeCloseTo(full, 1);
    expect(dash(22, 20)[0]).toBeCloseTo(full, 1);
  });

  it('has a gap of the full ring, so the fill shows one time', () => {
    expect(dash(1, 30)[1]).toBeCloseTo(full, 1);
  });

  it('is empty for a goal of 0', () => {
    expect(dash(3, 0)[0]).toBe(0);
  });
});
