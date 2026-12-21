import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { UserEvent } from '../events/types';
import { courseRows } from '../../test/course-fixtures';
import { VOICE_LIST_TIMEOUT_MS } from '../player/voice';
import { canPlaySound, loadHome, summarize } from './load';

const stored = vi.hoisted(() => ({
  rows: undefined as object[] | undefined,
  events: [] as unknown[],
  soundSteps: true,
  voiceCheck: null as { voiceURI: string; answer: string } | null,
}));
vi.mock('../packs/startup', () => ({ readCourseRows: async () => stored.rows }));
vi.mock('../events/log', () => ({ getEventLog: () => ({ events: async () => stored.events }) }));
vi.mock('../settings/settings.svelte', () => ({
  getSettings: () => ({
    ready: Promise.resolve(),
    get: (key: string) => (key === 'soundSteps' ? stored.soundSteps : stored.voiceCheck),
  }),
}));

const event = (id: number, type: string, payload: object, v = 1) =>
  ({
    id: `0000000${id}`,
    type,
    v,
    occurredAt: '2026-01-01T10:00:00.000Z',
    payload,
  }) as unknown as UserEvent;

const quizRows = courseRows.map((row) =>
  row.id === 'te-lesson-1'
    ? {
        ...row,
        steps: [
          {
            kind: 'quiz',
            quiz: { type: 'recognition', target: 'te-amma', prompt: 'script', answer: 'gloss' },
          },
        ],
      }
    : row,
);

const events = [
  event(1, 'lesson.completed', { lessonId: 'te-lesson-1' }),
  event(2, 'srs.reviewed', {
    itemRef: 'te-amma',
    quizType: 'recognition',
    promptFacet: 'script',
    answerFacet: 'gloss',
    grade: 'correct',
    lessonId: 'te-lesson-1',
  }),
];

describe('summarize', () => {
  it('builds the course, the progress and the items in review', () => {
    const home = summarize(quizRows, events);
    expect(home.course.lessons).toHaveLength(4);
    expect(home.completed).toEqual(new Set(['te-lesson-1']));
    expect(home.inReview).toEqual(new Set(['te-amma']));
  });

  it('has the answers by skill of rebuildProgress', () => {
    expect(summarize(quizRows, events).skills.readingScript).toEqual({
      correct: 1,
      hint: 0,
      wrong: 0,
    });
  });

  it('says whether the tour was done', () => {
    expect(summarize(quizRows, events).onboardingDone).toBe(false);
    const done = event(9, 'onboarding.done', {});
    expect(summarize(quizRows, [...events, done]).onboardingDone).toBe(true);
  });

  it('keeps a lesson completed after a reset', () => {
    const reset = event(3, 'lesson.reset', { lessonId: 'te-lesson-1' });
    const home = summarize(quizRows, [...events, reset]);
    expect(home.progress['te-lesson-1']?.status).toBe('not-started');
    expect(home.completed.has('te-lesson-1')).toBe(true);
  });
});

describe('canPlaySound', () => {
  const found = async () => 'v';

  it('needs sound steps and a Telugu voice that did not get "No"', async () => {
    expect(await canPlaySound(true, null, found)).toBe(true);
    expect(await canPlaySound(true, { voiceURI: 'v', answer: 'yes' }, found)).toBe(true);
    expect(await canPlaySound(true, { voiceURI: 'v', answer: 'no' }, found)).toBe(false);
    expect(await canPlaySound(true, null, async () => null)).toBe(false);
  });

  it('can use a voice when "No" was about another voice, as the lesson does', async () => {
    expect(await canPlaySound(true, { voiceURI: 'old', answer: 'no' }, found)).toBe(true);
  });

  it('does not ask for the voice with "Sound steps" off', async () => {
    const findVoice = vi.fn(found);
    expect(await canPlaySound(false, null, findVoice)).toBe(false);
    expect(findVoice).not.toHaveBeenCalled();
  });
});

/** The quiz of lesson 1 asks by ear, so its card counts only if the device can sound it. */
const audioRows = quizRows.map((row) =>
  row.id === 'te-lesson-1'
    ? {
        ...row,
        steps: [
          {
            kind: 'quiz',
            quiz: { type: 'listening', target: 'te-amma', answer: 'script', choices: [] },
          },
        ],
      }
    : row,
);

describe('loadHome and the voice check', () => {
  beforeEach(() => {
    vi.stubGlobal('speechSynthesis', {
      getVoices: () => [{ lang: 'te-IN', voiceURI: 'v', localService: true, default: false }],
    });
    stored.rows = audioRows;
    stored.events = events;
    stored.soundSteps = true;
  });

  afterEach(() => {
    stored.voiceCheck = null;
    vi.unstubAllGlobals();
  });

  it.each([
    ['no answer yet', null, 1],
    ['"No" for this voice', { voiceURI: 'v', answer: 'no' }, 0],
    ['"No" for another voice', { voiceURI: 'old', answer: 'no' }, 1],
  ])('counts an audio review with %s', async (_name, check, count) => {
    stored.voiceCheck = check;
    const home = await loadHome();
    expect(await home!.due).toBe(count);
  });

  it('does not count an audio review with "Sound steps" off', async () => {
    stored.soundSteps = false;
    const home = await loadHome();
    expect(await home!.due).toBe(0);
  });
});

describe('loadHome with a voice list that never arrives', () => {
  const getVoices = vi.fn(() => []);

  beforeEach(() => {
    vi.useFakeTimers();
    vi.stubGlobal('speechSynthesis', {
      getVoices,
      addEventListener: () => {},
      removeEventListener: () => {},
    });
    stored.rows = quizRows;
    stored.events = events;
    stored.soundSteps = true;
    getVoices.mockClear();
  });

  afterEach(() => {
    vi.useRealTimers();
    vi.unstubAllGlobals();
  });

  it('gives the course at once, and the due count after the wait for the voice', async () => {
    // No timer runs here, so a load that waits for the voice list would never end.
    const home = await loadHome();
    expect(home?.course.lessons).toHaveLength(4);
    let count: number | undefined;
    void home!.due.then((n) => (count = n));
    await vi.advanceTimersByTimeAsync(VOICE_LIST_TIMEOUT_MS - 1);
    expect(count).toBeUndefined();
    await vi.advanceTimersByTimeAsync(1);
    expect(count).toBe(1);
  });

  it('does not wait for the voice list with "Sound steps" off', async () => {
    stored.soundSteps = false;
    const home = await loadHome();
    expect(await home!.due).toBe(1);
    expect(getVoices).not.toHaveBeenCalled();
  });

  it('gives null with no installed pack', async () => {
    stored.rows = undefined;
    expect(await loadHome()).toBeNull();
  });
});
