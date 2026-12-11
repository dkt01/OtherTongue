import { describe, expect, it } from 'vitest';
import { fittedSize, WRAP_BELOW_PX } from './fit-word';

describe('fittedSize', () => {
  it('keeps the size of a word that fits', () => {
    expect(fittedSize({ size: 64, box: 320, line: 320, longest: 320 })).toEqual({
      size: 64,
      wrap: false,
    });
  });

  it('makes a long word smaller, so that it stays on one line', () => {
    expect(fittedSize({ size: 64, box: 300, line: 400, longest: 400 })).toEqual({
      size: 48,
      wrap: false,
    });
  });

  it('rounds the size down, so that the word is never wider than the box', () => {
    const { size } = fittedSize({ size: 64, box: 300, line: 437, longest: 437 });
    expect((437 * size) / 64).toBeLessThanOrEqual(300);
  });

  it('never breaks one word, also below the wrap size', () => {
    expect(fittedSize({ size: 64, box: 100, line: 640, longest: 640 })).toEqual({
      size: 10,
      wrap: false,
    });
  });

  it('breaks a phrase at its spaces in place of a very small size', () => {
    expect(fittedSize({ size: 64, box: 300, line: 900, longest: 300 })).toEqual({
      size: WRAP_BELOW_PX,
      wrap: true,
    });
  });

  it('makes a wrapped phrase small enough for its longest word', () => {
    expect(fittedSize({ size: 64, box: 100, line: 900, longest: 400 })).toEqual({
      size: 16,
      wrap: true,
    });
  });

  it('does not make a small size larger when it wraps', () => {
    expect(fittedSize({ size: 24, box: 300, line: 900, longest: 100 })).toEqual({
      size: 24,
      wrap: true,
    });
  });

  it('does nothing before the page has a layout', () => {
    expect(fittedSize({ size: 64, box: 0, line: 400, longest: 400 })).toEqual({
      size: 64,
      wrap: false,
    });
  });
});
