import { describe, expect, it } from 'vitest';
import { courseRows } from '../../test/course-fixtures';
import { buildCourse } from './course';
import { scriptLetters } from './letters';

describe('buildCourse', () => {
  const course = buildCourse(courseRows);

  it('lists units and lessons in track order, not in row order', () => {
    const course = buildCourse([...courseRows].reverse());
    expect(course.units.map((u) => [u.number, u.id])).toEqual([
      [1, 'te-unit-1'],
      [2, 'te-unit-2'],
    ]);
    expect(course.lessons.map((l) => [l.unitNumber, l.number, l.id])).toEqual([
      [1, 1, 'te-lesson-1'],
      [1, 2, 'te-lesson-2'],
      [1, 3, 'te-lesson-3'],
      [2, 1, 'te-lesson-4'],
    ]);
  });

  it('resolves the new words of a lesson', () => {
    expect(course.lessons[0]!.words).toMatchObject([
      { script: 'అమ్మ', romanization: 'amma', meaning: 'mother', akshara: false },
    ]);
  });

  it('leaves out a word, a lesson and a unit that the pack does not have', () => {
    const rows = courseRows.filter((r) => !['te-akka', 'te-lesson-4'].includes(r.id));
    const course = buildCourse(rows);
    expect(course.units.map((u) => u.id)).toEqual(['te-unit-1']);
    expect(course.lessons[2]!.words).toEqual([]);
  });

  it('counts a lesson with no draft flag as a draft', () => {
    const rows = courseRows.map((r) => {
      const copy: Record<string, unknown> = { ...r };
      delete copy.draft;
      return copy;
    });
    expect(buildCourse(rows).lessons.every((l) => l.draft)).toBe(true);
    expect(course.lessons.map((l) => l.draft)).toEqual([true, true, true, false]);
  });

  it('gives an empty course for a pack with items only', () => {
    expect(buildCourse([{ id: 'te-lex-amma' }])).toEqual({ units: [], lessons: [] });
  });

  it('lists the letters of the script lessons, each once', () => {
    expect(scriptLetters(course).map((l) => l.meaning)).toEqual(['short a', 'long a', 'short i']);
  });
});
