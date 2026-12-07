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
   * The server rejected the event for good (ADR-0002, "Rejected events"). The sync loop
   * (bead OtherTongue-uei.47) sets it; nothing does yet. The fold skips such an event.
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
 * The events that this app version writes and folds, with the payload version of each.
 * The payloads are provisional: bead OtherTongue-6l7.26 decides the stored names and fields.
 */
export const EVENT_VERSIONS = {
  'lesson.started': 1,
  'lesson.completed': 1,
  'lesson.reset': 1,
} as const;

export type EventType = keyof typeof EVENT_VERSIONS;

export type EventInput =
  | { type: 'lesson.started'; payload: { lessonId: string } }
  /** The lesson engine gives no score yet. */
  | { type: 'lesson.completed'; payload: { lessonId: string; score?: number } }
  | { type: 'lesson.reset'; payload: { lessonId: string } };
