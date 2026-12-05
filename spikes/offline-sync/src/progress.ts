import type { AppDB } from './db.ts';
import type { UserEvent } from './events.ts';

export interface LessonProgress {
  lessonId: string;
  status: 'not-started' | 'in-progress' | 'completed';
  bestScore: number | null;
  attempts: number;
  completions: number;
  lastActivityAt: string | null;
}

/**
 * Total order for replay. It uses only fields inside the event, never arrival
 * order or serverSeq, so every device gets the same result.
 * Ties on occurredAt break on the event ID (unique).
 */
export function compareEvents(a: UserEvent, b: UserEvent): number {
  if (a.occurredAt !== b.occurredAt) return a.occurredAt < b.occurredAt ? -1 : 1;
  return a.id < b.id ? -1 : a.id > b.id ? 1 : 0;
}

const SUPPORTED_V = 1;

/**
 * Pure fold: events -> lesson progress. Rules:
 * - lesson.started   {lessonId}         attempts += 1; status in-progress unless completed.
 * - lesson.completed {lessonId, score}  status completed; bestScore = max; completions += 1.
 * - lesson.reset     {lessonId}         back to not-started (user chose "redo from scratch").
 *                                       Order matters here, so the total order above decides.
 * - Unknown type or newer payload version: skip (an old client must not crash on new events).
 * - Duplicate IDs: count once.
 */
export function rebuildProgress(events: Iterable<UserEvent>): Record<string, LessonProgress> {
  const unique = new Map<string, UserEvent>();
  for (const e of events) if (!unique.has(e.id)) unique.set(e.id, e);
  const sorted = [...unique.values()].sort(compareEvents);

  const out = new Map<string, LessonProgress>();
  const get = (lessonId: string): LessonProgress => {
    let p = out.get(lessonId);
    if (!p) {
      p = { lessonId, status: 'not-started', bestScore: null, attempts: 0, completions: 0, lastActivityAt: null };
      out.set(lessonId, p);
    }
    return p;
  };

  for (const e of sorted) {
    if (e.v > SUPPORTED_V) continue;
    const lessonId = e.payload['lessonId'];
    if (typeof lessonId !== 'string') continue;
    switch (e.type) {
      case 'lesson.started': {
        const p = get(lessonId);
        p.attempts++;
        if (p.status !== 'completed') p.status = 'in-progress';
        p.lastActivityAt = e.occurredAt;
        break;
      }
      case 'lesson.completed': {
        const score = e.payload['score'];
        if (typeof score !== 'number') break;
        const p = get(lessonId);
        p.status = 'completed';
        p.completions++;
        p.bestScore = p.bestScore === null ? score : Math.max(p.bestScore, score);
        p.lastActivityAt = e.occurredAt;
        break;
      }
      case 'lesson.reset': {
        const p = get(lessonId);
        Object.assign(p, { status: 'not-started', bestScore: null, attempts: 0, completions: 0 });
        p.lastActivityAt = e.occurredAt;
        break;
      }
      default:
        break;
    }
  }
  // Stable key order so results compare equal with deepStrictEqual.
  return Object.fromEntries([...out.entries()].sort(([a], [b]) => (a < b ? -1 : 1)));
}

export async function progressFromDb(db: AppDB): Promise<Record<string, LessonProgress>> {
  return rebuildProgress(await db.events.toArray());
}
