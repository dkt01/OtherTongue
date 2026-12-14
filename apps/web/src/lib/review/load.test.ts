import { describe, expect, it, vi } from 'vitest';
import type { ReviewQueue } from '../api/client';
import { UpdateNeededError } from '../pwa/update-needed.svelte';
import {
  loadItems,
  loadQueue,
  saveAcceptance,
  type SendItems,
  type SendQueue,
  type SendTerms,
} from './load';
import { TERMS_VERSION } from './notice';

const assignment = {
  assignment_id: '6d1f0a52-3b7e-4c11-9a0e-1f2b3c4d5e6f',
  batch_number: '900',
  title: 'Synthetic batch',
  language: 'te',
  closed: false,
  items: 4,
  answered: 0,
  skipped: 0,
  left: 4,
  exported: 0,
};

const queue = (accepted: boolean, over: Partial<ReviewQueue> = {}): ReviewQueue => ({
  terms: { current_version: TERMS_VERSION, accepted },
  contact_email: null,
  assignments: [assignment],
  ...over,
});

const answer = (status: number, body?: unknown) => ({
  response: new Response(null, { status }),
  data: status < 400 ? body : undefined,
  error: status < 400 ? undefined : body,
});

const queueOf =
  (status: number, body?: unknown): SendQueue =>
  async () =>
    answer(status, body);
const online = () => true;
const offline = () => false;
const noResponse: SendQueue = async () => ({ error: new TypeError('Failed to fetch') });

describe('the guard', () => {
  it.each([
    ['no session', 401, { error: 'unauthenticated' }, 'signIn'],
    ['no reviewer role', 403, { error: 'forbidden' }, 'notReviewer'],
    ['another 403', 403, { error: 'bad_origin' }, 'error'],
    ['a refused build', 400, { error: 'update_required' }, 'updateNeeded'],
    ['a server fault', 500, undefined, 'error'],
    ['a body of another shape', 200, 'live 1', 'error'],
  ])('%s', async (_, status, body, kind) => {
    expect(await loadQueue(online, queueOf(status, body))).toEqual({ kind });
  });

  it('tells no connection from no answer', async () => {
    expect(await loadQueue(offline, noResponse)).toEqual({ kind: 'offline' });
    expect(await loadQueue(online, noResponse)).toEqual({ kind: 'error' });
  });

  it('leaves a later refusal of an old build to the update notice', async () => {
    const send: SendQueue = async () => ({ error: new UpdateNeededError() });
    expect(await loadQueue(online, send)).toEqual({ kind: 'updateNeeded' });
    expect(await loadQueue(offline, send)).toEqual({ kind: 'updateNeeded' });
  });

  it('shows the queue after the terms', async () => {
    const value = queue(true);
    expect(await loadQueue(online, queueOf(200, value))).toEqual({ kind: 'ready', queue: value });
  });

  it('shows the notice on the first visit', async () => {
    const value = queue(false);
    expect(await loadQueue(online, queueOf(200, value))).toEqual({
      kind: 'notice',
      queue: value,
      changed: false,
    });
  });

  it.each(['answered', 'skipped', 'exported'] as const)(
    'says that the terms changed to a reviewer with %s items',
    async (field) => {
      const value = queue(false, { assignments: [{ ...assignment, [field]: 1 }] });
      expect(await loadQueue(online, queueOf(200, value))).toMatchObject({ changed: true });
    },
  );

  it('does not show old text for a newer version', async () => {
    const value = queue(false, { terms: { current_version: 'newer', accepted: false } });
    expect(await loadQueue(online, queueOf(200, value))).toEqual({ kind: 'outdated' });
  });
});

describe('the agree tap', () => {
  it('sends the version of the shown text', async () => {
    const send = vi.fn<SendTerms>(async () => answer(204));
    expect(await saveAcceptance(send)).toBe('saved');
    expect(send.mock.calls[0]![0].body).toEqual({ terms_version: TERMS_VERSION });
  });

  it.each([
    [401, { error: 'unauthenticated' }, 'signIn'],
    [403, { error: 'forbidden' }, 'notReviewer'],
    [400, { error: 'update_required' }, 'updateNeeded'],
    [422, { error: 'invalid_terms_version' }, 'outdated'],
    [429, { error: 'rate_limited' }, 'failed'],
    [500, undefined, 'failed'],
    [200, undefined, 'failed'],
  ])('%i gives %s', async (status, body, saved) => {
    expect(await saveAcceptance(async () => answer(status, body))).toBe(saved);
  });

  it('does not call an old build a failed save', async () => {
    const send: SendTerms = async () => ({ error: new UpdateNeededError() });
    expect(await saveAcceptance(send)).toBe('updateNeeded');
  });

  it('fails with no response', async () => {
    expect(await saveAcceptance(async () => ({ error: new TypeError() }))).toBe('failed');
  });
});

describe('the items of a set', () => {
  const set = { assignment_id: 'a1', intro: [], items: [] };
  const itemsOf =
    (status: number, body?: unknown): SendItems =>
    async () =>
      answer(status, body);

  it.each([
    ['no session', 401, { error: 'unauthenticated' }, 'signIn'],
    ['no reviewer role', 403, { error: 'forbidden' }, 'notReviewer'],
    ['a refused build', 400, { error: 'update_required' }, 'updateNeeded'],
    ['another user', 404, { error: 'not_found' }, 'gone'],
    ['a server fault', 500, undefined, 'error'],
    ['a body of another shape', 200, 'live 1', 'error'],
    ['another set', 200, { ...set, assignment_id: 'a2' }, 'error'],
  ])('%s', async (_, status, body, kind) => {
    expect(await loadItems('a1', online, itemsOf(status, body))).toEqual({ kind });
  });

  it('asks for the assignment, and gives the set', async () => {
    const send = vi.fn(itemsOf(200, set));
    expect(await loadItems('a1', online, send)).toEqual({ kind: 'ready', set });
    expect(send.mock.calls[0]![0].path).toEqual({ assignment_id: 'a1' });
  });

  it('tells no connection from no answer', async () => {
    const send: SendItems = async () => ({ error: new TypeError('Failed to fetch') });
    expect(await loadItems('a1', offline, send)).toEqual({ kind: 'offline' });
    expect(await loadItems('a1', online, send)).toEqual({ kind: 'error' });
  });
});
