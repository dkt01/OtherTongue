import { describe, expect, it } from 'vitest';
import { pathColumns } from './columns';

// 20rem at 100% text.
const min = 320;

describe('pathColumns', () => {
  it('gives the count of the language skin on a phone, if the path is wide enough', () => {
    expect(pathColumns({ box: 328, min, token: 2, desktop: false })).toBe(2);
    expect(pathColumns({ box: 328, min, token: 1, desktop: false })).toBe(1);
  });

  it('gives 1 column to a path that is too narrow, in each language', () => {
    expect(pathColumns({ box: 288, min, token: 2, desktop: false })).toBe(1);
    expect(pathColumns({ box: 319.9, min, token: 2, desktop: true })).toBe(1);
    expect(pathColumns({ box: 320, min, token: 2, desktop: false })).toBe(2);
  });

  it('gives 1 column at 200% text on a phone, where the least width is twice as large', () => {
    expect(pathColumns({ box: 328, min: 640, token: 2, desktop: false })).toBe(1);
  });

  it('gives 2 columns on desktop in each language', () => {
    expect(pathColumns({ box: 700, min, token: 1, desktop: true })).toBe(2);
    expect(pathColumns({ box: 700, min, token: 2, desktop: true })).toBe(2);
  });

  it('gives 1 column when a value is not there', () => {
    expect(pathColumns({ box: 700, min: NaN, token: 2, desktop: false })).toBe(1);
    expect(pathColumns({ box: 700, min, token: NaN, desktop: false })).toBe(1);
    expect(pathColumns({ box: 0, min, token: 2, desktop: false })).toBe(1);
  });
});
