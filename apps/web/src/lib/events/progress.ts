import { readSrsPayload } from '../srs/payload';
import { isOnboardingPayload, readFeature, readLessonId, readReleaseVersion } from './payload';
import { higherRelease } from './release';
import { EVENT_VERSIONS, type EventType, type UserEvent } from './types';

export interface LessonProgress {
  lessonId: string;
  status: 'not-started' | 'in-progress' | 'completed';
  /** `lesson.completed` events since the last `lesson.reset`. */
  completions: number;
  /** True if any `lesson.completed` exists, also before a `lesson.reset`. */
  everCompleted: boolean;
  /** `occurredAt` of the latest `lesson.*` event of this lesson. */
  lastActivityAt: string;
}

export interface AnswerCounts {
  correct: number;
  hint: number;
  wrong: number;
}

export interface Progress {
  /** Keys sorted: all-digit IDs first in numeric order, then the others in code unit order. */
  lessons: Record<string, LessonProgress>;
  skills: { listening: AnswerCounts; readingScript: AnswerCounts; typedRecall: AnswerCounts };
  onboardingDone: boolean;
  /** `feature` values of `feature.unlocked` events, sorted, each once. */
  featureNotices: string[];
  /** The highest version of `release.seen`, or null (spec section 2.1, rule 3). */
  releaseSeen: string | null;
}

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

/** Tie-break of two copies with the same ID and time: the smaller canonical JSON wins. */
function sortsFirst(a: UserEvent, b: UserEvent): boolean {
  return canonical(a) < canonical(b);
}

function canonical(e: UserEvent): string {
  return JSON.stringify([e.type, e.v, e.payload && sortedEntries(e.payload)]);
}

function sortedEntries(o: Record<string, unknown>): [string, unknown][] {
  return Object.entries(o).sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0));
}

/** A type and version that this app folds. `srs.reviewed` also has v2 (`readSrsPayload`). */
export const isKnown = (e: UserEvent) =>
  Object.hasOwn(EVENT_VERSIONS, e.type) &&
  (e.type === 'srs.reviewed' || EVENT_VERSIONS[e.type as EventType] === e.v);

const fresh = (lessonId: string, at: string): LessonProgress => ({
  lessonId,
  status: 'not-started',
  completions: 0,
  everCompleted: false,
  lastActivityAt: at,
});

const noCounts = (): AnswerCounts => ({ correct: 0, hint: 0, wrong: 0 });

/**
 * The events that a fold reads: one for each ID, without the rejected events and the times that
 * do not parse. The result does not depend on the order of arrival.
 */
export function uniqueEvents(events: Iterable<UserEvent>): Iterable<UserEvent> {
  const unique = new Map<string, UserEvent>();
  for (const e of events) {
    if (e.rejected || Number.isNaN(parseOccurredAt(e.occurredAt))) continue;
    // Two copies of one ID with different content: the copy that sorts first wins, so the
    // result does not depend on arrival order.
    const seen = unique.get(e.id);
    if (!seen) unique.set(e.id, e);
    else {
      const c = compareEvents(e, seen);
      if (c < 0 || (c === 0 && sortsFirst(e, seen))) unique.set(e.id, e);
    }
  }
  return unique.values();
}

/**
 * Pure fold from events to progress (docs/specs/progress.md section 3; ADR-0002, "Derived state
 * and conflict rules"). It reads no content pack and no clock.
 * - `lesson.*` events fold in `(occurredAt, id)` order and change `lessons` only.
 * - `srs.reviewed` counts once by grade in the skill rows. It never makes a lesson entry.
 * - `onboarding.done` and `feature.unlocked` set `onboardingDone` and `featureNotices`.
 * - `release.seen` sets `releaseSeen`, the highest version, and nothing else.
 * - `setting.changed` changes nothing here (`learnerSettings`, learner-settings.ts).
 * - Duplicate IDs count once. Rejected events are skipped.
 * - Unknown types, unknown versions, bad times and bad payloads are skipped, never an error.
 */
export function rebuildProgress(events: Iterable<UserEvent>): Progress {
  const skills = { listening: noCounts(), readingScript: noCounts(), typedRecall: noCounts() };
  const features = new Set<string>();
  let onboardingDone = false;
  let releaseSeen: string | null = null;
  const lessonEvents: { e: UserEvent; t: number; lessonId: string }[] = [];

  for (const e of uniqueEvents(events)) {
    if (!isKnown(e)) continue;
    switch (e.type as EventType) {
      case 'srs.reviewed': {
        const p = readSrsPayload(e.payload, e.v);
        if (!p) break;
        const audio = p.promptFacet === 'audio' || p.answerFacet === 'audio';
        const script = p.promptFacet === 'script' || p.answerFacet === 'script';
        if (audio) skills.listening[p.grade]++;
        // A letter-name answer (v2) did not read the script (progress spec section 3.2).
        if (script && p.quizType !== 'recall' && e.v === 1) skills.readingScript[p.grade]++;
        if (p.quizType === 'recall') skills.typedRecall[p.grade]++;
        break;
      }
      case 'onboarding.done':
        if (isOnboardingPayload(e.payload)) onboardingDone = true;
        break;
      case 'feature.unlocked': {
        const feature = readFeature(e.payload);
        if (feature !== null) features.add(feature);
        break;
      }
      case 'release.seen': {
        const version = readReleaseVersion(e.payload);
        if (version) releaseSeen = higherRelease(releaseSeen, version);
        break;
      }
      case 'lesson.started':
      case 'lesson.completed':
      case 'lesson.reset': {
        const lessonId = readLessonId(e.payload);
        if (lessonId !== null) lessonEvents.push({ e, t: parseOccurredAt(e.occurredAt), lessonId });
        break;
      }
    }
  }

  // Each time is parsed once, before the sort.
  lessonEvents.sort((a, b) => compareReplayKeys(a.t, a.e.id, b.t, b.e.id));
  const lessons = new Map<string, LessonProgress>();
  for (const { e, lessonId } of lessonEvents) {
    const p = lessons.get(lessonId) ?? fresh(lessonId, e.occurredAt);
    switch (e.type as EventType) {
      case 'lesson.started':
        if (p.status !== 'completed') p.status = 'in-progress';
        break;
      case 'lesson.completed':
        p.status = 'completed';
        p.completions++;
        p.everCompleted = true;
        break;
      case 'lesson.reset':
        p.status = 'not-started';
        p.completions = 0;
        break;
    }
    p.lastActivityAt = e.occurredAt;
    lessons.set(lessonId, p);
  }

  return {
    // Stable key order, so equal inputs give equal output also when serialized.
    lessons: Object.fromEntries([...lessons].sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0))),
    skills,
    onboardingDone,
    featureNotices: [...features].sort(),
    releaseSeen,
  };
}

/**
 * The highest version of the rejected `release.seen` events with a valid payload, or null (spec
 * section 2.1, rule 3). `rebuildProgress` skips rejected events. Only the popup and the write
 * decision of rule 4 read this value.
 */
export function rejectedRelease(events: Iterable<UserEvent>): string | null {
  let highest: string | null = null;
  for (const e of events) {
    if (!e.rejected || e.type !== 'release.seen' || !isKnown(e)) continue;
    const version = readReleaseVersion(e.payload);
    if (version !== null) highest = higherRelease(highest, version);
  }
  return highest;
}

/** Lessons that were ever completed, also before a reset (progress spec section 4, rule 3). */
export function completedLessons(lessons: Progress['lessons']): Set<string> {
  return new Set(
    Object.values(lessons)
      .filter((p) => p.everCompleted)
      .map((p) => p.lessonId),
  );
}
