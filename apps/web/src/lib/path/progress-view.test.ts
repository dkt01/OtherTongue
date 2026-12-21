import { flushSync, mount, unmount } from 'svelte';
import { afterEach, describe, expect, it } from 'vitest';
import { courseRows } from '../../test/course-fixtures';
import { rebuildProgress } from '../events/progress';
import type { UserEvent } from '../events/types';
import type { HomeData } from './load';
import { summarize } from './load';
import ProgressPanel from './ProgressPanel.svelte';
import { answerText, doneLine, progressView, reviewLine } from './progress-view';
import { dueText } from './view';
import Tabs from './Tabs.svelte';

let n = 0;
const event = (type: string, payload: object, v = 1) =>
  ({
    id: `e${String(++n).padStart(4, '0')}`,
    type,
    v,
    occurredAt: `2026-01-01T10:00:${String(n % 60).padStart(2, '0')}.000Z`,
    payload,
  }) as unknown as UserEvent;

const review = (
  itemRef: string,
  quizType: string,
  promptFacet: string,
  answerFacet: string,
  grade: string,
) => event('srs.reviewed', { itemRef, quizType, promptFacet, answerFacet, grade, lessonId: 'l1' });

/** The log has a lesson of another pack, a reset lesson and answers of each skill. */
const log = [
  event('lesson.completed', { lessonId: 'te-lesson-1' }),
  event('lesson.completed', { lessonId: 'te-lesson-2' }),
  event('lesson.reset', { lessonId: 'te-lesson-2' }),
  event('lesson.completed', { lessonId: 'te-lesson-4' }),
  event('lesson.completed', { lessonId: 'not-in-this-pack' }),
  event('lesson.started', { lessonId: 'te-lesson-3' }),
  review('te-amma', 'listening', 'audio', 'script', 'correct'),
  review('te-amma', 'listening', 'audio', 'script', 'wrong'),
  review('te-a', 'recognition', 'script', 'gloss', 'hint'),
  review('te-a', 'recall', 'gloss', 'script', 'correct'),
];

const home = summarize(courseRows, log);

describe('progressView', () => {
  const skills = rebuildProgress(log).skills;
  const view = progressView(home.course, home.progress, skills, home.inReview.size);

  it('counts the lessons of the installed pack that are done now', () => {
    // Lesson 2 was reset, and the other pack is not counted.
    expect(view.done).toBe(2);
    expect(view.total).toBe(4);
    expect(view.units.map((u) => [u.number, u.done, u.total])).toEqual([
      [1, 1, 3],
      [2, 1, 1],
    ]);
  });

  it('matches rebuildProgress for the answers by skill', () => {
    expect(view.skills.map((s) => s.name)).toEqual(['Listening', 'Reading script', 'Typed recall']);
    expect(view.skills[0]!.text).toBe(answerText(skills.listening));
    // The listening answers with a script facet also count in Reading script.
    expect(skills.listening).toEqual({ correct: 1, hint: 0, wrong: 1 });
    expect(view.skills[0]!.text).toBe('1 right, 0 with a hint, 1 wrong');
    expect(view.skills[1]!.text).toBe('1 right, 1 with a hint, 1 wrong');
    expect(view.skills[2]!.text).toBe('1 right, 0 with a hint, 0 wrong');
  });

  it('counts the items in review', () => {
    expect(view.inReview).toBe(home.inReview.size);
    expect(view.inReview).toBeGreaterThan(0);
  });

  it('says one lesson and one item in the singular', () => {
    expect(doneLine(1, 4)).toBe('lesson done of 4 in the app now');
    expect(doneLine(0, 4)).toBe('lessons done of 4 in the app now');
    expect(reviewLine(1)).toBe('item in review');
    expect(reviewLine(34)).toBe('items in review');
  });

  it('has the due box words of the home screen', () => {
    expect(dueText(12, true, 3)).toEqual({
      lead: '12 items are due for review.',
      note: 'Your next lesson starts with up to 10 of them.',
    });
    expect(dueText(1, false, 0).lead).toBe('1 item is due for review.');
    expect(dueText(0, true, 3)).toEqual({ lead: 'No items are due for review.', note: '' });
  });
});

let cleanup = () => {};
afterEach(() => cleanup());

function render(component: never, props: Record<string, unknown>) {
  const target = document.body.appendChild(document.createElement('main'));
  const app = mount(component, { target, props });
  flushSync();
  cleanup = () => {
    void unmount(app);
    target.remove();
  };
  return target;
}

describe('ProgressPanel', () => {
  const data = { ...home, due: Promise.resolve(0) } as unknown as HomeData;

  it('leaves the due box out while the count is not known', () => {
    const target = render(ProgressPanel as never, { data, due: null, hasNext: true });
    expect(target.querySelector('.due')).toBeNull();
    expect(target.textContent).not.toContain('due for review');
    expect(target.textContent).toContain('lessons done of 4');
  });

  it('shows counts, the two notes and the units, and no level or duration', () => {
    const target = render(ProgressPanel as never, { data, due: 2, hasNext: true });
    const text = target.textContent!.replace(/\s+/g, ' ');
    expect(text).toContain('2 lessons done of 4 in the app now');
    expect(text).toContain('2 items are due for review.');
    expect(text).toContain('Reading script');
    expect(text).toContain(
      'One answer can count in two rows. Typed recall accepts answers in English letters.',
    );
    expect(text).toContain('Speaking and tracing are practice. The app does not count them.');
    expect(text).toContain('Unit 1. Family 1 of 3 done');
    expect(text).not.toMatch(/level|streak|score|%|minutes|hours/i);
    expect(target.querySelector('.due')).not.toBeNull();
    expect([...target.querySelectorAll('h2')].map((h) => h.textContent)).toEqual([
      'Answers by skill',
      'Lessons by unit',
    ]);
  });
});

describe('Tabs', () => {
  it('has the Progress tab at /progress, and marks it as current', () => {
    const target = render(Tabs as never, { tab: 'progress', onpick: () => {} });
    const links = [...target.querySelectorAll('a')];
    expect(links.map((a) => a.textContent!.trim())).toEqual(['Lessons', 'Script', 'Progress']);
    expect(links[2]!.getAttribute('href')).toBe('/progress');
    expect(links.map((a) => a.getAttribute('aria-current'))).toEqual([null, null, 'page']);
  });
});
