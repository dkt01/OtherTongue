import { describe, expect, it, vi } from 'vitest';
import { fittedSize, MIN_PX, sizeInside, WRAP_BELOW_PX } from './fit-word';

describe('fittedSize', () => {
  const fits = (size: number) => ({ size, wrap: false, scroll: false });

  it('keeps the size of a word that fits', () => {
    expect(fittedSize({ size: 64, box: 320, line: 320, longest: 320 })).toEqual(fits(64));
  });

  it('makes a long word smaller, so that it stays on one line', () => {
    expect(fittedSize({ size: 64, box: 300, line: 400, longest: 400 })).toEqual(fits(48));
  });

  it('rounds the size down, so that the word is never wider than the box', () => {
    const { size } = fittedSize({ size: 64, box: 300, line: 437, longest: 437 });
    expect((437 * size) / 64).toBeLessThanOrEqual(300);
  });

  it('never breaks one word, also below the wrap size', () => {
    expect(fittedSize({ size: 64, box: 100, line: 256, longest: 256 })).toEqual(fits(25));
  });

  it('stops at the smallest size, and then the word scrolls on one line', () => {
    expect(fittedSize({ size: 64, box: 100, line: 640, longest: 640 })).toEqual({
      size: MIN_PX,
      wrap: false,
      scroll: true,
    });
  });

  it('breaks a phrase at its spaces in place of a very small size', () => {
    expect(fittedSize({ size: 64, box: 300, line: 900, longest: 300 })).toEqual({
      size: WRAP_BELOW_PX,
      wrap: true,
      scroll: false,
    });
  });

  it('makes a wrapped phrase small enough for its longest word', () => {
    expect(fittedSize({ size: 64, box: 100, line: 900, longest: 256 })).toEqual({
      size: 25,
      wrap: true,
      scroll: false,
    });
  });

  it('keeps the smallest size for a phrase with a very long word', () => {
    expect(fittedSize({ size: 64, box: 100, line: 900, longest: 400 })).toEqual({
      size: MIN_PX,
      wrap: true,
      scroll: true,
    });
  });

  it('does not make a small size larger when it wraps', () => {
    expect(fittedSize({ size: 24, box: 300, line: 900, longest: 100 })).toEqual({
      size: 24,
      wrap: true,
      scroll: false,
    });
  });

  it('does not make a size below the minimum larger', () => {
    expect(fittedSize({ size: 16, box: 100, line: 200, longest: 200 })).toEqual({
      size: 16,
      wrap: false,
      scroll: true,
    });
  });

  it('does nothing before the page has a layout', () => {
    expect(fittedSize({ size: 64, box: 0, line: 400, longest: 400 })).toEqual(fits(64));
  });
});

describe('sizeInside', () => {
  it('keeps a size at which the text fits, with one measurement', () => {
    const widthAt = vi.fn(() => 539);
    expect(sizeInside(62.1, 540, MIN_PX, widthAt)).toEqual({ size: 62.1, scroll: false });
    expect(widthAt).toHaveBeenCalledTimes(1);
  });

  // Chromium on Linux, a word of 556 px at 64 px in a box of 540 px: 62.1 px gives 542 px.
  it('makes the text smaller when it is wider than the estimate', () => {
    const widths: Record<number, number> = { 62.1: 542, 61.8: 539 };
    expect(sizeInside(62.1, 540, MIN_PX, (size) => widths[size]!)).toEqual({
      size: 61.8,
      scroll: false,
    });
  });

  it('goes down again while the text is too wide', () => {
    // The width does not go down with each smaller size: 62.1, 59.8 and 57.6 px are too wide.
    const widthAt = vi.fn((size: number) => (size > 57 ? 560 : 530));
    expect(sizeInside(62.1, 540, MIN_PX, widthAt)).toEqual({ size: 55.5, scroll: false });
    expect(widthAt).toHaveBeenCalledTimes(4);
  });

  it('stops at the smallest size, and then the text scrolls', () => {
    expect(sizeInside(20.3, 100, MIN_PX, () => 200)).toEqual({ size: MIN_PX, scroll: true });
  });

  it('does not make a size at or below the smallest size smaller', () => {
    expect(sizeInside(16, 100, 16, () => 101)).toEqual({ size: 16, scroll: true });
  });

  it('stops after some measurements', () => {
    const widthAt = vi.fn(() => 101);
    expect(sizeInside(64, 100, MIN_PX, widthAt).scroll).toBe(true);
    expect(widthAt.mock.calls.length).toBeLessThanOrEqual(5);
  });
});
