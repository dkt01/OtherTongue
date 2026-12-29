/**
 * The guard of /review (docs/specs/review-portal.md section 8, rule 2). The answer to the queue
 * request says who may see the page: the API checks the session, then the reviewer role.
 */
import {
  acceptTerms,
  client,
  reviewQueue,
  type ReviewItems,
  type ReviewItemsData,
  type ReviewItemsErrors,
  type ReviewItemsResponses,
  type ReviewQueue,
} from '../api/client';
import { errorCode, TIMEOUT_MS, type Answer } from '../auth/api';
import { UpdateNeededError } from '../pwa/update-needed.svelte';
import { TERMS_VERSION } from './notice';

/**
 * What the guard shows. `signIn`: the server has no session. `updateNeeded`: the server refuses
 * this build, and the "Update needed" notice tells the person what to do.
 */
export type ReviewState =
  | { kind: 'offline' }
  | { kind: 'error' }
  | { kind: 'signIn' }
  | { kind: 'notReviewer' }
  | { kind: 'outdated' }
  | { kind: 'updateNeeded' }
  | { kind: 'notice'; queue: ReviewQueue; changed: boolean }
  | { kind: 'ready'; queue: ReviewQueue };

export type SendQueue = (options: { signal: AbortSignal }) => PromiseLike<Answer>;
export type SendTerms = (options: {
  body: { terms_version: string };
  signal: AbortSignal;
}) => PromiseLike<Answer>;

/**
 * Why the server refused the request, for the refusals that have their own screen or notice.
 * `null` for every other answer.
 */
export function refused({
  response,
  error,
}: Answer): 'signIn' | 'notReviewer' | 'updateNeeded' | null {
  // The first refusal of an old build is a response. After it, no request leaves the app.
  if (error instanceof UpdateNeededError || errorCode(error) === 'update_required') {
    return 'updateNeeded';
  }
  if (response?.status === 401) return 'signIn';
  return response?.status === 403 && errorCode(error) === 'forbidden' ? 'notReviewer' : null;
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
  const kind = refused(answer);
  if (kind) return { kind };
  if (!response) return { kind: online() ? 'error' : 'offline' };
  return response.ok && isQueue(data) ? state(data) : { kind: 'error' };
}

export type Saved = 'saved' | 'failed' | 'signIn' | 'notReviewer' | 'outdated' | 'updateNeeded';

/** The agree tap. It sends the version of the text that the screen showed. */
export async function saveAcceptance(send: SendTerms = acceptTerms): Promise<Saved> {
  const answer = await send({
    body: { terms_version: TERMS_VERSION },
    signal: AbortSignal.timeout(TIMEOUT_MS),
  });
  const { response, error } = answer;
  if (response?.status === 204) return 'saved';
  if (errorCode(error) === 'invalid_terms_version') return 'outdated';
  return refused(answer) ?? 'failed';
}

/** `gone`: the assignment is not there for this user, so the queue is out of date. */
export type ItemsState =
  | { kind: 'offline' | 'error' | 'signIn' | 'notReviewer' | 'updateNeeded' | 'gone' }
  | { kind: 'ready'; set: ReviewItems };

export type SendItems = (options: {
  path: { assignment_id: string };
  signal: AbortSignal;
}) => PromiseLike<Answer>;

/**
 * The items route, on the generated client and its types. The generated `reviewItems` would land
 * in the initial chunk, which has a small budget.
 */
const reviewItems: SendItems = (options) =>
  client.get<ReviewItemsResponses, ReviewItemsErrors>({
    url: '/api/v1/review/assignments/{assignment_id}/items' satisfies ReviewItemsData['url'],
    ...options,
  });

function isSet(data: unknown, assignmentId: string): data is ReviewItems {
  const set = data as Partial<ReviewItems> | null | undefined;
  return (
    set?.assignment_id === assignmentId && Array.isArray(set.intro) && Array.isArray(set.items)
  );
}

/** All items of one assignment, in one response (section 2.4). */
export async function loadItems(
  assignmentId: string,
  online: () => boolean = () => navigator.onLine,
  send: SendItems = reviewItems,
): Promise<ItemsState> {
  const answer = await send({
    path: { assignment_id: assignmentId },
    signal: AbortSignal.timeout(TIMEOUT_MS),
  });
  const { response, data } = answer;
  const kind = refused(answer);
  if (kind) return { kind };
  if (!response) return { kind: online() ? 'error' : 'offline' };
  if (response.status === 404) return { kind: 'gone' };
  return response.ok && isSet(data, assignmentId)
    ? { kind: 'ready', set: data }
    : { kind: 'error' };
}
