import { describe, expect, it } from 'vitest';
import { moveFor, nextCell, rowsOf, type Cell } from './grid';

const cell = (left: number, top: number, width = 40, band = Math.floor(top / 50)): Cell => ({
  band,
  left,
  right: left + width,
  top,
  bottom: top + 46,
});

// Row 0: two wide keys. Row 1: three keys. Row 2: one key.
const a = cell(0, 0, 100);
const b = cell(105, 0, 100);
const c = cell(0, 50, 60);
const d = cell(65, 50, 60);
const e = cell(130, 50, 60);
const f = cell(0, 100, 200);
const all = [f, e, d, c, b, a];

describe('rowsOf', () => {
  it('groups by position and sorts each row left to right', () => {
    expect(rowsOf(all)).toEqual([[a, b], [c, d, e], [f]]);
  });
});

describe('bands', () => {
  it('orders the rows by block, also when a clipped row overlaps the row under it', () => {
    // The scrolled area has a row at top 200, below the bottom row at top 100.
    const scrolled = cell(0, 200, 40, 1);
    const bottom = cell(0, 100, 40, 2);
    expect(rowsOf([bottom, scrolled])).toEqual([[scrolled], [bottom]]);
    expect(nextCell([bottom, scrolled], scrolled, 'last')).toBe(bottom);
  });
});

describe('nextCell', () => {
  it('moves left and right in a row and stops at the ends', () => {
    expect(nextCell(all, c, 'right')).toBe(d);
    expect(nextCell(all, e, 'right')).toBe(e);
    expect(nextCell(all, d, 'left')).toBe(c);
    expect(nextCell(all, c, 'left')).toBe(c);
  });

  it('moves up and down to the nearest centre and stops at the top and bottom', () => {
    expect(nextCell(all, e, 'up')).toBe(b);
    expect(nextCell(all, c, 'up')).toBe(a);
    expect(nextCell(all, d, 'down')).toBe(f);
    expect(nextCell(all, a, 'up')).toBe(a);
    expect(nextCell(all, f, 'down')).toBe(f);
  });

  it('picks the left key when two keys are equally near', () => {
    // The centres are 50 and 150 above, and 100 below.
    const left = cell(0, 0, 100);
    const right = cell(100, 0, 100);
    const below = cell(50, 50, 100);
    expect(nextCell([left, right, below], below, 'up')).toBe(left);
  });

  it('handles Home, End, Ctrl+Home and Ctrl+End', () => {
    expect(nextCell(all, d, 'row-start')).toBe(c);
    expect(nextCell(all, d, 'row-end')).toBe(e);
    expect(nextCell(all, d, 'first')).toBe(a);
    expect(nextCell(all, d, 'last')).toBe(f);
  });
});

describe('moveFor', () => {
  it('maps the keys, and Home and End with Ctrl', () => {
    expect(moveFor('ArrowUp', false)).toBe('up');
    expect(moveFor('Home', false)).toBe('row-start');
    expect(moveFor('Home', true)).toBe('first');
    expect(moveFor('End', true)).toBe('last');
    expect(moveFor('a', false)).toBeUndefined();
  });
});
