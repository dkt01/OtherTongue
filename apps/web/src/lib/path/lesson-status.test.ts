import { describe, expect, it } from 'vitest';
import type { LessonProgress } from '../events/progress';
import { lessonStatus } from './lesson-status';

const progress = (change: Partial<LessonProgress>): LessonProgress => ({
  lessonId: 'te-lesson-1',
  status: 'completed',
  completions: 1,
  everCompleted: true,
  // Noon, so that the local date is the same in every time zone.
  lastActivityAt: '2026-12-03T12:00:00.000Z',
  ...change,
});

describe('lessonStatus', () => {
  it('says how often a lesson was done, and when', () => {
    expect(lessonStatus(progress({}))).toEqual({
      state: 'done',
      word: 'Done',
      facts: '1 time · last activity 3 December',
    });
    expect(lessonStatus(progress({ completions: 2 })).facts).toBe(
      '2 times · last activity 3 December',
    );
  });

  it('has no count for a lesson that is started or reset', () => {
    expect(lessonStatus(progress({ status: 'in-progress', completions: 0 }))).toEqual({
      state: 'started',
      word: 'Started, not finished',
      facts: 'last activity 3 December',
    });
    // A reset keeps the date of the reset: the lesson has an event.
    expect(lessonStatus(progress({ status: 'not-started', completions: 0 }))).toEqual({
      state: 'not-started',
      word: 'Not started',
      facts: 'last activity 3 December',
    });
  });

  it('has only the state for a lesson with no event', () => {
    expect(lessonStatus(undefined)).toEqual({
      state: 'not-started',
      word: 'Not started',
      facts: '',
    });
  });

  it('writes the date in the language of the page', () => {
    expect(lessonStatus(progress({}), 'en-US').facts).toBe('1 time · last activity December 3');
  });
});
