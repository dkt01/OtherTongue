import type { UserEvent } from './types';

export interface LessonProgress {
  lessonId: string;
  status: 'not-started' | 'in-progress' | 'completed';
  bestScore: number | null;
  attempts: number;
  completions: number;
  lastActivityAt: string;
}

export type Progress = Record<string, LessonProgress>;

/**
 * Total order for replay. It uses only fields inside the event, never arrival order
 * or `serverSeq`, so every device gets the same result.
 */
export function compareEvents(a: UserEvent, b: UserEvent): number {
  if (a.occurredAt !== b.occurredAt) return a.occurredAt < b.occurredAt ? -1 : 1;
  return a.id < b.id ? -1 : a.id > b.id ? 1 : 0;
}

/** The only payload version that this fold knows. */
const KNOWN_V = 1;

const fresh = (lessonId: string, at: string): LessonProgress => ({
  lessonId,
  status: 'not-started',
  bestScore: null,
  attempts: 0,
  completions: 0,
  lastActivityAt: at,
});

/**
 * Pure fold from events to lesson progress (ADR-0002, "Derived state and conflict rules").
 * - `lesson.started {lessonId}`: one more attempt; in progress unless completed.
 * - `lesson.completed {lessonId, score}`: completed; best score is the maximum.
 * - `lesson.reset {lessonId}`: back to not started. Order matters here.
 * - Duplicate IDs count once. Rejected events are skipped.
 * - Unknown types, unknown versions and bad payloads are skipped, never an error.
 */
export function rebuildProgress(events: Iterable<UserEvent>): Progress {
  const unique = new Map<string, UserEvent>();
  for (const e of events) if (!e.rejected) unique.set(e.id, e);

  const out = new Map<string, LessonProgress>();
  for (const e of [...unique.values()].sort(compareEvents)) {
    const lessonId = e.payload?.['lessonId'];
    if (e.v !== KNOWN_V || typeof lessonId !== 'string') continue;
    const p = out.get(lessonId) ?? fresh(lessonId, e.occurredAt);
    switch (e.type) {
      case 'lesson.started':
        p.attempts++;
        if (p.status !== 'completed') p.status = 'in-progress';
        break;
      case 'lesson.completed': {
        const score = e.payload['score'];
        if (typeof score !== 'number' || !Number.isFinite(score)) continue;
        p.status = 'completed';
        p.completions++;
        p.bestScore = Math.max(p.bestScore ?? score, score);
        break;
      }
      case 'lesson.reset':
        Object.assign(p, fresh(lessonId, e.occurredAt));
        break;
      default:
        continue;
    }
    p.lastActivityAt = e.occurredAt;
    out.set(lessonId, p);
  }
  // Stable key order, so equal inputs give equal output also when serialized.
  return Object.fromEntries([...out].sort(([a], [b]) => (a < b ? -1 : 1)));
}
