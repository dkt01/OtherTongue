/**
 * The guard of /review (docs/specs/review-portal.md section 8, rule 2). The queue answers who
 * may see the page: the API checks the session, then the reviewer role.
 */
import { acceptTerms, reviewQueue, type ReviewQueue } from '../api/client';
import { TERMS_VERSION } from './notice';

/** A request that takes longer counts as "no connection", so no screen waits for ever. */
const TIMEOUT_MS = 20_000;

/** What the guard shows. `signIn`: the server has no session. */
export type ReviewState =
  | { kind: 'offline' }
  | { kind: 'error' }
  | { kind: 'signIn' }
  | { kind: 'notReviewer' }
  | { kind: 'outdated' }
  | { kind: 'notice'; queue: ReviewQueue; changed: boolean }
  | { kind: 'ready'; queue: ReviewQueue };

interface Answer {
  data?: unknown;
  error?: unknown;
  response?: Response;
}

export type SendQueue = (options: { signal: AbortSignal }) => PromiseLike<Answer>;
export type SendTerms = (options: {
  body: { terms_version: string };
  signal: AbortSignal;
}) => PromiseLike<Answer>;

const code = (error: unknown) => (error as { error?: unknown } | undefined)?.error;

/** `null`: the status says nothing about who the user is. */
function refused({ response, error }: Answer): 'signIn' | 'notReviewer' | null {
  if (response?.status === 401) return 'signIn';
  return response?.status === 403 && code(error) === 'forbidden' ? 'notReviewer' : null;
}

/** A proxy or a captive portal can answer 200 with another body. */
function isQueue(data: unknown): data is ReviewQueue {
  const queue = data as Partial<ReviewQueue> | null | undefined;
  return (
    typeof queue?.terms?.accepted === 'boolean' &&
    typeof queue.terms.current_version === 'string' &&
    Array.isArray(queue.assignments)
  );
}

/**
 * A reviewer can answer only with accepted terms. So a reviewer with answers who has not
 * accepted the current version accepted an earlier one.
 */
function state(queue: ReviewQueue): ReviewState {
  const { terms, assignments } = queue;
  if (terms.accepted) return { kind: 'ready', queue };
  // This app holds the text of another version: the server refuses it.
  if (terms.current_version !== TERMS_VERSION) return { kind: 'outdated' };
  const changed = assignments.some((a) => a.answered + a.skipped + a.exported > 0);
  return { kind: 'notice', queue, changed };
}

export async function loadQueue(
  online: () => boolean = () => navigator.onLine,
  send: SendQueue = reviewQueue,
): Promise<ReviewState> {
  const answer = await send({ signal: AbortSignal.timeout(TIMEOUT_MS) });
  const { response, data } = answer;
  if (!response) return { kind: online() ? 'error' : 'offline' };
  const kind = refused(answer);
  if (kind) return { kind };
  return response.ok && isQueue(data) ? state(data) : { kind: 'error' };
}

export type Saved = 'saved' | 'failed' | 'signIn' | 'notReviewer' | 'outdated';

/** The agree tap. It sends the version of the text that the screen showed. */
export async function saveAcceptance(send: SendTerms = acceptTerms): Promise<Saved> {
  const answer = await send({
    body: { terms_version: TERMS_VERSION },
    signal: AbortSignal.timeout(TIMEOUT_MS),
  });
  const { response, error } = answer;
  if (response?.status === 204) return 'saved';
  if (code(error) === 'invalid_terms_version') return 'outdated';
  return refused(answer) ?? 'failed';
}
