import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { UserEvent } from '../events/types';

const kv = new Map<string, { key: string; value: unknown }>();
let failing = false;
const log = {
  events: vi.fn<() => Promise<UserEvent[]>>(),
  database: vi.fn(async () => {
    if (failing) throw new Error('storage');
    return {
      kv: {
        get: async (key: string) => kv.get(key),
        put: async (row: { key: string; value: unknown }) => void kv.set(row.key, row),
      },
    };
  }),
};
vi.mock('../events/log', () => ({ getEventLog: () => log }));

import { FILTER_KEY, readLearnedIds, readOnlyLearned, writeOnlyLearned } from './learned';

const review = (itemRef: string, grade: string, id: string): UserEvent => ({
  id,
  userId: 'u',
  deviceId: 'd',
  type: 'srs.reviewed',
  v: 1,
  occurredAt: '2026-01-01T10:00:00.000Z',
  payload: {
    itemRef,
    quizType: 'recognition',
    promptFacet: 'script',
    answerFacet: 'gloss',
    grade,
    lessonId: 'te-lesson-1',
  },
});

describe('learned words', () => {
  beforeEach(() => {
    kv.clear();
    failing = false;
    vi.spyOn(console, 'warn').mockImplementation(() => {});
  });

  it('counts a word after any scored answer, and not after a step that only showed it', async () => {
    log.events.mockResolvedValue([
      review('te-amma', 'wrong', '1'),
      review('te-kallu-plural', 'correct', '2'),
      { ...review('te-presented', 'correct', '3'), type: 'lesson.started' },
    ]);
    expect([...(await readLearnedIds())].sort()).toEqual(['te-amma', 'te-kallu-plural']);
  });

  it('keeps the same set after a reset event (progress.md section 6, rule 3)', async () => {
    log.events.mockResolvedValue([
      review('te-amma', 'correct', '1'),
      { ...review('x', 'correct', '2'), type: 'lesson.reset' },
    ]);
    expect([...(await readLearnedIds())]).toEqual(['te-amma']);
  });
});

describe('the filter state', () => {
  beforeEach(() => {
    kv.clear();
    failing = false;
    vi.spyOn(console, 'warn').mockImplementation(() => {});
  });

  it('is on by default, and keeps a saved value', async () => {
    expect(await readOnlyLearned()).toBe(true);
    await writeOnlyLearned(false);
    expect(kv.get(FILTER_KEY)?.value).toBe(false);
    expect(await readOnlyLearned()).toBe(false);
    await writeOnlyLearned(true);
    expect(await readOnlyLearned()).toBe(true);
  });

  it('ignores a value that is not a boolean', async () => {
    kv.set(FILTER_KEY, { key: FILTER_KEY, value: 'off' });
    expect(await readOnlyLearned()).toBe(true);
  });

  it('uses the default and does not reject when the storage fails', async () => {
    failing = true;
    expect(await readOnlyLearned()).toBe(true);
    await expect(writeOnlyLearned(false)).resolves.toBeUndefined();
  });
});
