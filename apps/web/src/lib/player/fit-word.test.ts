import { describe, expect, it } from 'vitest';
import { fittedSize, MIN_PX, WRAP_BELOW_PX } from './fit-word';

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
