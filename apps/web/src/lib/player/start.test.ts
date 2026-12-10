import { afterEach, describe, expect, it, vi } from 'vitest';
import type { UserEvent } from '../events/types';
import { lesson, records } from '../../test/lesson-fixtures';
import { readActivePack } from '../packs/packs';
import { prepareLesson } from './start';

vi.mock('../packs/packs', () => ({ readActivePack: vi.fn() }));

/** The fixture lesson, and an older lesson that asks `te-kaalu` by sight and `te-kannu` by ear. */
const rows = [
  ...records,
  { type: 'track', id: 'te-track-core', units: ['te-unit-test'] },
  { type: 'unit', id: 'te-unit-test', lessons: ['te-lesson-old', lesson.id] },
  { ...lesson, draft: true },
  {
    type: 'lesson',
    id: 'te-lesson-old',
    strand: 'speech',
    title_en: 'Old',
    new_items: [],
    draft: true,
    steps: [
      {
        kind: 'quiz',
        quiz: { type: 'recall', target: 'te-kaalu', prompt: 'gloss' },
      },
      {
        kind: 'quiz',
        quiz: { type: 'listening', target: 'te-kannu', answer: 'script', choices: ['te-kaalu'] },
      },
    ],
  },
];

function event(id: string, type: string, payload: Record<string, unknown>): UserEvent {
  const base = { userId: 'local', deviceId: 'test', v: 1, occurredAt: '2026-01-01T00:00:00.000Z' };
  return { ...base, id, type, payload };
}

const reviewed = (id: string, itemRef: string) =>
  event(id, 'srs.reviewed', {
    itemRef,
    quizType: 'recall',
    promptFacet: 'gloss',
    answerFacet: 'script',
    grade: 'correct',
    lessonId: 'te-lesson-old',
  });

const events = [
  event('1', 'lesson.completed', { lessonId: 'te-lesson-old' }),
  reviewed('2', 'te-kaalu'),
  reviewed('3', 'te-kannu'),
];

const targets = (reviews: { quiz: { target: string } }[] | undefined) =>
  reviews?.map((r) => r.quiz.target);

afterEach(() => vi.restoreAllMocks());

describe('prepareLesson', () => {
  it('puts the due reviews of the sound state on the lesson', async () => {
    vi.mocked(readActivePack).mockResolvedValue(rows as never);
    const choose = await prepareLesson(lesson.id, async () => events);

    expect(targets(choose({ on: true, voice: true }).dueReviews)).toEqual(['te-kaalu', 'te-kannu']);
    expect(targets(choose({ on: false, voice: true }).dueReviews)).toEqual(['te-kaalu']);
    expect(targets(choose({ on: true, voice: false }).dueReviews)).toEqual(['te-kaalu']);
  });

  it('reads the events once, so a later change does not move the due reviews', async () => {
    vi.mocked(readActivePack).mockResolvedValue(rows as never);
    const stored = [...events];
    const read = vi.fn(async () => [...stored]);
    const choose = await prepareLesson(lesson.id, read);
    const before = choose({ on: true, voice: true }).dueReviews;

    // A sync rejects the completion while the lesson runs.
    stored[0] = { ...stored[0]!, rejected: 'bad' };

    expect(choose({ on: true, voice: true }).dueReviews).toEqual(before);
    expect(read).toHaveBeenCalledTimes(1);
    // The next start chooses again.
    const next = await prepareLesson(lesson.id, read);
    expect(next({ on: true, voice: true }).dueReviews).toEqual([]);
  });

  it('starts the lesson with no due reviews when the events cannot be read', async () => {
    vi.mocked(readActivePack).mockResolvedValue(rows as never);
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});
    const choose = await prepareLesson(lesson.id, async () => {
      throw new Error('no database');
    });

    expect(choose({ on: true, voice: true }).dueReviews).toEqual([]);
    expect(warn).toHaveBeenCalled();
  });
});
