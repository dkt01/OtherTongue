import { describe, expect, it } from 'vitest';
import { compareEvents, parseOccurredAt, rebuildProgress } from './progress';
import type { UserEvent } from './types';
import { uuidv7 } from './uuid';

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
  it('gives the same result for 500 random arrival orders', () => {
    const rand = rng(42);
    const types = ['lesson.started', 'lesson.completed', 'lesson.reset'];
    const events: UserEvent[] = [];
    for (let i = 0; i < 400; i++) {
      const type = types[Math.floor(rand() * (rand() < 0.1 ? 3 : 2))]!;
      const lessonId = `l${Math.floor(rand() * 8)}`;
      const score = Math.floor(rand() * 101);
      // Few distinct times, so many events tie and the ID breaks the tie.
      events.push(
        ev(type, type === 'lesson.completed' ? { lessonId, score } : { lessonId }, {
          at: Date.UTC(2026, 0, 1) + Math.floor(rand() * 200) * 1000,
          device: rand() < 0.5 ? 'dA' : 'dB',
        }),
      );
    }
    const expected = JSON.stringify(rebuildProgress(events));
    for (let i = 0; i < 500; i++) {
      expect(JSON.stringify(rebuildProgress(shuffle(events, rand)))).toBe(expected);
    }
  });

  it('orders a reset by occurredAt, not by arrival', () => {
    const done = ev('lesson.completed', { lessonId: 'l1', score: 90 });
    const reset = ev('lesson.reset', { lessonId: 'l1' });
    const again = ev('lesson.completed', { lessonId: 'l1', score: 40 });
    expect(rebuildProgress([reset, done])['l1']?.status).toBe('not-started');
    expect(rebuildProgress([again, reset, done])['l1']).toEqual({
      lessonId: 'l1',
      status: 'completed',
      bestScore: 40,
      attempts: 0,
      completions: 1,
      lastActivityAt: again.occurredAt,
    });
  });

  it('breaks a tie on occurredAt with the event ID', () => {
    const at = Date.UTC(2026, 5, 1);
    const done = ev('lesson.completed', { lessonId: 'l1', score: 50 }, { at });
    const reset = ev('lesson.reset', { lessonId: 'l1' }, { at }); // later ID
    expect(compareEvents(done, reset)).toBe(-1);
    expect(compareEvents(done, done)).toBe(0);
    expect(rebuildProgress([reset, done])['l1']?.status).toBe('not-started');
  });

  it('orders by occurredAt before the ID', () => {
    const reset = ev('lesson.reset', { lessonId: 'l1' }, { at: Date.UTC(2026, 6, 2) });
    const done = ev(
      'lesson.completed',
      { lessonId: 'l1', score: 50 },
      { at: Date.UTC(2026, 6, 1) },
    );
    expect(rebuildProgress([done, reset])['l1']?.status).toBe('not-started');
  });

  it('counts a duplicate ID once and skips a rejected event', () => {
    const a = ev('lesson.started', { lessonId: 'l1' });
    const b = ev('lesson.completed', { lessonId: 'l1', score: 70 });
    const bad = { ...ev('lesson.completed', { lessonId: 'l1', score: 100 }), rejected: 'invalid' };
    expect(rebuildProgress([a, b, b, a, bad])).toEqual(rebuildProgress([a, b]));
    expect(rebuildProgress([a, b, b])['l1']?.completions).toBe(1);
  });

  it('keeps completed status and the best score across more attempts', () => {
    const p = rebuildProgress([
      ev('lesson.completed', { lessonId: 'l2', score: 55 }),
      ev('lesson.completed', { lessonId: 'l2', score: 95 }, { device: 'dB' }),
      ev('lesson.started', { lessonId: 'l2' }),
      ev('lesson.completed', { lessonId: 'l2', score: 70 }),
    ])['l2'];
    expect(p).toMatchObject({ status: 'completed', bestScore: 95, completions: 3, attempts: 1 });
  });

  it('counts a completion with no score and keeps the best score', () => {
    const noScore = ev('lesson.completed', { lessonId: 'l1' });
    expect(rebuildProgress([noScore])['l1']).toMatchObject({
      status: 'completed',
      completions: 1,
      bestScore: null,
    });
    const p = rebuildProgress([
      noScore,
      ev('lesson.completed', { lessonId: 'l1', score: 60 }),
      ev('lesson.completed', { lessonId: 'l1', score: 'high' }),
      ev('lesson.completed', { lessonId: 'l1', score: NaN }),
      ev('lesson.completed', { lessonId: 'l1' }),
    ])['l1'];
    expect(p).toMatchObject({ completions: 5, bestScore: 60 });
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
    expect(rebuildProgress([reset, done])['l1']?.status).toBe('not-started');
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
      ev('lesson.completed', { lessonId: 'l3', score: 100 }, { v: 2 }),
      ev('toString', { lessonId: 'l3' }),
      { ...ev('lesson.completed', { lessonId: 'l3' }), occurredAt: 'yesterday' },
      ev('lesson.completed', { lessonId: 5, score: 1 }),
      odd,
    ]);
    expect(Object.keys(p)).toEqual(['l3']);
    expect(p['l3']).toMatchObject({ status: 'in-progress', completions: 0 });
  });
});
