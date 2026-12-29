/**
 * Reads the clips of the open card into memory (ADR-0019 section 3, rule 5;
 * docs/specs/review-portal.md section 13.7). No prefetch and no cache. At most 4 reads run at a
 * time, and a `429` waits as long as `Retry-After` says.
 */
import { client, type ReviewClipData, type ReviewClipErrors } from '../api/client';
import { errorCode, type Answer } from '../auth/api';
import { UpdateNeededError } from '../pwa/update-needed.svelte';

export type ClipResult =
  | { kind: 'ready'; blob: Blob }
  /** `gone`: the assignment or the item is not there. `closed`: the set takes no more reads. */
  | {
      kind: 'offline' | 'failed' | 'signIn' | 'notReviewer' | 'updateNeeded' | 'closed' | 'gone';
    };

export type SendClip = (options: {
  path: { assignment_id: string; item_id: string };
  signal: AbortSignal;
}) => PromiseLike<Answer>;

/** The generated client and types, without `reviewClip`: see load.ts. */
const reviewClip: SendClip = (options) =>
  client.get<Record<200, Blob>, ReviewClipErrors>({
    url: '/api/v1/review/assignments/{assignment_id}/items/{item_id}/audio' satisfies ReviewClipData['url'],
    parseAs: 'blob',
    ...options,
  });

/** A clip is at most 2 MB, so a weak signal needs more time than a JSON answer. */
const CLIP_TIMEOUT_MS = 60_000;
const MAX_AT_ONCE = 4;
/** A `429` that still comes after this many waits is a failure with a "Retry". */
const MAX_WAITS = 3;
const MAX_WAIT_S = 60;

let running = 0;
const queued: (() => void)[] = [];

/** One of the 4 reads that can run at a time. Returns the call that gives it back. */
async function slot(): Promise<() => void> {
  if (running >= MAX_AT_ONCE) await new Promise<void>((resolve) => queued.push(resolve));
  else running += 1;
  return () => {
    // The slot goes to the next in line, so `running` does not change.
    const next = queued.shift();
    if (next) next();
    else running -= 1;
  };
}

/** Ends early when `signal` aborts. */
const pause = (ms: number, signal: AbortSignal) =>
  new Promise<void>((resolve) => {
    const done = () => {
      clearTimeout(timer);
      resolve();
    };
    const timer = setTimeout(done, ms);
    signal.addEventListener('abort', done, { once: true });
  });

async function read(
  path: { assignment_id: string; item_id: string },
  signal: AbortSignal,
  send: SendClip,
): Promise<Answer> {
  const free = await slot();
  const controller = new AbortController();
  const abort = () => controller.abort();
  const timer = setTimeout(abort, CLIP_TIMEOUT_MS);
  signal.addEventListener('abort', abort, { once: true });
  try {
    // The card closed while this read waited for its turn.
    if (signal.aborted) return {};
    return await send({ path, signal: controller.signal });
  } catch (error) {
    return { error };
  } finally {
    clearTimeout(timer);
    signal.removeEventListener('abort', abort);
    free();
  }
}

export async function loadClip(
  assignmentId: string,
  itemId: string,
  signal: AbortSignal,
  online: () => boolean = () => navigator.onLine,
  send: SendClip = reviewClip,
): Promise<ClipResult> {
  const path = { assignment_id: assignmentId, item_id: itemId };
  for (let waits = 0; ; waits += 1) {
    const { response, data, error } = await read(path, signal, send);
    if (signal.aborted) return { kind: 'failed' };
    const code = errorCode(error);
    if (error instanceof UpdateNeededError || code === 'update_required') {
      return { kind: 'updateNeeded' };
    }
    if (!response) return { kind: online() ? 'failed' : 'offline' };
    if (response.status === 429 && waits < MAX_WAITS) {
      const asked = Number(response.headers.get('Retry-After')) || 1;
      await pause(Math.min(Math.max(asked, 1), MAX_WAIT_S) * 1000, signal);
      if (signal.aborted) return { kind: 'failed' };
      continue;
    }
    if (response.status === 401) return { kind: 'signIn' };
    if (response.status === 403 && code === 'forbidden') return { kind: 'notReviewer' };
    if (response.status === 404) return { kind: code === 'not_found' ? 'gone' : 'failed' };
    if (code === 'set_closed') return { kind: 'closed' };
    // A proxy or a captive portal can answer 200 with a page.
    const audio = data instanceof Blob && data.type.startsWith('audio/');
    return response.ok && audio ? { kind: 'ready', blob: data } : { kind: 'failed' };
  }
}
