import type { ProblemReport } from '../api/client';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { createDraft } from './draft.svelte';
import type { Outcome, Place } from './report';

const PLACE: Place = { screen: 'settings' };

/** A draft that gets these answers in turn. */
function setup(...answers: Outcome[]) {
  const sent: ProblemReport[] = [];
  let ids = 0;
  const state = { online: true };
  const draft = createDraft(PLACE, {
    send: (body) => {
      sent.push(body);
      return Promise.resolve(answers.shift()!);
    },
    newId: () => `id-${++ids}`,
    online: () => state.online,
  });
  const fill = (text = 'The button does nothing') => {
    draft.category = 'app_bug';
    draft.text = text;
  };
  return { draft, sent, state, fill };
}

afterEach(() => vi.useRealTimers());

describe('the draft', () => {
  it('sends nothing without a category and a message', async () => {
    const { draft, sent } = setup();
    expect(await draft.submit()).toBe(false);
    expect(draft.missing).toEqual({ category: true, text: true });
    draft.category = 'other';
    draft.text = '  ';
    expect(await draft.submit()).toBe(false);
    expect(draft.missing).toEqual({ category: false, text: true });
    expect(sent).toEqual([]);
  });

  it('sends nothing offline, and nothing by itself after that', async () => {
    const { draft, sent, state, fill } = setup({ kind: 'sent', issue: 7 });
    fill();
    state.online = false;
    expect(await draft.submit()).toBe(false);
    state.online = true;
    expect(sent).toEqual([]);
    expect(draft.text).toBe('The button does nothing');
    expect(await draft.submit()).toBe(true);
    expect(draft.outcome).toEqual({ kind: 'sent', issue: 7 });
    expect(draft.locked).toBe(true);
    expect(await draft.submit()).toBe(false);
  });

  it.each(['private', 'invalid', 'unavailable', 'refused'] as const)(
    'keeps the draft after "%s", and the next try has a new ID',
    async (kind) => {
      const { draft, sent, fill } = setup({ kind }, { kind: 'sent', issue: 1 });
      fill();
      await draft.submit();
      expect(draft.locked).toBe(false);
      expect(draft.text).toBe('The button does nothing');
      await draft.submit();
      expect(sent.map((body) => body.submission_id)).toEqual(['id-1', 'id-2']);
    },
  );

  it.each(['pending', 'unconfirmed'] as const)(
    'locks the fields after "%s" and checks with the same ID',
    async (kind) => {
      const { draft, sent, fill } = setup({ kind }, { kind: 'sent', issue: 3 });
      fill();
      await draft.submit();
      expect(draft.checking).toBe(true);
      expect(draft.locked).toBe(true);
      await draft.submit();
      expect(sent[1]).toEqual(sent[0]);
    },
  );

  it('keeps the ID and the lock when a check gets a refusal with no known code', async () => {
    const { draft, sent, fill } = setup(
      { kind: 'unconfirmed' },
      { kind: 'refused' },
      { kind: 'sent', issue: 4 },
    );
    fill();
    await draft.submit();
    await draft.submit();
    expect(draft.outcome).toEqual({ kind: 'unconfirmed' });
    expect(draft.locked).toBe(true);
    await draft.submit();
    expect(sent.map((body) => body.submission_id)).toEqual(['id-1', 'id-1', 'id-1']);
  });

  it.each(['private', 'invalid', 'unavailable'] as const)(
    'unlocks when a check gets "%s"',
    async (kind) => {
      const { draft, fill } = setup({ kind: 'unconfirmed' }, { kind });
      fill();
      await draft.submit();
      await draft.submit();
      expect(draft.locked).toBe(false);
    },
  );

  it('starts again with an empty draft and a new ID', async () => {
    const { draft, sent, fill } = setup({ kind: 'expired' }, { kind: 'sent', issue: 1 });
    fill();
    await draft.submit();
    draft.restart();
    expect(draft.outcome).toBeNull();
    expect(draft.locked).toBe(false);
    fill();
    await draft.submit();
    expect(sent.map((body) => body.submission_id)).toEqual(['id-1', 'id-2']);
  });

  it('takes a failure of the send itself as not confirmed', async () => {
    const draft = createDraft(PLACE, {
      send: () => Promise.reject(new Error('broken')),
      online: () => true,
    });
    draft.category = 'other';
    draft.text = 'x';
    await draft.submit();
    expect(draft.outcome).toEqual({ kind: 'unconfirmed' });
  });

  it('waits for a request limit, then uses the same ID', async () => {
    vi.useFakeTimers();
    const { draft, sent, fill } = setup(
      { kind: 'limited', seconds: 5 },
      { kind: 'sent', issue: 1 },
    );
    fill();
    await draft.submit();
    expect(draft.waiting).toBe(true);
    expect(await draft.submit()).toBe(false);
    vi.advanceTimersByTime(5000);
    expect(draft.waiting).toBe(false);
    await draft.submit();
    expect(sent.map((body) => body.submission_id)).toEqual(['id-1', 'id-1']);
  });

  it('offers no new send when the outcome stays unknown', async () => {
    const { draft, sent, fill } = setup({ kind: 'unknown' });
    fill();
    await draft.submit();
    expect(draft.locked).toBe(true);
    expect(await draft.submit()).toBe(false);
    expect(sent).toHaveLength(1);
  });

  it('clears the draft when the session ended', async () => {
    const { draft, fill } = setup({ kind: 'expired' });
    fill();
    await draft.submit();
    expect(draft.text).toBe('');
    expect(draft.category).toBeNull();
  });
});
