import { describe, expect, it } from 'vitest';
import { compareEvents, parseOccurredAt, rebuildProgress } from './progress';
import type { UserEvent } from './types';
import { uuidv7 } from './uuid';

const srs = (over: Record<string, unknown> = {}) => ({
  itemRef: 'w-1',
  quizType: 'recognition',
  promptFacet: 'script',
  answerFacet: 'gloss',
  grade: 'correct',
  lessonId: 'l1',
  ...over,
});

let clock = Date.UTC(2026, 0, 1);
function ev(
  type: string,
  payload: Record<string, unknown>,
  opts: { at?: number; device?: string; v?: number } = {},
): UserEvent {
  const at = opts.at ?? (clock += 1000);
  return {
    id: uuidv7(),
    userId: 'u1',
    deviceId: opts.device ?? 'dA',
    type,
    v: opts.v ?? 1,
    occurredAt: new Date(at).toISOString(),
    payload,
  };
}

/** Seeded PRNG (mulberry32), so the random test is reproducible. */
function rng(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function shuffle<T>(items: readonly T[], rand: () => number): T[] {
  const a = [...items];
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(rand() * (i + 1));
    [a[i], a[j]] = [a[j]!, a[i]!];
  }
  return a;
}

describe('rebuildProgress', () => {
  it('picks one fixed winner for two different copies of one ID, in any order', () => {
    const a = ev('lesson.completed', { lessonId: 'l1' }, { at: Date.UTC(2026, 0, 1, 0, 0, 5) });
    const b = { ...a, occurredAt: new Date(Date.UTC(2026, 0, 1, 0, 0, 1)).toISOString() };
    const c = { ...a, type: 'lesson.started' };
    const copies = [a, b, c];
    const expected = JSON.stringify(rebuildProgress(copies));
    // The earliest copy wins: `b` (completed at 00:00:01).
    expect(rebuildProgress(copies).lessons['l1']).toMatchObject({
      status: 'completed',
      lastActivityAt: b.occurredAt,
    });
    const rand = rng(7);
    for (let i = 0; i < 50; i++) {
      expect(JSON.stringify(rebuildProgress(shuffle(copies, rand)))).toBe(expected);
    }
    // Same ID and time, different content: still a fixed winner.
    const d = { ...a, type: 'lesson.reset' };
    const same = JSON.stringify(rebuildProgress([a, d]));
    expect(JSON.stringify(rebuildProgress([d, a]))).toBe(same);
  });

  it('orders all-digit lesson IDs first, in numeric order', () => {
    const p = rebuildProgress([
      ev('lesson.started', { lessonId: 'b' }),
      ev('lesson.started', { lessonId: '10' }),
      ev('lesson.started', { lessonId: '9' }),
    ]);
    expect(Object.keys(p.lessons)).toEqual(['9', '10', 'b']);
  });

  it('gives the same result for 500 random arrival orders, with duplicates', () => {
    const rand = rng(42);
    const types = ['lesson.started', 'lesson.completed', 'lesson.reset'];
    const events: UserEvent[] = [];
    // Each order costs one rebuild, so the event set stays small: 500 rebuilds of 450 events
    // hit the 5 s timeout on a loaded computer (OtherTongue-hb93).
    for (let i = 0; i < 100; i++) {
      const roll = rand();
      const lessonId = `l${Math.floor(rand() * 8)}`;
      // Few distinct times, so many events tie and the ID breaks the tie.
      const opts = {
        at: Date.UTC(2026, 0, 1) + Math.floor(rand() * 10) * 1000,
        device: rand() < 0.5 ? 'dA' : 'dB',
      };
      if (roll < 0.6) {
        events.push(ev(types[Math.floor(rand() * (rand() < 0.1 ? 3 : 2))]!, { lessonId }, opts));
      } else if (roll < 0.95) {
        const grade = ['correct', 'hint', 'wrong'][Math.floor(rand() * 3)];
        events.push(ev('srs.reviewed', srs({ lessonId, grade }), opts));
      } else if (roll < 0.97) {
        events.push(ev('onboarding.done', {}, opts));
      } else {
        events.push(ev('feature.unlocked', { feature: 'dictionary' }, opts));
      }
    }
    // The small set still has each event type.
    expect(new Set(events.map((e) => e.type)).size).toBe(6);
    const expected = JSON.stringify(rebuildProgress(events));
    for (let i = 0; i < 500; i++) {
      const shuffled = shuffle([...events, ...events.slice(0, 12)], rand);
      expect(JSON.stringify(rebuildProgress(shuffled))).toBe(expected);
    }
  });

  it('is empty for no events', () => {
    const zero = { correct: 0, hint: 0, wrong: 0 };
    expect(rebuildProgress([])).toEqual({
      lessons: {},
      skills: { listening: zero, readingScript: zero, typedRecall: zero },
      onboardingDone: false,
      featureNotices: [],
      releaseSeen: null,
    });
  });

  it('orders a reset by occurredAt, not by arrival', () => {
    const done = ev('lesson.completed', { lessonId: 'l1' });
    const reset = ev('lesson.reset', { lessonId: 'l1' });
    const again = ev('lesson.completed', { lessonId: 'l1' });
    expect(rebuildProgress([reset, done]).lessons['l1']?.status).toBe('not-started');
    expect(rebuildProgress([again, reset, done]).lessons['l1']).toEqual({
      lessonId: 'l1',
      status: 'completed',
      completions: 1,
      everCompleted: true,
      lastActivityAt: again.occurredAt,
    });
  });

  it('keeps completed when a finished lesson is started again and not finished', () => {
    const p = rebuildProgress([
      ev('lesson.started', { lessonId: 'l1' }),
      ev('lesson.completed', { lessonId: 'l1' }),
      ev('lesson.started', { lessonId: 'l1' }),
    ]).lessons['l1'];
    expect(p).toMatchObject({ status: 'completed', completions: 1, everCompleted: true });
  });

  it('sets in-progress for a started lesson only', () => {
    const p = rebuildProgress([ev('lesson.started', { lessonId: 'l1' })]).lessons['l1'];
    expect(p).toMatchObject({ status: 'in-progress', completions: 0, everCompleted: false });
  });

  it('resets completions and keeps everCompleted', () => {
    const p = rebuildProgress([
      ev('lesson.completed', { lessonId: 'l1' }),
      ev('lesson.completed', { lessonId: 'l1' }, { device: 'dB' }),
      ev('lesson.reset', { lessonId: 'l1' }),
    ]).lessons['l1'];
    expect(p).toMatchObject({ status: 'not-started', completions: 0, everCompleted: true });
  });

  it('accepts a reset of a lesson that is not done', () => {
    const reset = ev('lesson.reset', { lessonId: 'l1' });
    expect(rebuildProgress([reset]).lessons['l1']).toEqual({
      lessonId: 'l1',
      status: 'not-started',
      completions: 0,
      everCompleted: false,
      lastActivityAt: reset.occurredAt,
    });
  });

  it('counts a completion after a reset', () => {
    const p = rebuildProgress([
      ev('lesson.completed', { lessonId: 'l1' }),
      ev('lesson.reset', { lessonId: 'l1' }),
      ev('lesson.completed', { lessonId: 'l1' }),
    ]).lessons['l1'];
    expect(p).toMatchObject({ status: 'completed', completions: 1 });
  });

  it('breaks a tie on occurredAt with the event ID', () => {
    const at = Date.UTC(2026, 5, 1);
    const done = ev('lesson.completed', { lessonId: 'l1' }, { at });
    const reset = ev('lesson.reset', { lessonId: 'l1' }, { at }); // later ID
    expect(compareEvents(done, reset)).toBe(-1);
    expect(compareEvents(done, done)).toBe(0);
    expect(rebuildProgress([reset, done]).lessons['l1']?.status).toBe('not-started');
  });

  it('orders by occurredAt before the ID', () => {
    const reset = ev('lesson.reset', { lessonId: 'l1' }, { at: Date.UTC(2026, 6, 2) });
    const done = ev('lesson.completed', { lessonId: 'l1' }, { at: Date.UTC(2026, 6, 1) });
    expect(rebuildProgress([done, reset]).lessons['l1']?.status).toBe('not-started');
  });

  it('counts a duplicate ID once and skips a rejected event', () => {
    const a = ev('lesson.started', { lessonId: 'l1' });
    const b = ev('lesson.completed', { lessonId: 'l1' });
    const r = ev('srs.reviewed', srs());
    const bad = { ...ev('lesson.completed', { lessonId: 'l1' }), rejected: 'invalid' };
    const badSrs = { ...ev('srs.reviewed', srs()), rejected: 'invalid' };
    expect(rebuildProgress([a, b, b, a, r, r, bad, badSrs])).toEqual(rebuildProgress([a, b, r]));
    expect(rebuildProgress([a, b, b]).lessons['l1']?.completions).toBe(1);
    expect(rebuildProgress([r, r]).skills.readingScript.correct).toBe(1);
  });

  it('orders times as numbers, not as text', () => {
    // As text, ".500Z" sorts before "Z", which would put the later event first.
    const done = {
      ...ev('lesson.completed', { lessonId: 'l1' }),
      occurredAt: '2026-01-01T00:00:00Z',
    };
    const reset = {
      ...ev('lesson.reset', { lessonId: 'l1' }),
      occurredAt: '2026-01-01T00:00:00.500Z',
    };
    expect(rebuildProgress([reset, done]).lessons['l1']?.status).toBe('not-started');
  });

  it('parses only UTC times with Z', () => {
    expect(parseOccurredAt('2026-01-01T00:00:00.001Z')).toBe(Date.UTC(2026, 0, 1) + 1);
    for (const bad of ['2026-01-01', '2026-01-01T00:00:00+00:00', '2026-13-01T00:00:00Z', '']) {
      expect(parseOccurredAt(bad)).toBeNaN();
    }
  });

  it('skips unknown types, unknown versions, bad times and bad payloads', () => {
    const odd = { ...ev('lesson.completed', {}), payload: undefined as never };
    const p = rebuildProgress([
      ev('lesson.started', { lessonId: 'l3' }),
      ev('srs.future-thing', { lessonId: 'l3' }),
      ev('srs.future-thing', { lessonId: 'l4' }),
      ev('lesson.completed', { lessonId: 'l3' }, { v: 2 }),
      ev('toString', { lessonId: 'l3' }),
      { ...ev('lesson.completed', { lessonId: 'l3' }), occurredAt: 'yesterday' },
      ev('lesson.completed', { lessonId: 5 }),
      ev('lesson.completed', { lessonId: 'Te-Lesson-1' }),
      ev('lesson.completed', { lessonId: 'l3', score: 80 }),
      ev('srs.reviewed', srs({ grade: 'great' })),
      ev('srs.reviewed', srs({ extra: 1 })),
      ev('srs.reviewed', srs(), { v: 2 }),
      ev('onboarding.done', { x: 1 }),
      ev('feature.unlocked', { feature: 'nope' }),
      ev('feature.unlocked', { feature: 'toString' }),
      odd,
    ]);
    expect(Object.keys(p.lessons)).toEqual(['l3']);
    expect(p.lessons['l3']).toMatchObject({ status: 'in-progress', completions: 0 });
    expect(p.skills.readingScript).toEqual({ correct: 0, hint: 0, wrong: 0 });
    expect(p.onboardingDone).toBe(false);
    expect(p.featureNotices).toEqual([]);
  });

  describe('srs.reviewed', () => {
    it('makes no lesson entry and does not move lastActivityAt', () => {
      const r = ev('srs.reviewed', srs({ lessonId: 'l9' }));
      expect(rebuildProgress([r]).lessons).toEqual({});
      const done = ev('lesson.completed', { lessonId: 'l1' });
      const later = ev('srs.reviewed', srs({ lessonId: 'l1' }));
      expect(rebuildProgress([done, later]).lessons['l1']?.lastActivityAt).toBe(done.occurredAt);
    });

    it('counts a listening answer with a script answer in two rows', () => {
      const p = rebuildProgress([
        ev(
          'srs.reviewed',
          srs({ quizType: 'listening', promptFacet: 'audio', answerFacet: 'script' }),
        ),
      ]);
      expect(p.skills.listening.correct).toBe(1);
      expect(p.skills.readingScript.correct).toBe(1);
      expect(p.skills.typedRecall.correct).toBe(0);
    });

    it('counts a recall answer with an audio prompt as listening and typed recall', () => {
      const p = rebuildProgress([
        ev(
          'srs.reviewed',
          srs({ quizType: 'recall', promptFacet: 'audio', answerFacet: 'script', grade: 'wrong' }),
        ),
      ]);
      expect(p.skills.listening.wrong).toBe(1);
      expect(p.skills.typedRecall.wrong).toBe(1);
      expect(p.skills.readingScript).toEqual({ correct: 0, hint: 0, wrong: 0 });
    });

    it('counts by grade and ignores gloss-only answers for listening and script', () => {
      const p = rebuildProgress([
        ev('srs.reviewed', srs({ grade: 'hint' })),
        ev('srs.reviewed', srs({ grade: 'hint' })),
        ev('srs.reviewed', srs({ promptFacet: 'gloss', answerFacet: 'romanization' })),
      ]);
      expect(p.skills.readingScript).toEqual({ correct: 0, hint: 2, wrong: 0 });
      expect(p.skills.listening).toEqual({ correct: 0, hint: 0, wrong: 0 });
    });
  });

  // progress spec section 8: the rows of bead 6rtk.
  describe('srs.reviewed v2 (letter names)', () => {
    const v2 = (over: Record<string, unknown> = {}) =>
      ev('srs.reviewed', srs({ variant: 'non-visual', ...over }), { v: 2 });
    const heard = { quizType: 'listening', promptFacet: 'audio', answerFacet: 'script' };
    const none = { correct: 0, hint: 0, wrong: 0 };

    it('counts in listening, and not in readingScript', () => {
      const p = rebuildProgress([v2(heard)]);
      expect(p.skills.listening.correct).toBe(1);
      expect(p.skills.readingScript).toEqual(none);
    });

    it('counts in no row for a script prompt with a gloss answer', () => {
      expect(rebuildProgress([v2()]).skills).toEqual({
        listening: none,
        readingScript: none,
        typedRecall: none,
      });
    });

    it.each([
      ['recall', { ...heard, quizType: 'recall' }],
      ['no script facet', { promptFacet: 'audio', answerFacet: 'gloss' }],
      ['no variant', { ...heard, variant: undefined }],
      ['another variant', { ...heard, variant: 'x' }],
    ])('skips a payload with %s', (_name, over) => {
      const payload = JSON.parse(JSON.stringify(srs({ variant: 'non-visual', ...over })));
      expect(rebuildProgress([ev('srs.reviewed', payload, { v: 2 })]).skills.listening).toEqual(
        none,
      );
    });

    it('skips an unknown version', () => {
      const p = rebuildProgress([
        ev('srs.reviewed', srs({ ...heard, variant: 'non-visual' }), { v: 3 }),
      ]);
      expect(p.skills.listening).toEqual(none);
      expect(p.skills.readingScript).toEqual(none);
    });

    it('is not a v1 payload', () => {
      const p = rebuildProgress([ev('srs.reviewed', srs({ ...heard, variant: 'non-visual' }))]);
      expect(p.skills.listening).toEqual(none);
    });
  });

  it('folds onboarding.done and each feature notice once', () => {
    const p = rebuildProgress([
      ev('onboarding.done', {}),
      ev('feature.unlocked', { feature: 'dictionary' }),
      ev('feature.unlocked', { feature: 'dictionary' }, { device: 'dB' }),
    ]);
    expect(p.onboardingDone).toBe(true);
    expect(p.featureNotices).toEqual(['dictionary']);
  });

  it('gives lesson keys in code unit order', () => {
    const p = rebuildProgress(
      ['b', 'a', '1x', 'a-1'].map((id) => ev('lesson.started', { lessonId: id })),
    );
    expect(Object.keys(p.lessons)).toEqual(['1x', 'a', 'a-1', 'b']);
  });
});
