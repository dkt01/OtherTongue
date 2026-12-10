import { describe, expect, it } from 'vitest';
import type { Card } from '../srs/scheduler';
import { courseRows } from '../../test/course-fixtures';
import { buildCourse } from './course';
import { dueCount } from './due';

const card = (itemRef: string): Card => ({
  itemRef,
  box: 1,
  due: 0,
  facets: { prompt: 'gloss', answer: 'script' },
});

const quiz = (target: string, prompt = 'gloss') => ({
  kind: 'quiz',
  quiz: { type: 'recognition', target, prompt, answer: 'script', choices: [] },
});

/** The fixture course, with these steps in lesson 1. */
function setup(steps: object[], change: (row: Record<string, unknown>) => void = () => {}) {
  const rows = courseRows.map((r) => {
    const copy: Record<string, unknown> = { ...r };
    if (r.id === 'te-lesson-1') copy.steps = steps;
    change(copy);
    return copy;
  }) as { id: string }[];
  return { rows, course: buildCourse(rows) };
}

const completed = new Set(['te-lesson-1']);

function count(refs: string[], s: ReturnType<typeof setup>, canPlay = true, done = completed) {
  return dueCount(refs.map(card), s.rows, s.course, done, canPlay);
}

describe('dueCount', () => {
  it('counts a due card that has a source step in a completed lesson', () => {
    expect(count(['te-amma', 'te-akka'], setup([quiz('te-amma'), quiz('te-akka')]))).toBe(2);
  });

  it('does not count a card with no source step', () => {
    const matching = {
      kind: 'quiz',
      quiz: { type: 'matching', pairs: ['te-amma'], left: 'script', right: 'gloss' },
    };
    expect(count(['te-amma'], setup([matching]))).toBe(0);
  });

  it('does not count a step of a lesson that was never completed', () => {
    expect(count(['te-amma'], setup([quiz('te-amma')]), true, new Set())).toBe(0);
  });

  it('does not count a ref that the pack does not have', () => {
    expect(count(['te-gone'], setup([quiz('te-gone')]))).toBe(0);
  });

  it('counts an audio step only if the device can play it', () => {
    const s = setup([quiz('te-amma', 'audio')]);
    expect(count(['te-amma'], s, true)).toBe(1);
    expect(count(['te-amma'], s, false)).toBe(0);
  });

  it('needs a native-verified item in a strict pack, one with no draft lesson', () => {
    const strict = setup([quiz('te-amma')], (row) => {
      if (row.type === 'lesson') row.draft = false;
    });
    expect(count(['te-amma'], strict)).toBe(0);
    const verified = setup([quiz('te-amma')], (row) => {
      if (row.type === 'lesson') row.draft = false;
      if (row.id === 'te-amma') row.verification = 'native-verified';
    });
    expect(count(['te-amma'], verified)).toBe(1);
  });

  it('does not count a retired ref, which the pack keeps as an alias row', () => {
    const { rows, course } = setup([quiz('te-old')]);
    const withAlias = [...rows, { id: 'te-old', type: 'alias', superseded_by: 'te-amma' }];
    expect(count(['te-old'], { rows: withAlias, course })).toBe(0);
  });
});
