import { describe, expect, it } from 'vitest';
import type { LessonProgress } from '../events/progress';
import { courseRows } from '../../test/course-fixtures';
import { buildCourse } from './course';
import { homePath, parseHomePath } from './routes';
import { kicker, plural, statusLine } from './view';

const progress = (change: Partial<LessonProgress>): LessonProgress => ({
  lessonId: 'te-lesson-1',
  status: 'completed',
  completions: 1,
  everCompleted: true,
  // Noon, so that the local date is the same in every time zone.
  lastActivityAt: '2026-12-03T12:00:00.000Z',
  ...change,
});

describe('statusLine', () => {
  it('says how often a lesson was done, and when', () => {
    expect(statusLine(progress({}))).toBe('Done · 1 time · last activity 3 December');
    expect(statusLine(progress({ completions: 2 }))).toBe(
      'Done · 2 times · last activity 3 December',
    );
  });

  it('handles a lesson that is started, reset or new', () => {
    expect(statusLine(progress({ status: 'in-progress' }))).toBe(
      'Started, not finished · last activity 3 December',
    );
    expect(statusLine(progress({ status: 'not-started' }))).toBe(
      'Not started · last activity 3 December',
    );
    expect(statusLine(undefined)).toBe('Not started');
  });
});

describe('kicker and plural', () => {
  const lesson = buildCourse(courseRows).lessons[1]!;

  it('names the place of a lesson', () => {
    expect(kicker(lesson, 'Next lesson')).toBe('Next lesson · Unit 1 · Lesson 2 · Script');
    expect(kicker(lesson, undefined, false)).toBe('Unit 1 · Lesson 2');
  });

  it('uses the singular for one', () => {
    expect(plural(1, 'lesson')).toBe('1 lesson');
    expect(plural(2, 'item is', 'items are')).toBe('2 items are');
  });
});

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
});
