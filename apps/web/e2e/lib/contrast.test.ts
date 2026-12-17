import { describe, expect, it } from 'vitest';
import { contrast, parseColor } from './contrast';

describe('contrast', () => {
  it('reads rgb() and rgba()', () => {
    expect(parseColor('rgb(10, 108, 255)')).toEqual([10, 108, 255]);
    expect(parseColor('rgba(0, 0, 0, 0.5)')).toEqual([0, 0, 0]);
    expect(() => parseColor('red')).toThrow();
  });

  it('matches the ratios of keyboard spec section 7.4', () => {
    expect(contrast('rgb(17, 17, 17)', 'rgb(255, 255, 255)')).toBeCloseTo(18.88, 1);
    expect(contrast('rgb(10, 108, 255)', 'rgb(255, 255, 255)')).toBeCloseTo(4.56, 1);
    expect(contrast('rgb(138, 138, 144)', 'rgb(46, 46, 49)')).toBeCloseTo(3.94, 1);
  });
});
