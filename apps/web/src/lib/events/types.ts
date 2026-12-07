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
  /** Client clock, ISO 8601 UTC as `Date.toISOString()` writes it; can be wrong. */
  occurredAt: string;
  /** Item IDs, numbers and enum values only. No free text (it can be personal data). */
  payload: Record<string, unknown>;
  /** Set by the server. */
  serverSeq?: number;
  /** Set when the server rejects the event for good. The fold skips such an event. */
  rejected?: string;
}

/** An event that the server has not acknowledged yet. */
export interface OutboxRow {
  /** Same as `UserEvent.id`. */
  id: string;
  attempts: number;
  lastError?: string;
}

export interface KvRow {
  key: string;
  value: unknown;
}
