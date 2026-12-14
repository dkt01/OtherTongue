/**
 * The 2 sync routes (docs/specs/sync.md), through the generated client, with one result shape.
 * A failure says what the loop does next (ADR-0002, "Sync protocol").
 */
import {
  pullEvents,
  pushEvents,
  type NewEvent,
  type PullResponse,
  type PushResponse,
  type StoredEvent,
} from '../api/client';
import { UpdateNeededError } from '../pwa/update-needed.svelte';

/** A request that takes longer counts as a network error. */
export const TIMEOUT_MS = 30_000;

export type Stop =
  /** HTTP 401: stop, keep the outbox, ask for a sign-in. */
  | { kind: 'unauthenticated' }
  /** HTTP 410 `account_deleted`: stop and delete the database of the user. */
  | { kind: 'deleted' }
  /** `update_required`: stop, do not retry (ADR-0015 section 5). */
  | { kind: 'update' }
  /**
   * Everything else: keep the outbox and try again. `retryAfter` is in seconds. `tooLarge`:
   * HTTP 413, so a push tries a smaller batch.
   */
  | { kind: 'retry'; retryAfter?: number; tooLarge?: boolean };

export type Answer<T> = { ok: true; value: T } | { ok: false; stop: Stop };

export interface SyncApi {
  push(events: NewEvent[], signal: AbortSignal): Promise<Answer<PushResponse>>;
  pull(after: number, signal: AbortSignal): Promise<Answer<PullResponse>>;
}

interface Raw {
  data?: unknown;
  error?: unknown;
  response?: Response;
}

export function classify({ error, response }: Raw): Stop {
  if (!response) return error instanceof UpdateNeededError ? { kind: 'update' } : { kind: 'retry' };
  const code = (error as { error?: unknown } | undefined)?.error;
  if (response.status === 401) return { kind: 'unauthenticated' };
  // The body must say so: this answer deletes data.
  if (response.status === 410 && code === 'account_deleted') return { kind: 'deleted' };
  if (response.status === 400 && code === 'update_required') return { kind: 'update' };
  if (response.status === 413) return { kind: 'retry', tooLarge: true };
  const seconds = Number(response.headers.get('Retry-After'));
  return seconds > 0 ? { kind: 'retry', retryAfter: seconds } : { kind: 'retry' };
}

/** An abort signal that also aborts after `TIMEOUT_MS`. `AbortSignal.any` is too new. */
function bounded(signal: AbortSignal) {
  const controller = new AbortController();
  const abort = () => controller.abort();
  const timer = setTimeout(abort, TIMEOUT_MS);
  if (signal.aborted) abort();
  signal.addEventListener('abort', abort, { once: true });
  const done = () => {
    clearTimeout(timer);
    signal.removeEventListener('abort', abort);
  };
  return { signal: controller.signal, done };
}

async function call<T>(
  signal: AbortSignal,
  send: (signal: AbortSignal) => PromiseLike<Raw>,
  isValue: (data: unknown) => data is T,
): Promise<Answer<T>> {
  const bound = bounded(signal);
  try {
    const raw = await send(bound.signal);
    if (!raw.response?.ok) return { ok: false, stop: classify(raw) };
    // A body of another shape (a proxy page, for example) changes nothing.
    return isValue(raw.data)
      ? { ok: true, value: raw.data }
      : { ok: false, stop: { kind: 'retry' } };
  } finally {
    bound.done();
  }
}

const isPushResponse = (data: unknown): data is PushResponse => {
  const body = data as Partial<PushResponse> | null | undefined;
  return (
    Array.isArray(body?.accepted) && Array.isArray(body.duplicates) && Array.isArray(body.rejected)
  );
};

/** True if the event has what the app reads. */
const isStoredEvent = (e: Partial<StoredEvent> | null | undefined) =>
  typeof e?.id === 'string' &&
  typeof e.userId === 'string' &&
  typeof e.type === 'string' &&
  typeof e.occurredAt === 'string' &&
  typeof e.payload === 'object' &&
  Number.isSafeInteger(e.serverSeq);

const isPullResponse = (data: unknown): data is PullResponse => {
  const body = data as Partial<PullResponse> | null | undefined;
  return (
    Array.isArray(body?.events) &&
    body.events.every(isStoredEvent) &&
    Number.isSafeInteger(body.cursor) &&
    typeof body.hasMore === 'boolean'
  );
};

export const syncApi: SyncApi = {
  push: (events, signal) =>
    call(signal, (s) => pushEvents({ body: { events }, signal: s }), isPushResponse),
  pull: (after, signal) =>
    call(signal, (s) => pullEvents({ query: { after }, signal: s }), isPullResponse),
};
