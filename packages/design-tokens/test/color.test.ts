import { describe, expect, test } from 'vitest';

import {
  alpha,
  blend,
  channels,
  hasAlpha,
  hsl,
  isHexColor,
  luminance,
  ratio,
} from '../src/color.ts';

describe('hsl', () => {
  test('gives the primary colors, black, white and a gray', () => {
    expect(hsl(0, 100, 50)).toBe('#FF0000');
    expect(hsl(120, 100, 50)).toBe('#00FF00');
    expect(hsl(240, 100, 50)).toBe('#0000FF');
    expect(hsl(77, 40, 0)).toBe('#000000');
    expect(hsl(77, 40, 100)).toBe('#FFFFFF');
    expect(hsl(200, 0, 50)).toBe('#808080');
  });

  test('a hue of 360 is a hue of 0', () => {
    expect(hsl(360, 82, 47)).toBe(hsl(0, 82, 47));
  });

  test('rounds each channel to the nearest whole number', () => {
    // Step 1 of the light theme for the main hue 338. Red is 255. Green is 255 × 0.972 = 247.86,
    // which goes up to 248 (F8). Blue is 255 × 0.98227 = 250.48, which goes down to 250 (FA).
    expect(hsl(338, 100, 98.6)).toBe('#FFF8FA');
  });
});

describe('ratio', () => {
  test('black on white is 21:1, in each order', () => {
    expect(ratio('#000000', '#FFFFFF')).toBeCloseTo(21, 10);
    expect(ratio('#FFFFFF', '#000000')).toBeCloseTo(21, 10);
  });

  test('a color on the same color is 1:1', () => {
    expect(ratio('#DA165E', '#DA165E')).toBe(1);
  });

  test('uses the luminance of WCAG 2.x', () => {
    expect(luminance('#FFFFFF')).toBeCloseTo(1, 10);
    expect(luminance('#000000')).toBe(0);
    // A known pair: #767676 is the lightest gray with 4.5:1 on white.
    expect(ratio('#767676', '#FFFFFF')).toBeGreaterThan(4.5);
    expect(ratio('#777777', '#FFFFFF')).toBeLessThan(4.5);
  });

  test('refuses a color with an alpha value and a color in another form', () => {
    expect(() => ratio('#0000008C', '#FFFFFF')).toThrow(/not a hex color/);
    expect(() => ratio('#fff', '#FFFFFF')).toThrow(/not a hex color/);
    expect(() => channels('#da165e')).toThrow(/upper case/);
  });
});

describe('alpha and blend', () => {
  test('alpha adds 2 hex digits for p × 255, rounded', () => {
    expect(alpha('#000000', 0.04)).toBe('#0000000A');
    expect(alpha('#DA165E', 0.12)).toBe('#DA165E1F');
    expect(alpha('#DA165E', 0.26)).toBe('#DA165E42');
    expect(alpha('#000000', 0.25)).toBe('#00000040');
    expect(alpha('#000000', 0.3)).toBe('#0000004D');
  });

  test('blend mixes each channel and gives no alpha value', () => {
    expect(blend('#FFFFFF', '#000000', 0)).toBe('#000000');
    expect(blend('#FFFFFF', '#000000', 1)).toBe('#FFFFFF');
    expect(blend('#FFFFFF', '#000000', 0.5)).toBe('#808080');
    expect(blend('#FFFFFF', '#DA165E', 0.09)).toBe('#DD2B6C');
  });

  test('isHexColor accepts 6 or 8 digits in upper case only', () => {
    expect(isHexColor('#0B6B74')).toBe(true);
    expect(isHexColor('#0000008C')).toBe(true);
    expect(isHexColor('#0b6b74')).toBe(false);
    expect(isHexColor('#FFF')).toBe(false);
    expect(isHexColor('Canvas')).toBe(false);
    expect(hasAlpha('#0000008C')).toBe(true);
    expect(hasAlpha('#0B6B74')).toBe(false);
  });
});
