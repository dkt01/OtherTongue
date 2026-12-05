import { test } from 'node:test';
import assert from 'node:assert/strict';
import type { UserEvent } from '../src/events.ts';
import { rebuildProgress } from '../src/progress.ts';
import { uuidv7 } from '../src/uuidv7.ts';
import { rng, shuffle } from './helpers.ts';

let clock = Date.UTC(2026, 0, 1);
function ev(type: string, payload: Record<string, unknown>, opts: { at?: number; device?: string; v?: number } = {}): UserEvent {
  const at = opts.at ?? (clock += 1000);
  return {
    id: uuidv7(at),
    userId: 'u1',
    deviceId: opts.device ?? 'dA',
    type,
    v: opts.v ?? 1,
    occurredAt: new Date(at).toISOString(),
    payload,
  };
}

test('progress: same result for 500 random arrival orders', () => {
  const rand = rng(42);
  const types = ['lesson.started', 'lesson.completed', 'lesson.reset'];
  const events: UserEvent[] = [];
  for (let i = 0; i < 400; i++) {
    const type = types[Math.floor(rand() * (rand() < 0.1 ? 3 : 2))]!;
    const lessonId = `L${Math.floor(rand() * 8)}`;
    const payload = type === 'lesson.completed' ? { lessonId, score: Math.floor(rand() * 101) } : { lessonId };
    // Two devices; several events share the same millisecond to exercise the ID tie-break.
    events.push(ev(type, payload, { at: Date.UTC(2026, 0, 1) + Math.floor(rand() * 200) * 1000, device: rand() < 0.5 ? 'dA' : 'dB' }));
  }
  const expected = rebuildProgress(events);
  for (let i = 0; i < 500; i++) assert.deepStrictEqual(rebuildProgress(shuffle(events, rand)), expected);
});

test('progress: duplicates count once', () => {
  const a = ev('lesson.started', { lessonId: 'L1' });
  const b = ev('lesson.completed', { lessonId: 'L1', score: 70 });
  assert.deepStrictEqual(rebuildProgress([a, b, b, a, b]), rebuildProgress([a, b]));
  assert.equal(rebuildProgress([a, b, b])['L1']!.completions, 1);
});

test('progress: reset is ordered by occurredAt, not by arrival', () => {
  const done = ev('lesson.completed', { lessonId: 'L1', score: 90 });
  const reset = ev('lesson.reset', { lessonId: 'L1' });
  const again = ev('lesson.completed', { lessonId: 'L1', score: 40 });
  assert.equal(rebuildProgress([reset, done])['L1']!.status, 'not-started');
  assert.deepEqual(
    { ...rebuildProgress([again, reset, done])['L1']! },
    { lessonId: 'L1', status: 'completed', bestScore: 40, attempts: 0, completions: 1, lastActivityAt: again.occurredAt },
  );
});

test('progress: best score is the max across devices', () => {
  const p = rebuildProgress([
    ev('lesson.completed', { lessonId: 'L2', score: 55 }, { device: 'dA' }),
    ev('lesson.completed', { lessonId: 'L2', score: 95 }, { device: 'dB' }),
    ev('lesson.completed', { lessonId: 'L2', score: 70 }, { device: 'dA' }),
  ]);
  assert.equal(p['L2']!.bestScore, 95);
  assert.equal(p['L2']!.completions, 3);
});

test('progress: unknown types and newer payload versions are skipped', () => {
  const p = rebuildProgress([
    ev('lesson.started', { lessonId: 'L3' }),
    ev('srs.future-thing', { lessonId: 'L3' }),
    ev('lesson.completed', { lessonId: 'L3', score: 100 }, { v: 2 }),
  ]);
  assert.equal(p['L3']!.status, 'in-progress');
});
