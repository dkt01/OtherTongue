import { describe, expect, it } from 'vitest';
import { inkArea } from './pixels';

const WHITE = 'rgb(255, 255, 255)';
const BLACK = 'rgb(0, 0, 0)';

describe('inkArea', () => {
  it('counts a pixel of the ink as 1 and a pixel of the ground as 0', () => {
    expect(inkArea({ [WHITE]: 180, [BLACK]: 7 }, WHITE, BLACK)).toBe(7);
    expect(inkArea({ [WHITE]: 180 }, WHITE, BLACK)).toBe(0);
  });

  it('gives an area to a thin glyph that has no pixel of the full color', () => {
    // The "!" of the Settings link on Linux: gray pixels only.
    const counts = { [WHITE]: 180, 'rgb(90, 90, 90)': 6, 'rgb(166, 166, 166)': 4 };
    expect(counts[BLACK as keyof typeof counts]).toBeUndefined();
    expect(inkArea(counts, WHITE, BLACK)).toBeCloseTo((6 * 165 + 4 * 89) / 255, 5);
  });

  it('gives a disc of the ink much more area than a glyph', () => {
    // Without the rule of app.css: a disc with an empty plate in it.
    expect(inkArea({ [BLACK]: 150, [WHITE]: 60 }, WHITE, BLACK)).toBe(150);
  });

  it('measures on the line between 2 colors that are not gray', () => {
    const fill = 'rgb(55, 0, 110)';
    // The middle of the line from the fill to white.
    expect(inkArea({ [fill]: 100, 'rgb(155, 128, 183)': 10 }, fill, WHITE)).toBeCloseTo(5, 1);
    // A color past the ink counts as 1, and a color before the ground counts as 0.
    expect(inkArea({ [BLACK]: 3, [WHITE]: 2 }, 'rgb(200, 200, 200)', 'rgb(100, 100, 100)')).toBe(3);
  });

  it('refuses an ink that has the color of the ground', () => {
    expect(() => inkArea({ [WHITE]: 1 }, WHITE, WHITE)).toThrow(/same color/);
  });
});
