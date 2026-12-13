import { describe, expect, it } from 'vitest';
import type { LessonProgress } from '../events/progress';
import { courseRows } from '../../test/course-fixtures';
import { MAX_DUE_IN_LESSON } from '../srs/scheduler';
import { buildCourse } from './course';
import {
  cardText,
  dueNote,
  kicker,
  lessonsInTab,
  noNextText,
  plural,
  statusLine,
  unitsInTab,
} from './view';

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

describe('the lessons of a tab', () => {
  const course = buildCourse(courseRows);

  it('has every lesson on "Lessons", and the script lessons on "Script"', () => {
    expect(lessonsInTab(course.lessons, 'lessons')).toEqual(course.lessons);
    expect(lessonsInTab(course.lessons, 'script').map((l) => l.id)).toEqual([
      'te-lesson-2',
      'te-lesson-4',
    ]);
  });

  it('leaves out a unit with no lesson in the tab', () => {
    const speechOnly = { ...course.units[1]!, lessons: [course.lessons[0]!] };
    expect(unitsInTab([course.units[0]!, speechOnly], 'script')).toMatchObject([
      { id: 'te-unit-1', lessons: [{ id: 'te-lesson-2' }] },
    ]);
  });
});

describe('cardText', () => {
  const lesson = buildCourse(courseRows).lessons[1]!;
  const options = { tab: 'lessons', isNext: true, firstRun: false, progress: undefined } as const;

  it('words the next lesson, also on the first run and on the Script tab', () => {
    expect(cardText(lesson, options)).toEqual({
      lead: 'Next lesson · Unit 1 · Lesson 2 · Script',
      status: undefined,
      openLabel: 'Open next lesson',
    });
    expect(cardText(lesson, { ...options, firstRun: true })).toMatchObject({
      lead: 'First lesson · Unit 1 · Lesson 2 · Script',
      openLabel: 'Start lesson 2',
    });
    expect(cardText(lesson, { ...options, tab: 'script' })).toMatchObject({
      lead: 'Next script lesson · Unit 1 · Lesson 2',
      openLabel: 'Open script lesson',
    });
  });

  it('gives the state of a lesson that is not "Next"', () => {
    expect(cardText(lesson, { ...options, isNext: false })).toEqual({
      lead: 'Unit 1 · Lesson 2 · Script',
      status: 'Not started',
      openLabel: 'Open lesson',
    });
  });
});

describe('noNextText', () => {
  it('says that every lesson is done, for many and for one', () => {
    expect(noNextText('script', 8, 0)).toEqual({
      heading: 'All script lessons done',
      text: 'You did all 8 script lessons that are in the app now.',
    });
    expect(noNextText('lessons', 1, 0).text).toBe('You did the 1 lesson that is in the app now.');
  });

  it('says how many are not done, for many and for one', () => {
    expect(noNextText('lessons', 8, 2)).toEqual({
      heading: 'No next lesson',
      text: '2 lessons are not done. Open them from the list.',
    });
    expect(noNextText('script', 8, 1).text).toBe(
      '1 script lesson is not done. Open it from the list.',
    );
  });
});

describe('dueNote', () => {
  it('says how many reviews the next lesson starts with', () => {
    expect(dueNote(true, 3)).toBe('Your next lesson starts with up to 10 of them.');
  });

  it('does not name a next lesson when there is none', () => {
    expect(dueNote(false, 0)).toBe(
      'Reviews come inside lessons. Practice a lesson again, and it starts with up to 10 of them.',
    );
    expect(dueNote(false, 2)).toBe(
      'Reviews come inside lessons. Open or practice a lesson, and it starts with up to 10 of them.',
    );
  });

  it('gives the number that a lesson takes', () => {
    for (const note of [dueNote(true, 1), dueNote(false, 0), dueNote(false, 1)]) {
      expect(note).toContain(`up to ${MAX_DUE_IN_LESSON} of them`);
    }
  });
});
