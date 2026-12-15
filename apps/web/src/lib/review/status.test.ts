import { describe, expect, it } from 'vitest';
import type { ReviewItem } from '../api/client';
import { cardsOf } from './cards';
import type { AnswerState, CommentState } from './outbox.svelte';
import {
  answerText,
  failuresOf,
  isAnswered,
  noteOf,
  partNote,
  progressOf,
  viewOf,
  worst,
} from './status';

const item = (over: Partial<ReviewItem> = {}): ReviewItem => ({
  item_id: 'i1',
  row_id: 'B900-01a',
  group: 'B900-01',
  position: 1,
  category: 'meaning',
  heading: 'Part B. English meaning',
  instructions: [],
  question: [{ header: 'Question', text: 'Is it right?' }],
  choices: ['yes', 'no'],
  reason: null,
  context: null,
  state: 'not_answered',
  answer: null,
  comments: [],
  ...over,
});

const sent = (kind: 'choice' | 'not_sure' | 'skipped') =>
  item({
    state: 'sent',
    answer: {
      client_answer_id: 'k0',
      kind,
      choice: kind === 'choice' ? 'yes' : null,
      text: null,
    },
  });

const body = {
  assignment_id: 'a1',
  item_id: 'i1',
  kind: 'choice' as const,
  choice: 'no',
  text: null,
  replaces: null,
};
const offline: AnswerState = {
  state: 'notSent',
  retry: true,
  reason: 'network',
  key: 'k1',
  body,
};

describe('the words of a send state', () => {
  it('says why an answer was not sent, and if it can go again', () => {
    expect(noteOf({ state: 'held' })).toBeNull();
    expect(noteOf({ state: 'sending' })).toMatchObject({ text: 'Sending…', tone: 'wait' });
    expect(noteOf({ state: 'sent' })).toMatchObject({ text: 'Sent', tone: 'ok', retry: false });
    expect(noteOf(offline)).toEqual({
      text: 'Not sent. No connection.',
      tone: 'bad',
      retry: true,
    });
    // An old build sends nothing until it loads again.
    expect(noteOf({ state: 'notSent', retry: true, reason: 'update' })!.retry).toBe(false);
    expect(noteOf({ state: 'notSent', retry: false, code: 'set_closed' })!.text).toBe(
      'Not sent. This question set is closed.',
    );
    expect(noteOf({ state: 'notSent', retry: false, code: 'unknown' })!.text).toBe(
      'Not sent. Answer again.',
    );
  });

  it('puts the answer in words', () => {
    expect(answerText(null)).toBe('');
    expect(answerText({ kind: 'choice', choice: 'no', text: 'we say x' })).toBe('no: we say x');
    expect(answerText({ kind: 'other', choice: null, text: 'x' })).toBe('x');
    expect(answerText({ kind: 'skipped', choice: null, text: null })).toBe('Skipped');
  });

  it('shows "Sent" for a stored answer, and names the answers with no radio button', () => {
    expect(partNote(item(), null)).toBeNull();
    expect(partNote(sent('choice'), null)).toMatchObject({ text: 'Sent' });
    expect(partNote(sent('not_sure'), null)).toMatchObject({
      text: 'Your answer: Not sure. Sent',
    });
    expect(partNote(item(), null, 'set_closed')).toMatchObject({ tone: 'bad', retry: false });
    // A newer answer of this page wins over an older refusal.
    expect(partNote(item(), offline, 'set_closed')!.text).toBe('Not sent. No connection.');
  });

  it('takes the worst line of a card', () => {
    const ok = noteOf({ state: 'sent' });
    const bad = noteOf(offline);
    expect(worst([ok, null, bad])).toBe(bad);
    expect(worst([ok, noteOf({ state: 'sending' })])!.tone).toBe('wait');
    expect(worst([null])).toBeNull();
  });
});

describe('the list', () => {
  const view = (items: ReviewItem[], states: (AnswerState | null)[] = items.map(() => null)) =>
    viewOf(
      cardsOf(items)[0]!,
      states,
      items.map(() => []),
      new Map(),
    );

  it('counts a card as answered only with an answer that is not a skip', () => {
    expect(isAnswered(['open', 'skipped'])).toBe(false);
    expect(isAnswered(['open', 'answered'])).toBe(true);
    expect(isAnswered(['exported'])).toBe(true);
  });

  it('gives the answered cards and the time for the open rows', () => {
    const done = view([sent('choice')]);
    const open = view(Array.from({ length: 5 }, (_, at) => item({ item_id: `i${at}` })));
    const unsupported = view([item({ category: 'audio' })]);
    expect(progressOf([done, open, unsupported])).toEqual({ done: 1, total: 2, minutes: 2 });
    expect(progressOf([done])).toEqual({ done: 1, total: 1, minutes: 0 });
  });

  it('holds the answers in words, and no skip', () => {
    const skipped = { ...sent('skipped'), item_id: 'i2' };
    expect(view([sent('choice'), skipped]).answers).toEqual([
      { id: 'i1', question: 'Is it right?', answer: 'yes' },
    ]);
  });

  it('lists each failure with its card, also of a comment', () => {
    const comment: CommentState = {
      state: 'notSent',
      retry: true,
      reason: 'server',
      key: 'c1',
      body: { assignment_id: 'a1', item_id: 'i1', text: 'x' },
    };
    const failed = view([item()], [offline]);
    const commented = viewOf(cardsOf([item()])[0]!, [null], [[comment]], new Map());
    expect(failed.retry).toBe(true);
    expect(failuresOf([failed, commented]).map((each) => each.text)).toEqual([
      'Card 1: Not sent. No connection.',
      'Card 2: Not sent. The server did not answer.',
    ]);
  });
});
