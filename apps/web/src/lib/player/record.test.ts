import { afterEach, describe, expect, it, vi } from 'vitest';

import type { NewEvent } from '../events/log';
import { isValidPayload } from '../events/payload';
import type { EngineEvent } from '../lesson/types';
import { createRecorder, toEventInput } from './record';

const started: EngineEvent = { type: 'lesson.started', lessonId: 'te-lesson-a' };
const review: EngineEvent = {
  type: 'review',
  lessonId: 'te-lesson-a',
  item: 'te-amma',
  quizType: 'recognition',
  prompt: 'script',
  answer: 'gloss',
  outcome: 'hint',
};
const completed: EngineEvent = { type: 'lesson.completed', lessonId: 'te-lesson-a' };

describe('toEventInput', () => {
  it('maps a review intent to srs.reviewed', () => {
    expect(toEventInput(review)).toEqual({
      type: 'srs.reviewed',
      payload: {
        itemRef: 'te-amma',
        quizType: 'recognition',
        promptFacet: 'script',
        answerFacet: 'gloss',
        grade: 'hint',
        lessonId: 'te-lesson-a',
      },
    });
  });

  it('adds the variant for a script quiz answer with letter names', () => {
    const { type, payload } = toEventInput(review, true);
    expect(payload).toMatchObject({ variant: 'non-visual' });
    expect(isValidPayload(type, payload)).toBe(true);
  });

  it.each<EngineEvent>([
    { ...review, type: 'review', quizType: 'recall', prompt: 'audio', answer: 'script' },
    { ...review, type: 'review', prompt: 'audio', answer: 'gloss' },
  ])('writes no variant for $quizType from $prompt to $answer', (event) => {
    expect(toEventInput(event, true).payload).not.toHaveProperty('variant');
  });

  it.each([started, review, completed])('gives a payload that the log accepts: $type', (event) => {
    const { type, payload } = toEventInput(event);
    expect(isValidPayload(type, payload)).toBe(true);
  });
});

describe('createRecorder', () => {
  afterEach(() => vi.restoreAllMocks());

  it('appends in the order of the intents', async () => {
    const stored: string[] = [];
    const recorder = createRecorder(async (e) => void stored.push(e.type), vi.fn());
    void recorder.record([started]);
    await recorder.record([review, completed]);
    expect(stored).toEqual(['lesson.started', 'srs.reviewed', 'lesson.completed']);
  });

  it('gives the stored events of the run, after its writes end', async () => {
    let count = 0;
    const recorder = createRecorder(async (e) => `${(count += 1)} ${e.type}`, vi.fn());
    void recorder.record([started]);
    expect(await recorder.saved()).toEqual(['1 lesson.started']);
    recorder.startRun();
    expect(await recorder.saved()).toEqual([]);
    void recorder.record([review, completed]);
    expect(await recorder.saved()).toEqual(['2 srs.reviewed', '3 lesson.completed']);
  });

  it('keeps an event that failed in its own run, also when a later run saves it', async () => {
    vi.spyOn(console, 'warn').mockImplementation(() => {});
    let fails = true;
    const recorder = createRecorder(async (e) => {
      if (fails) throw new Error('full');
      return e.type;
    }, vi.fn());
    await recorder.record([review]);
    recorder.startRun();
    fails = false;
    await recorder.record([started]);
    expect(await recorder.saved()).toEqual(['lesson.started']);
  });

  it('reads the letter-name setting when the step is scored', async () => {
    const stored: NewEvent[] = [];
    let names = false;
    const recorder = createRecorder(
      async (e) => void stored.push(e),
      vi.fn(),
      () => names,
    );
    await recorder.record([review]);
    names = true;
    await recorder.record([review]);
    expect(stored.map((e) => 'variant' in e.payload)).toEqual([false, true]);
  });

  it('keeps a failed event first, tells the learner, and saves it on retry', async () => {
    vi.spyOn(console, 'warn').mockImplementation(() => {});
    const stored: string[] = [];
    let broken = true;
    const append = async (e: NewEvent) => {
      if (broken) throw new Error('full');
      stored.push(e.type);
    };
    const status = vi.fn();
    const recorder = createRecorder(append, status);
    await recorder.record([started]);
    expect(status).toHaveBeenLastCalledWith(false);

    broken = false;
    await recorder.record([completed]);
    expect(stored).toEqual(['lesson.started', 'lesson.completed']);
    expect(status).toHaveBeenLastCalledWith(true);
    await recorder.retry();
    expect(stored).toHaveLength(2);
  });
});
