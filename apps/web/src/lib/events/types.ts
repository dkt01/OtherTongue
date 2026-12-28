import type { SrsReviewedPayload } from '../srs/payload';

/** Local storage shapes of the user event log (ADR-0002, "User event log"). */
export interface UserEvent {
  /** UUIDv7, made on the client; the idempotency key. */
  id: string;
  userId: string;
  /** Random UUID for each install. Sync and idempotency only, never analytics. */
  deviceId: string;
  type: string;
  /** Payload schema version for this type. */
  v: number;
  /** Client clock, ISO 8601 UTC with `Z`; can be wrong. */
  occurredAt: string;
  /** Item IDs, numbers and enum values only. No free text (it can be personal data). */
  payload: Record<string, unknown>;
  /** Set by the server. */
  serverSeq?: number;
  /**
   * The server rejected the event for good (ADR-0002, "Rejected events"). The sync sets the
   * reason here (lib/sync/engine.ts). The fold skips such an event.
   */
  rejected?: string;
}

/** An event that the server has not acknowledged yet. */
export interface OutboxRow {
  /** Same as `UserEvent.id`. */
  id: string;
  attempts: number;
  lastError?: string;
}

/**
 * The events that this app version writes and folds, with the payload version of each
 * (docs/specs/progress.md section 1).
 */
export const EVENT_VERSIONS = {
  'lesson.started': 1,
  'lesson.completed': 1,
  'lesson.reset': 1,
  'srs.reviewed': 1,
  'onboarding.done': 1,
  'feature.unlocked': 1,
  'release.seen': 1,
  'setting.changed': 1,
} as const;

export type EventType = keyof typeof EVENT_VERSIONS;

/** The values of `feature.unlocked` v1. A new value needs a new `v` (spec section 2, rule 7). */
export type FeatureId = 'dictionary';

/** The settings that sync in the account (spec section 2.2). */
export interface LearnerSettings {
  dailyGoal: 0 | 10 | 20 | 30;
  showDayCount: boolean;
  dayNoteSeen: boolean;
}

/** A `setting.changed` v1 payload: exactly one setting. No event holds `dayNoteSeen: false`. */
export type SettingChange =
  { dailyGoal: LearnerSettings['dailyGoal'] } | { showDayCount: boolean } | { dayNoteSeen: true };

/**
 * What a caller may append. Each payload is exactly a schema of the spec, section 2: no extra
 * field, no free text and no score. A `srs.reviewed` payload with `variant` is written as v2.
 */
export type EventInput =
  | { type: 'lesson.started'; payload: { lessonId: string } }
  | { type: 'lesson.completed'; payload: { lessonId: string } }
  | { type: 'lesson.reset'; payload: { lessonId: string } }
  | { type: 'srs.reviewed'; payload: SrsReviewedPayload }
  | { type: 'onboarding.done'; payload: Record<string, never> }
  | { type: 'feature.unlocked'; payload: { feature: FeatureId } }
  /** Write it with `markReleaseSeen` (release-seen.ts), which adds no second event. */
  | { type: 'release.seen'; payload: { version: string } }
  /** Write it with `saveSetting` (learner-settings.ts), which sets its time and may write none. */
  | { type: 'setting.changed'; payload: SettingChange };
