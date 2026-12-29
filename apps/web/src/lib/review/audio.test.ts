import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import type { AudioItem } from '../api/client';
import {
  clipCards,
  clipList,
  clipName,
  clipStatus,
  countsAsReject,
  groupAnswers,
  missing,
  NO_SCORES,
  type Scores,
} from './audio';
import type { AnswerState } from './outbox.svelte';

const clip = (position: number, over: Partial<AudioItem> = {}): AudioItem => ({
  item_id: `item-${position}`,
  position,
  group_id: null,
  text: 'అమ్మ',
  state: 'not_answered',
  client_answer_id: null,
  ...over,
});
const group = () => clipCards([2, 3, 4].map((at) => clip(at, { group_id: 'g' })))[0]!;
const good: Scores = { correct_sounds: 5, natural: 4, wrong_sound: false };
const local = (kind: string, state: object = { state: 'sent' }) =>
  ({ ...state, key: 'k', body: { kind } }) as AnswerState;

describe('cards', () => {
  it('puts the clips of one group on one card', () => {
    const cards = clipCards([clip(1), clip(2, { group_id: 'g' }), clip(3, { group_id: 'g' })]);
    expect(cards.map(clipName)).toEqual(['Clip 1', 'Clips 2 to 3']);
    expect(cards.map((card) => card.group)).toEqual([false, true]);
  });

  it('lists clip numbers in words', () => {
    expect(clipList([5])).toBe('clip 5');
    expect(clipList([5, 6, 8])).toBe('clips 5, 6 and 8');
  });
});

describe('an approve', () => {
  const bars = { correct_sounds: 4, natural: 3 };

  it('needs both scores and the wrong sound', () => {
    expect(missing(NO_SCORES)).toEqual(['correct sounds', 'natural', 'wrong sound']);
    expect(missing(good)).toEqual([]);
  });

  it('counts as a reject below a bar or with a wrong sound', () => {
    expect(countsAsReject(good, bars)).toBe(false);
    expect(countsAsReject({ ...good, correct_sounds: 3 }, bars)).toBe(true);
    expect(countsAsReject({ ...good, natural: 2 }, bars)).toBe(true);
    expect(countsAsReject({ ...good, wrong_sound: true }, bars)).toBe(true);
    expect(countsAsReject(NO_SCORES, bars)).toBe(false);
  });
});

describe('a group save', () => {
  it('rejects no other clip, and sends the approve last', () => {
    const answers = groupAnswers(group(), { approve: 'item-2' }, () => good);
    expect(answers).toEqual([
      { itemId: 'item-3', kind: 'skipped' },
      { itemId: 'item-4', kind: 'skipped' },
      { itemId: 'item-2', kind: 'audio', verdict: 'approve', ...good },
    ]);
  });

  it('rejects each clip with "Approve none"', () => {
    const answers = groupAnswers(group(), 'none', () => NO_SCORES);
    expect(answers.map((each) => each.kind === 'audio' && each.verdict)).toEqual([
      'not_approve',
      'not_approve',
      'not_approve',
    ]);
  });
});

describe('the state of a card', () => {
  const none = [null, null, null];

  it('is open until each clip has an answer', () => {
    expect(clipStatus(group(), none)).toBe('open');
    expect(clipStatus(group(), [local('audio'), null, null])).toBe('open');
  });

  it('says only that it is answered, after a save or a new load', () => {
    expect(clipStatus(group(), [local('audio'), local('skipped'), local('skipped')])).toBe('done');
    const sent = clipCards([clip(1, { state: 'sent' })])[0]!;
    expect(clipStatus(sent, [null])).toBe('done');
  });

  it('is skipped when this page skipped each clip', () => {
    expect(clipStatus(group(), [local('skipped'), local('skipped'), local('skipped')])).toBe(
      'skipped',
    );
  });

  it('does not count a refused answer', () => {
    const card = clipCards([clip(1)])[0]!;
    const refused = local('audio', { state: 'notSent', retry: false, code: 'item_exported' });
    expect(clipStatus(card, [refused])).toBe('open');
  });
});

it('the app CSP lets a clip play from a blob URL (ADR-0019 section 3, rule 5)', () => {
  // The path is from apps/web, where Vitest runs.
  const caddyfile = readFileSync('../../infra/caddy/Caddyfile', 'utf8');
  expect(caddyfile).toContain("media-src 'self' blob:;");
});
