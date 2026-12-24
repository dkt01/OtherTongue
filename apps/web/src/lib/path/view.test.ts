import { describe, expect, it } from 'vitest';
import type { LessonProgress } from '../events/progress';
import { courseRows } from '../../test/course-fixtures';
import { DRAFT_LESSON as PLAYER_DRAFT_LESSON } from '../player/messages';
import { MAX_DUE_IN_LESSON } from '../srs/scheduler';
import { buildCourse } from './course';
import {
  cardText,
  cardWord,
  DRAFT_LESSON,
  dueNote,
  GOOD_TO_KNOW,
  isNewLearner,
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
  const options = { tab: 'lessons', isNext: true, newLearner: false, progress: undefined } as const;

  it('words the next lesson, also for a new learner and in the place Script', () => {
    expect(cardText(lesson, options)).toEqual({
      lead: 'Next lesson · Unit 1 · Lesson 2 · Script',
      status: undefined,
      openLabel: 'Open next lesson',
    });
    expect(cardText(lesson, { ...options, newLearner: true })).toMatchObject({
      lead: 'Start here · Unit 1 · Lesson 2 · Script',
      openLabel: 'Open lesson 2',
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
      text: '2 lessons are not done. Open them from the path.',
    });
    expect(noNextText('script', 8, 1).text).toBe(
      '1 script lesson is not done. Open it from the path.',
    );
  });
});

describe('isNewLearner', () => {
  const { lessons } = buildCourse(courseRows);

  it('is true while no lesson has progress', () => {
    expect(isNewLearner(lessons, {})).toBe(true);
    // Progress of a lesson that the pack does not have is not progress of this course.
    expect(isNewLearner(lessons, { gone: progress({ lessonId: 'gone' }) })).toBe(true);
  });

  it('is false after a lesson is started, done or reset', () => {
    for (const status of ['in-progress', 'completed', 'not-started'] as const) {
      expect(isNewLearner(lessons, { 'te-lesson-1': progress({ status }) })).toBe(false);
    }
  });

  it('is false for a course with no lesson: that page has its own empty state', () => {
    expect(isNewLearner([], {})).toBe(false);
  });
});

describe('cardWord', () => {
  const [mother, letters] = buildCourse(courseRows).lessons as [
    ReturnType<typeof buildCourse>['lessons'][number],
    ReturnType<typeof buildCourse>['lessons'][number],
  ];
  const both = { romanization: true, english: true };
  const none = { romanization: false, english: false };

  it('is the first new word of the lesson, with its helpers', () => {
    expect(cardWord(mother, 'lessons', both)).toEqual({
      script: 'అమ్మ',
      clusters: 2,
      romanization: 'amma',
      meaning: 'mother',
    });
    expect(cardWord(letters, 'lessons', both)).toMatchObject({ script: 'అ', meaning: 'short a' });
  });

  it('hides each helper line that is off', () => {
    expect(cardWord(mother, 'lessons', { romanization: false, english: true })).toMatchObject({
      romanization: undefined,
      meaning: 'mother',
    });
    expect(cardWord(mother, 'lessons', none)).toEqual({
      script: 'అమ్మ',
      clusters: 2,
      romanization: undefined,
      meaning: undefined,
    });
  });

  it('is the letters of the lesson in the place Script', () => {
    expect(cardWord(letters, 'script', both)).toEqual({
      script: 'అ ఆ',
      // A line breaks between the letters, so the longest word is one letter.
      clusters: 1,
      romanization: 'a, aa',
      meaning: 'short a, long a',
    });
  });

  it('keeps the name of a letter with "English" off', () => {
    expect(cardWord(letters, 'script', none)).toMatchObject({
      romanization: undefined,
      meaning: 'short a, long a',
    });
    expect(cardWord(letters, 'lessons', none)).toMatchObject({ meaning: 'short a' });
  });

  it('is the first word of a script lesson that teaches no letter', () => {
    expect(cardWord({ ...mother, strand: 'script' }, 'script', both)).toMatchObject({
      script: 'అమ్మ',
    });
  });

  it('is not there for a lesson with no new word', () => {
    expect(cardWord({ ...mother, words: [] }, 'lessons', both)).toBeUndefined();
  });
});

describe('the fixed texts of the home page', () => {
  it('has the banner text of the lesson player (ADR-0012)', () => {
    expect(DRAFT_LESSON).toBe(PLAYER_DRAFT_LESSON);
  });

  it('has the 3 facts of "Good to know", each with its own icon', () => {
    expect(GOOD_TO_KNOW.map((fact) => fact.text)).toEqual([
      'Each lesson is open. Start where you want.',
      'Words that you answer come back for review. Your reviews show here.',
      'The app works offline.',
    ]);
    expect(new Set(GOOD_TO_KNOW.map((fact) => fact.icon)).size).toBe(3);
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
