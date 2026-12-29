// The send loop with a stub API (docs/specs/review-portal.md section 8, rules 4 to 9 and 13, and
// the test cases of the section).
import { afterEach, describe, expect, it, vi } from 'vitest';
import type { AnswerBody, CommentBody } from '../api/client';
import type { Answer } from '../auth/api';
import { UpdateNeededError } from '../pwa/update-needed.svelte';
import { createOutbox, type AnswerDraft, type OutboxEvent } from './outbox.svelte';

const ASHA = 'user-asha';
const RAVI = 'user-ravi';

type Sent = { key: string; body: AnswerBody | CommentBody };
type Reply = Answer | ((key: string) => Answer | Promise<Answer>);

const reply = (status: number, body?: unknown, headers: Record<string, string> = {}): Answer => ({
  response: new Response(null, { status, headers }),
  data: status < 400 ? body : undefined,
  error: status < 400 ? undefined : body,
});
const refusal = (status: number, error: string, headers = {}) => reply(status, { error }, headers);
const saved = (status: 200 | 201 = 201, latest = true) => {
  return (key: string) =>
    reply(status, { client_answer_id: key, client_comment_id: key, item_id: 'i1', latest });
};
const lostResponse: Answer = { error: new TypeError('Failed to fetch') };

/** A reply that the test gives later. */
function gate() {
  let open!: (value: Reply) => void;
  const wait = new Promise<Reply>((resolve) => (open = resolve));
  const held: Reply = async (key) => {
    const value = await wait;
    return typeof value === 'function' ? value(key) : value;
  };
  return { held, open };
}

/** Each request takes the next reply. With none left, the server stores it. */
function setup() {
  const stub = {
    replies: [] as Reply[],
    sent: [] as Sent[],
    session: ASHA as string | null | undefined,
    user: ASHA as string | null,
    sessionChanged: vi.fn(),
    counts: [] as number[],
    events: [] as OutboxEvent[],
  };
  let keys = 0;
  async function send(key: string, body: AnswerBody | CommentBody): Promise<Answer> {
    stub.sent.push({ key, body });
    const next = stub.replies.shift() ?? saved();
    return typeof next === 'function' ? next(key) : next;
  }
  const outbox = createOutbox({
    saveAnswer: send,
    saveComment: send,
    session: async () => stub.session,
    currentUser: () => stub.user,
    sessionChanged: stub.sessionChanged,
    newKey: () => `key-${++keys}`,
    heldChanged: (count) => stub.counts.push(count),
  });
  outbox.subscribe((event) => stub.events.push(event));
  return { outbox, stub };
}

const draft = (over: Partial<AnswerDraft> = {}): AnswerDraft => ({
  assignmentId: 'a1',
  itemId: 'i1',
  kind: 'choice',
  choice: 'yes',
  shown: null,
  ...over,
});
const other = (itemId: string) => draft({ itemId });
const state = (outbox: ReturnType<typeof setup>['outbox'], itemId = 'i1') =>
  outbox.answerState('a1', itemId);
const settle = () => new Promise((resolve) => setTimeout(resolve, 0));
const replaces = (sent: Sent[]) => sent.map((each) => (each.body as AnswerBody).replaces);
const keys = (sent: Sent[]) => sent.map((each) => each.key);

afterEach(() => {
  vi.useRealTimers();
  vi.restoreAllMocks();
});

describe('an answer', () => {
  it('goes to the server, and then leaves the store', async () => {
    const { outbox, stub } = setup();
    expect(outbox.answer(draft({ shown: 'old' }))).toEqual({ ok: true, key: 'key-1' });
    expect(state(outbox)).toMatchObject({ state: 'sending', key: 'key-1' });
    await settle();
    expect(stub.sent[0]!.body).toEqual({
      assignment_id: 'a1',
      item_id: 'i1',
      kind: 'choice',
      choice: 'yes',
      text: null,
      replaces: 'old',
    });
    expect(state(outbox)).toMatchObject({ state: 'sent' });
    expect(outbox.unsent).toEqual({ answers: 0, comments: 0 });
    expect(stub.counts).toEqual([1, 0]);
  });

  it('stays with Retry after a network failure and a 503, and keeps its key and body', async () => {
    const { outbox, stub } = setup();
    stub.replies.push(lostResponse, refusal(503, 'internal'), saved(201));
    outbox.answer(draft());
    await settle();
    expect(state(outbox)).toMatchObject({ state: 'notSent', retry: true, reason: 'network' });
    outbox.retry('a1', 'i1');
    await settle();
    expect(state(outbox)).toMatchObject({ state: 'notSent', retry: true, reason: 'server' });
    expect(outbox.unsent.answers).toBe(1);
    outbox.retry('a1', 'i1');
    await settle();
    expect(state(outbox)).toMatchObject({ state: 'sent' });
    expect(keys(stub.sent)).toEqual(['key-1', 'key-1', 'key-1']);
    expect(stub.sent[2]!.body).toEqual(stub.sent[0]!.body);
  });

  it('is not sent when the body of a 200 is another one', async () => {
    const { outbox, stub } = setup();
    stub.replies.push(reply(200, '<html>'));
    outbox.answer(draft());
    await settle();
    expect(state(outbox)).toMatchObject({ state: 'notSent', retry: true });
  });

  it('takes a repeat that the server had already as sent', async () => {
    const { outbox, stub } = setup();
    stub.replies.push(lostResponse, saved(200));
    outbox.answer(draft());
    await settle();
    outbox.retry('a1', 'i1');
    await settle();
    expect(state(outbox)).toMatchObject({ state: 'sent' });
    expect(outbox.unsent.answers).toBe(0);
  });

  it('asks to read the items again for a repeat that is not the latest', async () => {
    const { outbox, stub } = setup();
    stub.replies.push(saved(200, false));
    outbox.answer(draft());
    await settle();
    expect(outbox.unsent.answers).toBe(0);
    expect(state(outbox)).toBeNull();
    expect(stub.events).toEqual([{ type: 'items', assignmentId: 'a1' }]);
  });

  it('is not made from a text that gives no answer', async () => {
    const { outbox, stub } = setup();
    const made = outbox.answer(draft({ kind: 'other', text: String.fromCodePoint(0x200c) }));
    expect(made).toEqual({ ok: false, problem: 'noAnswer' });
    await settle();
    expect(stub.sent).toEqual([]);
    expect(outbox.unsent.answers).toBe(0);
  });

  it('takes a text with a choice, and none with an empty field', async () => {
    const { outbox, stub } = setup();
    outbox.answer(draft({ choice: 'no', text: ' we type tatayya ' }));
    outbox.answer(draft({ itemId: 'i2', choice: 'yes', text: '  ' }));
    await settle();
    expect(stub.sent.map((s) => (s.body as AnswerBody).text)).toEqual(['we type tatayya', null]);
  });
});

describe('the order of the answers of a pair', () => {
  it('sends a lost answer again before the change, which is then no fork', async () => {
    const { outbox, stub } = setup();
    stub.replies.push(lostResponse, saved(200));
    outbox.answer(draft({ shown: 'old' }));
    await settle();
    outbox.answer(draft({ choice: 'no' }));
    // The waiting answer shows the state of the earlier one.
    expect(state(outbox)).toMatchObject({ state: 'notSent', retry: true, key: 'key-2' });
    expect(stub.sent).toHaveLength(1);
    outbox.retry('a1', 'i1');
    await settle();
    expect(keys(stub.sent)).toEqual(['key-1', 'key-1', 'key-2']);
    expect(replaces(stub.sent)).toEqual(['old', 'old', 'key-1']);
  });

  it('keeps at most one answer that was never sent, with the replaces of the one it takes', async () => {
    const { outbox, stub } = setup();
    const first = gate();
    stub.replies.push(first.held);
    outbox.answer(draft({ choice: 'yes' }));
    outbox.answer(draft({ choice: 'no' }));
    outbox.answer(draft({ kind: 'other', text: 'maybe' }));
    expect(outbox.unsent.answers).toBe(2);
    first.open(saved());
    await settle();
    expect(keys(stub.sent)).toEqual(['key-1', 'key-3']);
    expect(replaces(stub.sent)).toEqual([null, 'key-1']);
  });

  it('gives the waiting answer the replaces of a refused one', async () => {
    const { outbox, stub } = setup();
    const first = gate();
    stub.replies.push(first.held);
    outbox.answer(draft({ shown: 'old' }));
    outbox.answer(draft({ choice: 'no' }));
    first.open(refusal(422, 'invalid_choice'));
    await settle();
    expect(replaces(stub.sent)).toEqual(['old', 'old']);
    expect(stub.events).toContainEqual({ type: 'items', assignmentId: 'a1' });
  });

  it('gives the next answer after a refused one the replaces of that one', async () => {
    const { outbox, stub } = setup();
    stub.replies.push(saved(), refusal(422, 'invalid_choice'));
    outbox.answer(draft({ shown: 'old' }));
    await settle();
    outbox.answer(draft({ choice: 'no', shown: 'old' }));
    await settle();
    expect(state(outbox)).toMatchObject({ state: 'notSent', retry: false, code: 'invalid_choice' });
    outbox.answer(draft({ shown: 'old' }));
    await settle();
    expect(replaces(stub.sent)).toEqual(['old', 'key-1', 'key-1']);
  });

  it('keeps a newer answer that the card shows, for example from another device', async () => {
    const { outbox, stub } = setup();
    outbox.answer(draft());
    await settle();
    // The card can be older than the send: null, as before it.
    outbox.answer(draft({ choice: 'no', shown: null }));
    await settle();
    outbox.answer(draft({ shown: 'from-the-phone' }));
    await settle();
    expect(replaces(stub.sent)).toEqual([null, 'key-1', 'from-the-phone']);
  });
});

describe('Not sure and Skip', () => {
  const skip = draft({ kind: 'skipped', shown: 'old' });

  it('waits while its Undo shows, and counts as unsent', async () => {
    const { outbox, stub } = setup();
    outbox.answer(skip);
    outbox.actedOn('a1', 'i1');
    await settle();
    expect(stub.sent).toEqual([]);
    expect(state(outbox)).toMatchObject({ state: 'held' });
    expect(outbox.unsent.answers).toBe(1);
  });

  it('sends nothing after Undo, and the next answer has its replaces', async () => {
    const { outbox, stub } = setup();
    outbox.answer(skip);
    expect(outbox.undo('a1', 'i1')).toBe(true);
    expect(state(outbox)).toBeNull();
    outbox.answer(draft({ shown: 'old' }));
    await settle();
    expect(stub.sent).toHaveLength(1);
    expect(stub.sent[0]!.body).toMatchObject({ kind: 'choice', replaces: 'old' });
  });

  it('is deleted by a newer answer of the pair', async () => {
    const { outbox, stub } = setup();
    outbox.answer(skip);
    outbox.answer(draft({ kind: 'not_sure', shown: 'old' }));
    outbox.releaseHeld();
    await settle();
    expect(stub.sent).toHaveLength(1);
    expect(stub.sent[0]!.body).toMatchObject({ kind: 'not_sure', replaces: 'old', choice: null });
  });

  it.each([
    ['an answer on another item', (o: Outbox) => o.answer(other('i2'))],
    ['another item', (o: Outbox) => o.actedOn('a1', 'i2')],
    ['another assignment', (o: Outbox) => o.actedOn('a2')],
    ['a comment on another item', (o: Outbox) => o.comment({ ...other('i2'), text: 'hm' })],
    ['a Retry on another item', (o: Outbox) => o.retry('a1', 'i2')],
    ['a hidden page', (o: Outbox) => o.releaseHeld()],
  ])('is sent at %s', async (_, act) => {
    const { outbox, stub } = setup();
    outbox.answer(skip);
    act(outbox);
    await settle();
    expect(stub.sent[0]!.body).toMatchObject({ kind: 'skipped', replaces: 'old' });
    expect(outbox.undo('a1', 'i1')).toBe(false);
  });

  type Outbox = ReturnType<typeof setup>['outbox'];
});

describe('an error', () => {
  it('keeps the entry after a 401, and asks the app to check the session', async () => {
    const { outbox, stub } = setup();
    stub.session = null;
    stub.replies.push(refusal(401, 'unauthenticated'));
    outbox.answer(draft());
    await settle();
    expect(state(outbox)).toMatchObject({ state: 'notSent', retry: true, reason: 'signIn' });
    expect(stub.sessionChanged).toHaveBeenCalled();
  });

  it('empties the store when another user signs in after a 401', async () => {
    const { outbox, stub } = setup();
    stub.session = null;
    stub.replies.push(refusal(401, 'unauthenticated'));
    outbox.answer(draft());
    outbox.comment({ assignmentId: 'a1', itemId: 'i2', text: 'a comment' });
    await settle();
    const before = stub.sent.length;

    stub.user = RAVI;
    outbox.seeUser(RAVI);
    expect(outbox.unsent).toEqual({ answers: 0, comments: 0 });
    expect(outbox.lost).toEqual({ answers: 1, comments: 0 });
    outbox.retry('a1', 'i1');
    await outbox.sendAll();
    expect(stub.sent).toHaveLength(before);
    outbox.dismissLost();
    expect(outbox.lost).toBeNull();
  });

  it('never sends an entry while the app has another user', async () => {
    const { outbox, stub } = setup();
    stub.replies.push(lostResponse);
    outbox.answer(draft());
    await settle();
    stub.user = RAVI;
    outbox.retry('a1', 'i1');
    await outbox.sendAll();
    expect(stub.sent).toHaveLength(1);
    // The next answer of the new user clears the store first.
    outbox.answer(draft({ itemId: 'i2' }));
    await settle();
    expect(outbox.lost).toEqual({ answers: 1, comments: 0 });
    expect(outbox.answerState('a1', 'i1')).toBeNull();
  });

  it.each([
    [404, 'not_found'],
    [403, 'forbidden'],
    [403, 'terms_required'],
  ])(
    'reads the session before a %i, and counts every entry of another user',
    async (status, code) => {
      const { outbox, stub } = setup();
      const first = gate();
      stub.replies.push(first.held);
      outbox.answer(draft());
      outbox.answer(draft({ choice: 'no' }));
      stub.session = RAVI;
      first.open(refusal(status, code));
      await settle();
      expect(outbox.unsent).toEqual({ answers: 0, comments: 0 });
      expect(outbox.lost).toEqual({ answers: 2, comments: 0 });
      expect(stub.sent).toHaveLength(1);
      expect(stub.events).toEqual([]);
      expect(stub.sessionChanged).toHaveBeenCalled();
    },
  );

  it('keeps the entry when the session cannot be read', async () => {
    const { outbox, stub } = setup();
    stub.session = undefined;
    stub.replies.push(refusal(404, 'not_found'));
    outbox.answer(draft());
    await settle();
    expect(state(outbox)).toMatchObject({ state: 'notSent', retry: true, reason: 'network' });
  });

  it('keeps the entry after terms_required, and sends it again after the agree tap', async () => {
    const { outbox, stub } = setup();
    stub.replies.push(refusal(403, 'terms_required'));
    outbox.answer(draft());
    await settle();
    expect(stub.events).toEqual([{ type: 'terms' }]);
    expect(state(outbox)).toMatchObject({ state: 'notSent', retry: true, reason: 'terms' });
    // Nothing else goes before the agreement.
    outbox.answer(draft({ itemId: 'i2' }));
    await settle();
    expect(stub.sent).toHaveLength(1);
    outbox.termsAccepted();
    await settle();
    expect(keys(stub.sent)).toEqual(['key-1', 'key-1', 'key-2']);
    expect(stub.sent[1]!.body).toEqual(stub.sent[0]!.body);
    expect(outbox.unsent.answers).toBe(0);
  });

  it('sends again after Retry-After', async () => {
    vi.useFakeTimers();
    const { outbox, stub } = setup();
    stub.replies.push(refusal(429, 'rate_limited', { 'Retry-After': '30' }));
    outbox.answer(draft());
    await vi.advanceTimersByTimeAsync(0);
    expect(state(outbox)).toMatchObject({ state: 'notSent', retry: true, reason: 'rateLimited' });
    outbox.answer(draft({ itemId: 'i2' }));
    await vi.advanceTimersByTimeAsync(29_000);
    expect(stub.sent).toHaveLength(1);
    await vi.advanceTimersByTimeAsync(1_000);
    expect(keys(stub.sent)).toEqual(['key-1', 'key-1', 'key-2']);
    expect(outbox.unsent.answers).toBe(0);
  });

  it.each([
    ['0', 60],
    ['-5', 1],
    ['999999', 3600],
  ])('waits a bounded time for a Retry-After of %s', async (header, seconds) => {
    vi.useFakeTimers();
    const { outbox, stub } = setup();
    stub.replies.push(refusal(429, 'rate_limited', { 'Retry-After': header }));
    outbox.answer(draft());
    await vi.advanceTimersByTimeAsync(seconds * 1000 - 1);
    expect(stub.sent).toHaveLength(1);
    await vi.advanceTimersByTimeAsync(1);
    expect(stub.sent).toHaveLength(2);
  });

  it('sends what waited for a sign-in when the session is back', async () => {
    const { outbox, stub } = setup();
    stub.session = null;
    stub.replies.push(refusal(401, 'unauthenticated'));
    outbox.answer(draft());
    await settle();
    outbox.resume();
    await settle();
    expect(keys(stub.sent)).toEqual(['key-1', 'key-1']);
    expect(state(outbox)).toMatchObject({ state: 'sent' });
  });

  it.each([
    ['the server refusal', refusal(400, 'update_required')],
    ['a later call', { error: new UpdateNeededError() }],
  ])('stops the loop at %s, and keeps the entries', async (_, answer) => {
    const { outbox, stub } = setup();
    stub.replies.push(answer);
    outbox.answer(draft());
    await settle();
    outbox.answer(draft({ itemId: 'i2' }));
    outbox.answer(draft({ itemId: 'i3', kind: 'skipped' }));
    outbox.releaseHeld();
    outbox.retry('a1', 'i1');
    expect(await outbox.sendAll()).toEqual({ answers: 3, comments: 0 });
    expect(stub.sent).toHaveLength(1);
    for (const item of ['i1', 'i2', 'i3']) {
      expect(state(outbox, item)).toMatchObject({ state: 'notSent', reason: 'update' });
    }
  });

  it('clears the store when the role was revoked', async () => {
    const { outbox, stub } = setup();
    stub.replies.push(refusal(403, 'forbidden'));
    outbox.answer(draft());
    outbox.answer(draft({ choice: 'no' }));
    await settle();
    expect(outbox.unsent.answers).toBe(0);
    expect(outbox.lost).toBeNull();
    expect(stub.events).toEqual([{ type: 'notReviewer' }]);
  });

  const items = [{ type: 'items', assignmentId: 'a1' }];
  it.each([
    [403, 'bad_origin', [], true],
    [400, 'invalid_path', [], true],
    [400, 'invalid_json', [], true],
    [413, 'payload_too_large', [], true],
    [415, 'unsupported_media_type', [], true],
    [422, 'invalid_body', [], true],
    [404, 'not_found', [{ type: 'queue' }], false],
    [409, 'item_exported', items, false],
    [409, 'item_not_exported', items, false],
    [409, 'comment_limit', [], false],
    [409, 'set_closed', items, false],
    [409, 'idempotency_conflict', items, true],
    [422, 'invalid_text', [], false],
    [422, 'invalid_choice', items, false],
    [418, undefined, [], false],
  ])('drops the entry after %i %s', async (status, code, events, logged) => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});
    const { outbox, stub } = setup();
    stub.replies.push(reply(status, code && { error: code }));
    outbox.answer(draft({ kind: 'other', text: 'secret words' }));
    await settle();
    expect(outbox.unsent.answers).toBe(0);
    expect(state(outbox)).toMatchObject({
      state: 'notSent',
      retry: false,
      code: code ?? 'unknown',
      // The text stays for its field.
      body: { text: 'secret words' },
    });
    expect(stub.events).toEqual(events);
    expect(warn.mock.calls).toEqual(logged ? [['review: the server refused a request', code]] : []);
  });
});

describe('a comment', () => {
  const comment = { assignmentId: 'a1', itemId: 'i1', text: ' first ' };

  it('goes in its order, one at a time, and stays in the list', async () => {
    const { outbox, stub } = setup();
    stub.replies.push(lostResponse);
    outbox.comment(comment);
    await settle();
    outbox.comment({ ...comment, text: 'second' });
    expect(outbox.unsent).toEqual({ answers: 0, comments: 2 });
    expect(outbox.comments('a1', 'i1').map((c) => c.state)).toEqual(['notSent', 'notSent']);
    outbox.retry('a1', 'i1');
    await settle();
    expect(stub.sent.map((s) => (s.body as CommentBody).text)).toEqual([
      'first',
      'first',
      'second',
    ]);
    expect(outbox.comments('a1', 'i1').map((c) => [c.state, c.body.text])).toEqual([
      ['sent', 'first'],
      ['sent', 'second'],
    ]);
    outbox.forgetSettled('a1');
    expect(outbox.comments('a1', 'i1')).toEqual([]);
  });

  it('keeps a refused one when the items are read again', async () => {
    const { outbox, stub } = setup();
    stub.replies.push(saved(), refusal(409, 'comment_limit'));
    outbox.comment(comment);
    outbox.comment({ ...comment, text: 'second' });
    await settle();
    outbox.forgetSettled('a1');
    expect(outbox.comments('a1', 'i1').map((c) => [c.state, c.body.text])).toEqual([
      ['notSent', 'second'],
    ]);
  });

  it('is not made from an empty text', () => {
    const { outbox } = setup();
    expect(outbox.comment({ ...comment, text: '-' })).toEqual({ ok: false, problem: 'noAnswer' });
  });
});

describe('sign-out', () => {
  it('sends each entry once, the held ones too, and gives what is left', async () => {
    const { outbox, stub } = setup();
    stub.replies.push(lostResponse);
    outbox.answer(draft());
    await settle();
    outbox.answer(draft({ choice: 'no' }));
    outbox.answer(draft({ itemId: 'i2', kind: 'skipped' }));
    stub.sent.length = 0;
    // The skip goes at the first request, and so does the lost answer with its follower.
    expect(await outbox.sendAll()).toEqual({ answers: 0, comments: 0 });
    expect(keys(stub.sent).sort()).toEqual(['key-1', 'key-2', 'key-3']);
    expect(keys(stub.sent).indexOf('key-1')).toBeLessThan(keys(stub.sent).indexOf('key-2'));
  });

  it('does not send the answer behind one that fails again', async () => {
    const { outbox, stub } = setup();
    stub.replies.push(lostResponse, lostResponse);
    outbox.answer(draft());
    await settle();
    outbox.answer(draft({ choice: 'no' }));
    expect(await outbox.sendAll()).toEqual({ answers: 2, comments: 0 });
    expect(keys(stub.sent)).toEqual(['key-1', 'key-1']);
  });

  it('waits for a request that is out, and does not send it twice', async () => {
    const { outbox, stub } = setup();
    const first = gate();
    stub.replies.push(first.held);
    outbox.answer(draft());
    const done = outbox.sendAll();
    first.open(lostResponse);
    expect(await done).toEqual({ answers: 1, comments: 0 });
    expect(stub.sent).toHaveLength(1);
  });

  it('clears the store, and a late response changes nothing', async () => {
    const { outbox, stub } = setup();
    const first = gate();
    stub.replies.push(first.held);
    outbox.answer(draft());
    outbox.clear();
    first.open(saved());
    await settle();
    expect(outbox.unsent).toEqual({ answers: 0, comments: 0 });
    expect(outbox.lost).toBeNull();
    expect(state(outbox)).toBeNull();
    expect(stub.counts.at(-1)).toBe(0);
  });
});

describe('after a new read of the items', () => {
  it.each(['invalid_choice', 'item_exported', 'set_closed'])(
    'forgets an answer that was refused with %s',
    async (code) => {
      const { outbox, stub } = setup();
      stub.replies.push(refusal(code === 'invalid_choice' ? 422 : 409, code));
      outbox.answer(draft());
      await settle();
      expect(state(outbox)).toMatchObject({ state: 'notSent', retry: false, code });
      outbox.forgetSettled('a1');
      expect(state(outbox)).toBeNull();
    },
  );

  it('keeps a text that the server did not take', async () => {
    const { outbox, stub } = setup();
    stub.replies.push(refusal(422, 'invalid_text'));
    outbox.answer(draft({ kind: 'other', choice: undefined, text: 'baava' }));
    await settle();
    outbox.forgetSettled('a1');
    expect(state(outbox)).toMatchObject({ code: 'invalid_text', body: { text: 'baava' } });
  });

  it('keeps what settled after the read began', async () => {
    const { outbox } = setup();
    outbox.answer(draft());
    await settle();
    const mark = outbox.mark();
    outbox.answer(other('i2'));
    await settle();
    outbox.forgetSettled('a1', mark);
    expect(state(outbox)).toBeNull();
    expect(state(outbox, 'i2')?.state).toBe('sent');
  });
});

describe('one tap on a card of several parts', () => {
  it('holds each part until the next action', async () => {
    const { outbox, stub } = setup();
    outbox.answer(draft({ kind: 'skipped' }));
    outbox.answer(draft({ itemId: 'i2', kind: 'skipped' }), ['i1', 'i2']);
    await settle();
    expect(stub.sent).toEqual([]);
    expect([state(outbox)?.state, state(outbox, 'i2')?.state]).toEqual(['held', 'held']);

    outbox.answer(other('i3'));
    await settle();
    expect(stub.sent).toHaveLength(3);
  });

  it('sends two requests, both "Not sure", after a skip of the same card', async () => {
    const { outbox, stub } = setup();
    const card = ['i1', 'i2'];
    for (const kind of ['skipped', 'not_sure'] as const) {
      for (const itemId of card) outbox.answer(draft({ itemId, kind }), card);
    }
    await settle();
    expect(stub.sent).toEqual([]);
    outbox.releaseHeld();
    await settle();
    expect(stub.sent.map((each) => (each.body as AnswerBody).kind)).toEqual([
      'not_sure',
      'not_sure',
    ]);
  });

  it('keeps the held part of the card when a choice answers the other part', async () => {
    const { outbox, stub } = setup();
    const card = ['i1', 'i2'];
    for (const itemId of card) outbox.answer(draft({ itemId, kind: 'skipped' }), card);
    outbox.answer(draft(), card);
    await settle();
    expect(stub.sent).toHaveLength(1);
    expect(state(outbox, 'i2')?.state).toBe('held');
  });
});

describe('the connection that comes back', () => {
  it('sends each entry with no response again, with its key and body', async () => {
    const { outbox, stub } = setup();
    stub.replies.push(lostResponse, lostResponse, refusal(503, 'internal'));
    outbox.answer(draft());
    outbox.comment({ assignmentId: 'a1', itemId: 'i2', text: 'we say it too' });
    outbox.answer(other('i3'));
    await settle();

    outbox.online();
    await settle();
    expect(keys(stub.sent)).toEqual(['key-1', 'key-2', 'key-3', 'key-1', 'key-2']);
    expect(stub.sent[3]!.body).toEqual(stub.sent[0]!.body);
    // A server error waits for "Try again".
    expect(state(outbox, 'i3')).toMatchObject({ state: 'notSent', reason: 'server' });
    expect(outbox.unsent).toEqual({ answers: 1, comments: 0 });
  });
});

describe('a clip of an audio set (ADR-0019 sections 4 and 5)', () => {
  const fields = {
    verdict: 'approve' as const,
    correct_sounds: 5,
    natural: 4,
    wrong_sound: false,
  };
  const approve = (after: string[]) =>
    draft({ itemId: 'i2', kind: 'audio', audio: fields, hold: false, after });
  const skip = () => draft({ itemId: 'i1', kind: 'skipped', hold: false });

  it('sends the verdict and the scores', async () => {
    const { outbox, stub } = setup();
    outbox.answer(approve([]));
    await settle();
    expect(stub.sent[0]!.body).toMatchObject({ kind: 'audio', ...fields });
  });

  it('sends the approve only after the server has the answers before it', async () => {
    const { outbox, stub } = setup();
    const removal = gate();
    stub.replies.push(removal.held);
    outbox.answer(skip(), ['i1', 'i2']);
    outbox.answer(approve(['key-1']), ['i1', 'i2']);
    await settle();
    expect(keys(stub.sent)).toEqual(['key-1']);
    expect(state(outbox, 'i2')).toMatchObject({ state: 'sending' });
    removal.open(saved());
    await settle();
    expect(keys(stub.sent)).toEqual(['key-1', 'key-2']);
  });

  it('keeps the approve back while the answer before it is not sent', async () => {
    const { outbox, stub } = setup();
    stub.replies.push(refusal(500, 'internal'));
    outbox.answer(skip(), ['i1', 'i2']);
    outbox.answer(approve(['key-1']), ['i1', 'i2']);
    await settle();
    outbox.retry('a1', 'i2');
    await outbox.sendAll();
    // Sign-out tries the failed one again, and then the approve.
    expect(keys(stub.sent)).toEqual(['key-1', 'key-1', 'key-2']);
  });

  // Offline: approve i2, then approve i1 in its place, then skip i2 and take that back.
  it('never sends a second approve after the answer before it was undone', async () => {
    const { outbox, stub } = setup();
    const card = ['i1', 'i2'];
    // The server has the first approve, and its response is lost.
    stub.replies.push(saved(), lostResponse);
    outbox.answer(skip(), card);
    outbox.answer(approve(['key-1']), card);
    await settle();
    outbox.answer(draft({ itemId: 'i2', kind: 'skipped', hold: false }), card);
    outbox.answer(
      draft({ itemId: 'i1', kind: 'audio', audio: fields, hold: false, after: ['key-3'] }),
      card,
    );
    outbox.answer(draft({ itemId: 'i2', kind: 'skipped' }), card);
    outbox.undo('a1', 'i2');
    outbox.online();
    await settle();
    await outbox.sendAll();
    const approved = stub.sent.filter((each) => (each.body as AnswerBody).verdict === 'approve');
    expect(new Set(approved.map((each) => (each.body as AnswerBody).item_id))).toEqual(
      new Set(['i2']),
    );
    expect(outbox.unsent).toEqual({ answers: 0, comments: 0 });
  });

  it('makes the approve wait for the answer that replaced the one before it', async () => {
    const { outbox, stub } = setup();
    const card = ['i1', 'i2'];
    stub.replies.push(lostResponse);
    outbox.answer(draft({ itemId: 'i1' }), card);
    await settle();
    // Behind the lost answer, so never sent.
    outbox.answer(skip(), card);
    outbox.answer(approve(['key-2']), card);
    outbox.answer(draft({ itemId: 'i1', kind: 'not_sure', hold: false }), card);
    expect(keys(stub.sent)).toEqual(['key-1']);
    outbox.online();
    await settle();
    expect(keys(stub.sent)).toEqual(['key-1', 'key-1', 'key-4', 'key-3']);
  });

  it('drops the approve with the answer before it that the server refused', async () => {
    const { outbox, stub } = setup();
    stub.replies.push(refusal(409, 'set_closed'));
    outbox.answer(skip(), ['i1', 'i2']);
    outbox.answer(approve(['key-1']), ['i1', 'i2']);
    await settle();
    expect(stub.sent).toHaveLength(1);
    expect(state(outbox, 'i2')).toMatchObject({ state: 'notSent', code: 'set_closed' });
  });
});
