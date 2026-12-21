import { describe, expect, it } from 'vitest';
import { homePath, isReviewPath, lessonPath, parseHomePath } from './routes';

describe('home addresses', () => {
  it.each([
    ['/', 'lessons', null],
    ['/script', 'script', null],
    ['/script/', 'script', null],
    ['/lessons/te-lesson-1', 'lessons', 'te-lesson-1'],
    ['/script/te-lesson-2', 'script', 'te-lesson-2'],
    ['/progress', 'progress', null],
    ['/progress/', 'progress', null],
    ['/progress/te-lesson-1', 'progress', null],
  ] as const)('reads %s', (path, tab, selected) => {
    expect(parseHomePath(path)).toEqual({ tab, selected });
  });

  it.each(['/nothing', '/lessons/A', '/script/a/b'])('shows the list for %s', (path) => {
    expect(parseHomePath(path)).toEqual({ tab: 'lessons', selected: null });
  });

  it('writes the address that it reads', () => {
    for (const path of [
      '/',
      '/script',
      '/progress',
      '/lessons/te-lesson-1',
      '/script/te-lesson-2',
    ]) {
      expect(homePath(parseHomePath(path))).toBe(path);
    }
  });

  it('writes the address of the player', () => {
    expect(lessonPath('te-lesson-1')).toBe('/lesson/te-lesson-1');
  });
});

describe('the review address', () => {
  it('is /review only, with or without a slash', () => {
    expect(['/review', '/review/'].map(isReviewPath)).toEqual([true, true]);
    expect(['/reviews', '/review/1', '/'].map(isReviewPath)).toEqual([false, false, false]);
  });
});
