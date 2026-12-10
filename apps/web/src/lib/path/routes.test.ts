import { describe, expect, it } from 'vitest';
import { homePath, lessonPath, parseHomePath } from './routes';

describe('home addresses', () => {
  it.each([
    ['/', 'lessons', null],
    ['/script', 'script', null],
    ['/script/', 'script', null],
    ['/lessons/te-lesson-1', 'lessons', 'te-lesson-1'],
    ['/script/te-lesson-2', 'script', 'te-lesson-2'],
  ] as const)('reads %s', (path, tab, selected) => {
    expect(parseHomePath(path)).toEqual({ tab, selected });
  });

  it.each(['/nothing', '/lessons/A', '/script/a/b'])('shows the list for %s', (path) => {
    expect(parseHomePath(path)).toEqual({ tab: 'lessons', selected: null });
  });

  it('writes the address that it reads', () => {
    for (const path of ['/', '/script', '/lessons/te-lesson-1', '/script/te-lesson-2']) {
      expect(homePath(parseHomePath(path))).toBe(path);
    }
  });

  it('writes the address of the player', () => {
    expect(lessonPath('te-lesson-1')).toBe('/lesson/te-lesson-1');
  });
});
