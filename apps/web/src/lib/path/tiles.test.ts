import { describe, expect, it } from 'vitest';
import type { LessonProgress } from '../events/progress';
import { courseRows } from '../../test/course-fixtures';
import { buildCourse } from './course';
import { tileView, unitStamped, unitView } from './tiles';

const course = buildCourse(courseRows);
const [mother, letters, sister, more] = course.lessons as [
  (typeof course.lessons)[number],
  (typeof course.lessons)[number],
  (typeof course.lessons)[number],
  (typeof course.lessons)[number],
];
const [family, moreLetters] = course.units as [
  (typeof course.units)[number],
  (typeof course.units)[number],
];

const at = (lessonId: string, status: LessonProgress['status']): LessonProgress => ({
  lessonId,
  status,
  completions: status === 'completed' ? 1 : 0,
  everCompleted: status !== 'in-progress',
  lastActivityAt: '2026-12-03T12:00:00.000Z',
});
const both = { romanization: true, english: true };

describe('tileView', () => {
  it('shows the first new word of the lesson, with its helpers', () => {
    const tile = tileView(letters, { progress: undefined, nextId: undefined, visible: both });
    expect(tile.word).toEqual({
      script: 'అ',
      clusters: 1,
      romanization: 'a',
      meaning: 'short a',
    });
    expect(tile.title).toBe('2. First letters');
    expect(tile.strand).toBe('script');
    expect(tile.strandWord).toBe('Script');
  });

  it('gives each state its look and its words', () => {
    const view = (progress: LessonProgress | undefined, nextId?: string) => {
      const { state, stateWord } = tileView(mother, { progress, nextId, visible: both });
      return { state, stateWord };
    };
    expect(view(at(mother.id, 'completed'))).toEqual({ state: 'done', stateWord: 'Done' });
    expect(view(undefined, mother.id)).toEqual({ state: 'next', stateWord: 'Next' });
    expect(view(undefined, sister.id)).toEqual({ state: 'open', stateWord: 'Not started' });
    expect(view(at(mother.id, 'in-progress'))).toEqual({
      state: 'open',
      stateWord: 'Started, not finished',
    });
  });

  it('marks the tile of the lesson that shows beside the path', () => {
    const view = (currentId?: string) =>
      tileView(mother, { progress: undefined, nextId: undefined, currentId, visible: both });
    expect(view(mother.id).current).toBe(true);
    expect(view(sister.id).current).toBe(false);
    expect(view().current).toBe(false);
  });

  it('shows "Next" also on a lesson that the learner started', () => {
    const tile = tileView(mother, {
      progress: at(mother.id, 'in-progress'),
      nextId: mother.id,
      visible: both,
    });
    expect(tile).toMatchObject({ state: 'next', stateWord: 'Next' });
  });

  it('shows a lesson that was reset as not started, and not as "Next"', () => {
    // The "Next" rule never gives a lesson that was completed, so `nextId` is another lesson.
    const tile = tileView(mother, {
      progress: at(mother.id, 'not-started'),
      nextId: sister.id,
      visible: both,
    });
    expect(tile).toMatchObject({ state: 'open', stateWord: 'Not started' });
  });

  it('never shows a done lesson as "Next"', () => {
    const tile = tileView(mother, {
      progress: at(mother.id, 'completed'),
      nextId: mother.id,
      visible: both,
    });
    expect(tile).toMatchObject({ state: 'done', stateWord: 'Done' });
  });

  it('has the tag "Draft" for a draft lesson, in each state', () => {
    expect(mother.draft).toBe(true);
    for (const progress of [undefined, at(mother.id, 'completed')]) {
      expect(tileView(mother, { progress, nextId: mother.id, visible: both }).draft).toBe(true);
    }
    expect(tileView(more, { progress: undefined, nextId: undefined, visible: both }).draft).toBe(
      false,
    );
  });

  it('has no helper that is off', () => {
    const word = (visible: typeof both) =>
      tileView(mother, { progress: undefined, nextId: undefined, visible }).word;
    expect(word({ romanization: false, english: true })).toEqual({
      script: 'అమ్మ',
      clusters: 2,
      romanization: undefined,
      meaning: 'mother',
    });
    expect(word({ romanization: true, english: false })).toMatchObject({
      romanization: 'amma',
      meaning: undefined,
    });
    expect(word({ romanization: false, english: false })).toMatchObject({
      script: 'అమ్మ',
      romanization: undefined,
      meaning: undefined,
    });
  });

  it('counts the clusters of a long word, not its code points', () => {
    const long = { ...mother, words: [{ ...mother.words[0]!, script: 'నమస్కారంనమస్కారం' }] };
    expect([...'నమస్కారంనమస్కారం']).toHaveLength(16);
    expect(
      tileView(long, { progress: undefined, nextId: undefined, visible: both }).word?.clusters,
    ).toBe(8);
  });

  it('shows only the title of a lesson with no new word', () => {
    const review = { ...mother, title: 'Review', words: [] };
    const tile = tileView(review, { progress: undefined, nextId: undefined, visible: both });
    expect(tile.word).toBeUndefined();
    expect(tile.title).toBe('1. Review');
  });
});

describe('unitView', () => {
  const none = new Set<string>();

  it('counts the lessons that are done now', () => {
    const progress = {
      [mother.id]: at(mother.id, 'completed'),
      [letters.id]: at(letters.id, 'in-progress'),
    };
    expect(unitView(family, { progress, completed: new Set([mother.id]) })).toEqual({
      id: 'te-unit-1',
      number: 1,
      title: 'Family',
      done: 1,
      total: 3,
      stamped: false,
      fill: 'accent',
    });
  });

  it('has the stamp when each lesson was completed one time or more', () => {
    const ids = family.lessons.map((lesson) => lesson.id);
    const progress = Object.fromEntries(ids.map((id) => [id, at(id, 'completed')]));
    expect(unitView(family, { progress, completed: new Set(ids.slice(0, 2)) }).stamped).toBe(false);
    expect(unitView(family, { progress, completed: new Set(ids) }).stamped).toBe(true);
  });

  it('keeps the stamp after a lesson reset, and lowers the count', () => {
    const ids = family.lessons.map((lesson) => lesson.id);
    const progress = Object.fromEntries(ids.map((id) => [id, at(id, 'completed')]));
    progress[mother.id] = at(mother.id, 'not-started');
    expect(unitView(family, { progress, completed: new Set(ids) })).toMatchObject({
      done: 2,
      total: 3,
      stamped: true,
    });
  });

  it('gives the stamp for all the lessons of the unit, also when the path shows a part', () => {
    const script = { ...family, lessons: family.lessons.filter((l) => l.strand === 'script') };
    const completed = new Set([letters.id]);
    expect(unitView(script, { progress: {}, completed }).stamped).toBe(true);
    expect(unitView(script, { progress: {}, completed, all: family.lessons })).toMatchObject({
      total: 1,
      stamped: false,
    });
  });

  it('gives the 3 soft fills in the order of the units', () => {
    const fill = (number: number) =>
      unitView({ ...moreLetters, number }, { progress: {}, completed: none }).fill;
    expect([1, 2, 3, 4, 5].map(fill)).toEqual(['accent', 'second', 'deco', 'accent', 'second']);
  });

  it('gives no stamp to a unit with no lesson', () => {
    expect(unitStamped([], none)).toBe(false);
  });
});
