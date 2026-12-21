import { describe, expect, it, vi } from 'vitest';
import type { LessonProgress } from '../events/progress';
import { canRedo, resetDoneText, resetLesson } from './redo';

const progress = (status: LessonProgress['status']) => ({ status }) as LessonProgress;

describe('redo', () => {
  it('offers the actions on a done lesson only', () => {
    expect(canRedo(progress('completed'))).toBe(true);
    expect(canRedo(progress('in-progress'))).toBe(false);
    expect(canRedo(progress('not-started'))).toBe(false);
    expect(canRedo(undefined)).toBe(false);
  });

  it('appends one lesson.reset with the lesson id', async () => {
    const appendEvent = vi.fn().mockResolvedValue({});
    await resetLesson({ appendEvent }, 'te-lesson-3');
    expect(appendEvent).toHaveBeenCalledExactlyOnceWith({
      type: 'lesson.reset',
      payload: { lessonId: 'te-lesson-3' },
    });
  });

  it('passes on a storage failure', async () => {
    const appendEvent = vi.fn().mockRejectedValue(new Error('full'));
    await expect(resetLesson({ appendEvent }, 'x')).rejects.toThrow('full');
  });

  it('names the lesson in the result text', () => {
    expect(resetDoneText('Family')).toBe(
      '"Family" now shows as not done. Your review schedule and your next lesson did not change.',
    );
  });
});
