/**
 * The unsent answers and comments of the review portal, and the loop that sends them
 * (docs/specs/review-portal.md section 8, rules 4 to 9 and 13). All of it is in memory: there is
 * no database on the device, and the entries go when the page closes.
 *
 * Each entry is in a chain: the answers of one pair (assignment and item), or its comments. A
 * chain sends one entry at a time, in the order of the taps. An answer chain holds at most one
 * sent entry and, behind it, at most one that was never sent.
 *
 * `store.svelte.ts` makes the one outbox of the app. The tests make their own, with a stub API.
 */
import { SvelteMap, SvelteSet } from 'svelte/reactivity';
import type { AnswerBody, CommentBody } from '../api/client';
import { errorCode, TIMEOUT_MS, type Answer } from '../auth/api';
import { unsentCount, type HeldReview, type Unsent } from '../auth/review-unsent';
import { UpdateNeededError } from '../pwa/update-needed.svelte';
import type { AudioFields } from './audio';
import { checkText, type TextProblem } from './text-rules';

/** Why an entry that stays in the store was not sent. */
export type FailReason = 'network' | 'server' | 'signIn' | 'terms' | 'rateLimited' | 'update';

/**
 * What a card or a comment shows. `held`: a Not sure or a Skip that Undo can still take back.
 * With `retry: false`, the entry left the store after the error `code`.
 */
export type SendState =
  | { state: 'held' | 'sending' | 'sent' }
  | { state: 'notSent'; retry: true; reason: FailReason }
  | { state: 'notSent'; retry: false; code: string };

export type AnswerState = SendState & { key: string; body: AnswerBody };
export type CommentState = SendState & { key: string; body: CommentBody };

export interface AnswerDraft {
  assignmentId: string;
  itemId: string;
  kind: AnswerBody['kind'];
  /** The verdict and the scores of the kind `audio`. */
  audio?: AudioFields;
  /** Undo can take a "Not sure" or a "Skip" back before it goes. False: it goes at once. */
  hold?: boolean;
  /**
   * The keys of answers that the server must have before this one goes (ADR-0019 section 5). A
   * newer answer of the same pair takes the place of a key that was never sent. After an Undo of
   * one of them, this answer is not sent.
   */
  after?: readonly string[];
  /** One of the choices of the item, for the kind `choice`. */
  choice?: string;
  /** As typed. */
  text?: string;
  /** The `client_answer_id` of the answer that the card showed from the items route, or null. */
  shown: string | null;
}

export interface CommentDraft {
  assignmentId: string;
  itemId: string;
  /** As typed. */
  text: string;
}

export type Made = { ok: true; key: string } | { ok: false; problem: TextProblem };

/** What the page must do after a response. */
export type OutboxEvent =
  /** Read the queue again. */
  | { type: 'queue' }
  /** Read the items of the assignment again. */
  | { type: 'items'; assignmentId: string }
  /** The terms changed: show the notice. After the agree tap, call `termsAccepted`. */
  | { type: 'terms' }
  /** The role was revoked. */
  | { type: 'notReviewer' };

export interface OutboxDeps {
  saveAnswer: (key: string, body: AnswerBody, signal: AbortSignal) => PromiseLike<Answer>;
  saveComment: (key: string, body: CommentBody, signal: AbortSignal) => PromiseLike<Answer>;
  /** The user of the session on the server. `null`: no session. `undefined`: no answer. */
  session: () => Promise<string | null | undefined>;
  /** The signed-in user of the app. */
  currentUser: () => string | null;
  /** The session ended, or it is of another user: the app checks it. */
  sessionChanged: () => void;
  newKey: () => string;
  /** The number of entries changed. */
  heldChanged?: (count: number) => void;
}

type Entry = {
  key: string;
  userId: string;
  chain: string;
  seq: number;
  status: 'held' | 'queued' | 'sending' | 'failed';
  /** A request with this key left the app. */
  attempted: boolean;
  reason?: FailReason;
  /** It waits while the store holds one of these keys. */
  after?: readonly string[];
} & ({ type: 'answer'; body: AnswerBody } | { type: 'comment'; body: CommentBody });

/** An entry that left the store: confirmed by the server, or refused. */
type Settled = {
  key: string;
  chain: string;
  seq: number;
  state: SendState;
  body: AnswerBody | CommentBody;
  /** When it got this state, for `mark`. */
  order: number;
};

/** Wait after a `429` with no `Retry-After`: one window of the limit (section 2.9). */
const RETRY_AFTER_S = 60;
/** The longest wait that a `Retry-After` can ask for. */
const MAX_RETRY_AFTER_S = 3600;

const CLIENT_FAULTS = new Set([
  'bad_origin',
  'invalid_path',
  'invalid_json',
  'payload_too_large',
  'unsupported_media_type',
  'invalid_body',
  'idempotency_conflict',
]);

/** After these, the items are not what the client thinks. */
const READ_ITEMS = new Set([
  'item_exported',
  'item_not_exported',
  'idempotency_conflict',
  'invalid_choice',
  'set_closed',
]);

const chainOf = (type: Entry['type'], assignmentId: string, itemId: string) =>
  `${type}:${assignmentId}/${itemId}`;

export function createOutbox(deps: OutboxDeps) {
  let entries = $state<Entry[]>([]);
  const settled = new SvelteMap<string, Settled>();
  let lost = $state.raw<Unsent | null>(null);
  /** The key of the last confirmed answer of each chain. */
  const confirmed = new SvelteMap<string, string>();
  /** Keys that a confirmed answer replaced. A card that shows one is out of date. */
  const replaced = new SvelteSet<string>();
  const inflight = new SvelteMap<string, Promise<void>>();
  const listeners = new SvelteSet<(event: OutboxEvent) => void>();
  /** Whose entries and keys these are. */
  let owner: string | null = null;
  let seq = 0;
  let settles = 0;
  /** The server refuses this build: nothing goes out until the page loads again. */
  let stopped = false;
  /** The server waits for the agree tap. */
  let terms = false;
  let rateTimer: ReturnType<typeof setTimeout> | undefined;

  const find = (key: string) => entries.find((entry) => entry.key === key);
  const chain = (name: string) => entries.filter((entry) => entry.chain === name);
  const heads = () =>
    entries.filter((entry, i) => entries.findIndex((other) => other.chain === entry.chain) === i);
  const emit = (event: OutboxEvent) => listeners.forEach((listener) => listener(event));
  const changed = () => deps.heldChanged?.(entries.length);
  const unsent = (): Unsent => {
    const comments = entries.filter((entry) => entry.type === 'comment').length;
    return { answers: entries.length - comments, comments };
  };

  function remove(key: string) {
    entries = entries.filter((entry) => entry.key !== key);
    changed();
  }

  function fail(entry: Entry, reason: FailReason) {
    entry.status = 'failed';
    entry.reason = reason;
  }

  function clear() {
    clearTimeout(rateTimer);
    rateTimer = undefined;
    terms = false;
    entries = [];
    settled.clear();
    confirmed.clear();
    replaced.clear();
    lost = null;
    owner = null;
    changed();
  }

  function seeUser(userId: string) {
    if (owner === null || owner === userId) return;
    const count = unsent();
    const before = lost;
    clear();
    const sum = {
      answers: count.answers + (before?.answers ?? 0),
      comments: count.comments + (before?.comments ?? 0),
    };
    lost = unsentCount(sum) ? sum : null;
  }

  const blocked = (entry: Entry) => entry.after?.some((key) => find(key) !== undefined) ?? false;

  function dispatch(entry: Entry) {
    if (stopped) return fail(entry, 'update');
    // An entry goes only while the session user is its user.
    if (entry.userId !== deps.currentUser()) return;
    entry.status = 'sending';
    entry.attempted = true;
    entry.reason = undefined;
    const { key } = entry;
    inflight.set(
      key,
      send(entry)
        .then((answer) => settle(key, answer))
        .finally(() => inflight.delete(key)),
    );
  }

  async function send(entry: Entry): Promise<Answer> {
    const signal = AbortSignal.timeout(TIMEOUT_MS);
    try {
      return entry.type === 'answer'
        ? await deps.saveAnswer(entry.key, $state.snapshot(entry.body), signal)
        : await deps.saveComment(entry.key, $state.snapshot(entry.body), signal);
    } catch (error) {
      return { error };
    }
  }

  /** Sends the first entry of each chain that waits for nothing. */
  function pump() {
    if (stopped || terms || rateTimer !== undefined) return;
    for (const head of heads()) if (head.status === 'queued' && !blocked(head)) dispatch(head);
  }

  /** Puts the entries that failed for one reason back in line. */
  function requeue(reason: FailReason) {
    for (const entry of entries) {
      if (entry.status === 'failed' && entry.reason === reason) entry.status = 'queued';
    }
    pump();
  }

  function confirm(entry: Entry, data: unknown) {
    const latest = (data as { latest?: unknown }).latest !== false;
    remove(entry.key);
    if (entry.type === 'answer') {
      if (entry.body.replaces) replaced.add(entry.body.replaces);
      if (latest) confirmed.set(entry.chain, entry.key);
      else {
        confirmed.delete(entry.chain);
        replaced.add(entry.key);
      }
    }
    record(entry, latest ? { state: 'sent' } : null);
    if (!latest) emit({ type: 'items', assignmentId: entry.body.assignment_id });
    // The server took an entry, so the terms are accepted, maybe in another tab.
    terms = false;
    requeue('terms');
  }

  /** The last word on an entry that left the store. A pair has one for its answers. */
  function record(entry: Entry, state: SendState | null) {
    const id = entry.type === 'answer' ? entry.chain : entry.key;
    if (!state) return void settled.delete(id);
    const { key, chain: name, seq: at } = entry;
    const body = $state.snapshot(entry.body);
    settled.set(id, { key, chain: name, seq: at, state, body, order: ++settles });
  }

  /** The entry leaves the store with no Retry. The answer that waits takes its `replaces`. */
  function drop(entry: Entry, code: string) {
    const next = chain(entry.chain)[1];
    if (next?.type === 'answer' && entry.type === 'answer')
      next.body.replaces = entry.body.replaces;
    record(entry, { state: 'notSent', retry: false, code });
    remove(entry.key);
    // An answer that waited for this one must not go without it.
    for (const next of entries.filter((each) => each.after?.includes(entry.key))) drop(next, code);
    // The code only, never a text.
    if (CLIENT_FAULTS.has(code)) console.warn('review: the server refused a request', code);
    if (code === 'not_found') emit({ type: 'queue' });
    if (READ_ITEMS.has(code)) emit({ type: 'items', assignmentId: entry.body.assignment_id });
    pump();
  }

  async function settle(key: string, answer: Answer): Promise<void> {
    let entry = find(key);
    // The store was cleared while the request was out.
    if (!entry) return;
    const { response, data, error } = answer;
    const status = response?.status;
    const code = errorCode(error);

    if (error instanceof UpdateNeededError || code === 'update_required') {
      stopped = true;
      for (const each of entries) if (each.status !== 'held') fail(each, 'update');
      return;
    }
    if (status === undefined) return fail(entry, 'network');
    if (status >= 500) return fail(entry, 'server');
    if (response!.ok) {
      // A proxy or a captive portal can answer 200 with another body.
      const field = entry.type === 'answer' ? 'client_answer_id' : 'client_comment_id';
      const saved = (data as Record<string, unknown> | undefined)?.[field] === key;
      return saved ? confirm(entry, data) : fail(entry, 'network');
    }
    // These depend on who the session is, and another tab can change that.
    if (status === 401 || status === 403 || status === 404) {
      const session = await deps.session();
      entry = find(key);
      if (!entry) return;
      if (session && session !== entry.userId) {
        seeUser(session);
        return deps.sessionChanged();
      }
      if (session === null || status === 401) {
        fail(entry, 'signIn');
        return deps.sessionChanged();
      }
      if (session === undefined) return fail(entry, 'network');
    }
    if (status === 429) {
      fail(entry, 'rateLimited');
      const asked = Number(response!.headers.get('Retry-After')) || RETRY_AFTER_S;
      const seconds = Math.min(Math.max(asked, 1), MAX_RETRY_AFTER_S);
      clearTimeout(rateTimer);
      rateTimer = setTimeout(() => {
        rateTimer = undefined;
        requeue('rateLimited');
      }, seconds * 1000);
      return;
    }
    if (status === 403 && code === 'terms_required') {
      fail(entry, 'terms');
      terms = true;
      return emit({ type: 'terms' });
    }
    if (status === 403 && code === 'forbidden') {
      clear();
      return emit({ type: 'notReviewer' });
    }
    drop(entry, typeof code === 'string' ? code : 'unknown');
  }

  /** Ends the Undo of each held answer, except in the chains `keep`, so that the answer goes. */
  function release(...keep: string[]) {
    for (const entry of entries) {
      if (entry.status !== 'held' || keep.includes(entry.chain)) continue;
      if (stopped) fail(entry, 'update');
      else entry.status = 'queued';
    }
    pump();
  }

  /** The signed-in user, after the entries of an earlier one went. */
  function user(): string {
    const userId = deps.currentUser();
    if (!userId) throw new Error('review: no signed-in user');
    seeUser(userId);
    owner = userId;
    return userId;
  }

  function add(entry: Entry) {
    entries.push(entry);
    changed();
    pump();
  }

  function newEntry(chainName: string, userId: string, held: boolean) {
    const status: Entry['status'] = held ? 'held' : stopped ? 'failed' : 'queued';
    return {
      key: deps.newKey(),
      userId,
      chain: chainName,
      seq: ++seq,
      status,
      attempted: false,
      reason: status === 'failed' ? ('update' as const) : undefined,
    };
  }

  /**
   * The `replaces` of the next answer of a chain (rule 6). An answer that was never sent leaves
   * the store, and the new one takes its place.
   */
  function nextReplaces(name: string, shown: string | null): string | null {
    const last = chain(name).at(-1);
    if (last?.type === 'answer' && !last.attempted) {
      remove(last.key);
      return last.body.replaces ?? null;
    }
    if (last) return last.key;
    // The card can be older than what this page sent. The server's newer answer wins.
    const known = confirmed.get(name);
    return known && (shown === null || replaced.has(shown)) ? known : shown;
  }

  /**
   * `card`: the items of the card of this answer. Their held answers stay held until a newer
   * answer of the same item replaces them.
   */
  function answer(draft: AnswerDraft, card: readonly string[] = []): Made {
    const { assignmentId, itemId, kind, shown } = draft;
    let text: string | null = null;
    const needed = kind === 'other' || kind === 'text';
    if (needed || (kind === 'choice' && draft.text?.trim())) {
      const checked = checkText(draft.text ?? '');
      if (!checked.ok) return checked;
      text = checked.text;
    }
    const userId = user();
    const name = chainOf('answer', assignmentId, itemId);
    release(name, ...card.map((id) => chainOf('answer', assignmentId, id)));
    const last = chain(name).at(-1);
    /** The answer that the new one takes out of the store: see `nextReplaces`. */
    const swapped = last && !last.attempted ? last.key : null;
    const replaces = nextReplaces(name, shown);
    const held = draft.hold ?? (kind === 'not_sure' || kind === 'skipped');
    const entry = newEntry(name, userId, held);
    // What waited for the old answer waits for the new one.
    if (swapped) {
      for (const each of entries) {
        each.after = each.after?.map((key) => (key === swapped ? entry.key : key));
      }
    }
    const choice = kind === 'choice' ? (draft.choice ?? null) : null;
    const body = { assignment_id: assignmentId, item_id: itemId, kind, choice, text, replaces };
    const audio = kind === 'audio' ? draft.audio : undefined;
    add({ ...entry, type: 'answer', body: { ...body, ...audio }, after: draft.after });
    return { ok: true, key: entry.key };
  }

  function comment(draft: CommentDraft): Made {
    const checked = checkText(draft.text);
    if (!checked.ok) return checked;
    const { assignmentId, itemId } = draft;
    const userId = user();
    release(chainOf('answer', assignmentId, itemId));
    const entry = newEntry(chainOf('comment', assignmentId, itemId), userId, false);
    const body = { assignment_id: assignmentId, item_id: itemId, text: checked.text };
    add({ ...entry, type: 'comment', body });
    return { ok: true, key: entry.key };
  }

  /** Takes back the held Not sure or Skip of a pair. Nothing goes to the server. */
  function undo(assignmentId: string, itemId: string): boolean {
    const held = chain(chainOf('answer', assignmentId, itemId)).find((e) => e.status === 'held');
    if (!held) return false;
    remove(held.key);
    // An approve that waited for this removal must not go: the old approve can still stand.
    for (const each of entries.filter((entry) => entry.after?.includes(held.key))) {
      drop(each, 'removal_undone');
    }
    pump();
    return true;
  }

  /** The Retry of a pair: the same keys and the same bodies, in their order. */
  function retry(assignmentId: string, itemId: string) {
    release(chainOf('answer', assignmentId, itemId));
    for (const type of ['answer', 'comment'] as const) {
      const head = chain(chainOf(type, assignmentId, itemId))[0];
      if (head?.status !== 'failed' || stopped || blocked(head)) continue;
      dispatch(head);
    }
  }

  /** The state of the newest entry of a chain, which its first entry can hold back. */
  function stateOf(head: Entry, entry: Entry): SendState {
    if (entry.status === 'held') return { state: 'held' };
    return head.status === 'failed'
      ? { state: 'notSent', retry: true, reason: head.reason! }
      : { state: 'sending' };
  }

  /** `null`: this page sent nothing for the pair, so the card shows what the server gave. */
  function answerState(assignmentId: string, itemId: string): AnswerState | null {
    const name = chainOf('answer', assignmentId, itemId);
    const list = chain(name);
    const newest = list.at(-1);
    if (newest) {
      const { key, body } = newest;
      return { ...stateOf(list[0]!, newest), key, body: body as AnswerBody };
    }
    const last = settled.get(name);
    return last ? { ...last.state, key: last.key, body: last.body as AnswerBody } : null;
  }

  /** The comments of a pair that this page made, in their order. */
  function comments(assignmentId: string, itemId: string): CommentState[] {
    const name = chainOf('comment', assignmentId, itemId);
    const list = chain(name);
    const open = list.map((entry) => ({
      seq: entry.seq,
      comment: { ...stateOf(list[0]!, entry), key: entry.key, body: entry.body },
    }));
    const done = [...settled.values()]
      .filter((last) => last.chain === name)
      .map((last) => ({
        seq: last.seq,
        comment: { ...last.state, key: last.key, body: last.body },
      }));
    return [...done, ...open].sort((a, b) => a.seq - b.seq).map((c) => c.comment as CommentState);
  }

  /** Tries each entry once, in the order of rule 6 (rule 13). */
  async function sendAll(): Promise<Unsent> {
    release();
    const tried = new SvelteSet<string>();
    for (;;) {
      const next = heads().filter((head) => !tried.has(head.key) && !blocked(head));
      if (next.length === 0) return unsent();
      await Promise.all(
        next.map((head) => {
          tried.add(head.key);
          if (head.status !== 'sending') dispatch(head);
          return inflight.get(head.key);
        }),
      );
    }
  }

  const held: Omit<HeldReview, 'unsent'> = {
    sendAll,
    seeUser,
    resume: () => requeue('signIn'),
    clear,
  };

  return {
    ...held,
    answer,
    comment,
    undo,
    retry,
    answerState,
    comments,
    /** The reviewer did something else: a held answer of another pair goes (rule 7). */
    actedOn: (assignmentId: string, itemId?: string) =>
      release(...(itemId === undefined ? [] : [chainOf('answer', assignmentId, itemId)])),
    /** The browser has a connection again: each entry that got no response goes again. */
    online: () => requeue('network'),
    /** The page became hidden: every held answer goes. */
    releaseHeld: () => release(),
    termsAccepted() {
      terms = false;
      requeue('terms');
    },
    /** Take this before a read of the items, for `forgetSettled`. */
    mark: () => settles,
    /**
     * The items of the assignment were read again, so they are newer than what settled before
     * the read began (`upTo`). A refused comment and a refused text (`invalid_text`) stay: the
     * card and the field still show them. A refused choice goes (section 8, rule 9).
     */
    forgetSettled(assignmentId: string, upTo = settles) {
      for (const [id, last] of settled) {
        if (last.order > upTo || last.body.assignment_id !== assignmentId) continue;
        const { state } = last;
        const refused = state.state === 'notSent' && !state.retry;
        const comment = !('kind' in last.body);
        if (refused && (comment || state.code === 'invalid_text')) continue;
        settled.delete(id);
      }
    },
    subscribe(listener: (event: OutboxEvent) => void): () => void {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
    get unsent() {
      return unsent();
    },
    /** What went with the entries of an earlier user (rule 4), until `dismissLost`. */
    get lost() {
      return lost;
    },
    dismissLost: () => (lost = null),
  };
}

export type Outbox = ReturnType<typeof createOutbox>;
