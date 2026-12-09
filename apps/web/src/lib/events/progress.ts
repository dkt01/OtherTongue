import { EVENT_VERSIONS, type EventType, type UserEvent } from './types';

export interface LessonProgress {
  lessonId: string;
  status: 'not-started' | 'in-progress' | 'completed';
  bestScore: number | null;
  attempts: number;
  completions: number;
  lastActivityAt: string;
}

export type Progress = Record<string, LessonProgress>;

/** ECMAScript date time string format with `Z` (ADR-0011 section 3). */
const UTC_TIME = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}(:\d{2}(\.\d{3})?)?Z$/;

/** Integer milliseconds since the epoch, or NaN if `occurredAt` does not parse. */
export function parseOccurredAt(occurredAt: string): number {
  return UTC_TIME.test(occurredAt) ? Date.parse(occurredAt) : NaN;
}

/**
 * Total order for replay: `(occurredAt, id)`, with the time as a number and the ID by
 * code unit. It never uses arrival order or `serverSeq`, so every device gets the same
 * result. Both times must parse.
 */
export function compareEvents(a: UserEvent, b: UserEvent): number {
  return compareReplayKeys(
    parseOccurredAt(a.occurredAt),
    a.id,
    parseOccurredAt(b.occurredAt),
    b.id,
  );
}

/** The order of `compareEvents`, for a fold that parses each time only once. */
export function compareReplayKeys(aTime: number, aId: string, bTime: number, bId: string): number {
  if (aTime !== bTime) return aTime - bTime;
  return aId < bId ? -1 : aId > bId ? 1 : 0;
}

const isKnown = (e: UserEvent) =>
  Object.hasOwn(EVENT_VERSIONS, e.type) && EVENT_VERSIONS[e.type as EventType] === e.v;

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
 * - `lesson.completed {lessonId, score?}`: completed. The best score is the maximum of
 *   the numeric scores, or null if there is none.
 * - `lesson.reset {lessonId}`: back to not started. Order matters here.
 * - Duplicate IDs count once. Rejected events are skipped.
 * - Unknown types, unknown versions, bad times and bad payloads are skipped, never an error.
 */
export function rebuildProgress(events: Iterable<UserEvent>): Progress {
  const unique = new Map<string, UserEvent>();
  for (const e of events) {
    if (!e.rejected && !Number.isNaN(parseOccurredAt(e.occurredAt))) unique.set(e.id, e);
  }

  const out = new Map<string, LessonProgress>();
  for (const e of [...unique.values()].sort(compareEvents)) {
    const lessonId = e.payload?.['lessonId'];
    if (!isKnown(e) || typeof lessonId !== 'string') continue;
    const p = out.get(lessonId) ?? fresh(lessonId, e.occurredAt);
    switch (e.type as EventType) {
      case 'lesson.started':
        p.attempts++;
        if (p.status !== 'completed') p.status = 'in-progress';
        break;
      case 'lesson.completed': {
        const score = e.payload['score'];
        p.status = 'completed';
        p.completions++;
        if (typeof score === 'number' && Number.isFinite(score)) {
          p.bestScore = Math.max(p.bestScore ?? score, score);
        }
        break;
      }
      case 'lesson.reset':
        Object.assign(p, fresh(lessonId, e.occurredAt));
        break;
    }
    p.lastActivityAt = e.occurredAt;
    out.set(lessonId, p);
  }
  // Stable key order, so equal inputs give equal output also when serialized.
  return Object.fromEntries([...out].sort(([a], [b]) => (a < b ? -1 : 1)));
}
