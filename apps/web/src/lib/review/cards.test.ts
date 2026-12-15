import { describe, expect, it } from 'vitest';
import type { ReviewCategory, ReviewItem } from '../api/client';
import {
  alternativeOf,
  canShowEnglish,
  cardsOf,
  choiceOrders,
  cardStatus,
  cardTitle,
  contextOf,
  endText,
  given,
  hiddenFields,
  isListRow,
  isSupported,
  nextCard,
  partHead,
  partStatus,
  pickAssignment,
  promptOf,
  refusedChoice,
  refusedText,
  targets,
} from './cards';
import type { AnswerState } from './outbox.svelte';

const record = {
  type: 'lexeme' as const,
  script: 'తమ్ముడు',
  romanizations: ['thammudu'],
  meanings_en: ['younger brother'],
  register: 'colloquial' as const,
  example: null,
};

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
  context: [record],
  state: 'not_answered',
  answer: null,
  comments: [],
  ...over,
});

const saved = (kind: 'choice' | 'skipped' | 'not_sure') => ({
  client_answer_id: 'k0',
  kind,
  choice: kind === 'choice' ? 'yes' : null,
  text: null,
});

const local = (over: object, body: object = {}) =>
  ({
    key: 'k1',
    body: { kind: 'choice', choice: 'no', text: null, ...body },
    ...over,
  }) as AnswerState;
const refusal = (code: string, body: object = {}) =>
  local({ state: 'notSent', retry: false, code }, body);

describe('the cards of a set', () => {
  it('puts the rows of one group on one card, in their order', () => {
    const cards = cardsOf([
      item(),
      item({ item_id: 'i2', category: 'register' }),
      item({ item_id: 'i3', group: 'B900-02' }),
    ]);
    expect(cards.map((c) => [c.group, c.items.map((i) => i.item_id)])).toEqual([
      ['B900-01', ['i1', 'i2']],
      ['B900-02', ['i3']],
    ]);
  });

  it.each<[ReviewCategory, boolean]>([
    ['script', true],
    ['meaning', true],
    ['register', true],
    ['alt-word', true],
    ['kin', true],
    ['forms', true],
    ['romanization', true],
    ['main-spelling', true],
    ['phrase', true],
    ['confirm-list', true],
    ['open-question', true],
    ['audio', false],
    ['vulgar', false],
  ])('%s has a card: %s', (category, has) => {
    expect(isSupported(cardsOf([item({ category })])[0]!)).toBe(has);
  });

  it('shows no card in part', () => {
    const card = cardsOf([item(), item({ item_id: 'i2', category: 'audio' })])[0]!;
    expect(isSupported(card)).toBe(false);
  });

  it('knows the rows of a list', () => {
    const listed: ReviewCategory[] = ['romanization', 'main-spelling', 'confirm-list', 'meaning'];
    expect(listed.map((category) => isListRow(item({ category })))).toEqual([
      true,
      false,
      true,
      false,
    ]);
  });

  it('gives the list rows of one show the same order of the same choices', () => {
    // Each shuffle of two choices turns the order of the one before it around.
    let calls = 0;
    const orderOf = choiceOrders(() => (calls++ % 2 ? 0.99 : 0));
    const list = (choices: string[]) => orderOf(item({ category: 'confirm-list', choices }));
    const first = list(['yes', 'no']);
    expect(list(['yes', 'no'])).toEqual(first);
    expect(list(['no', 'yes'])).toEqual(first);
    expect(list(['a', 'b'])).toEqual(['a', 'b']);
    // A part that is no list row has its own order.
    const own = () => orderOf(item({ category: 'phrase', choices: ['yes', 'no'] }));
    expect(own()).not.toEqual(own());
  });

  it('does not repeat on a row what the row above shows', () => {
    const instructions: ReviewItem['instructions'] = [
      { kind: 'h', level: 2, text: 'Part A' },
      { kind: 'p', text: 'Check each.' },
    ];
    const rows = (category: ReviewCategory) => [
      item({ category, heading: 'Part A', instructions }),
      item({ category, heading: 'Part A', instructions }),
    ];
    const prose = [instructions[1]];
    for (const category of ['romanization', 'confirm-list', 'main-spelling'] as const) {
      expect(partHead(rows(category), 0)).toEqual({
        kicker: 'Part A — Part 1 of 2',
        instructions: prose,
      });
      expect(partHead(rows(category), 1)).toEqual({ kicker: 'Part 2 of 2', instructions: [] });
    }
    expect(partHead(rows('meaning'), 1)).toEqual({
      kicker: 'Part A — Part 2 of 2',
      instructions: prose,
    });
  });

  it('shows a new heading and new instructions of a list row', () => {
    const rows = [
      item({ category: 'confirm-list', heading: 'A', instructions: [] }),
      item({
        category: 'confirm-list',
        heading: 'B',
        instructions: [{ kind: 'p', text: 'New.' }],
      }),
    ];
    expect(partHead(rows, 1)).toEqual({
      kicker: 'B — Part 2 of 2',
      instructions: [{ kind: 'p', text: 'New.' }],
    });
    expect(partHead(rows.slice(0, 1), 0).kicker).toBe('A');
  });

  it('opens a field for another way to say it with the "no" of a phrase only', () => {
    expect(alternativeOf(item({ category: 'phrase', choices: ['yes', 'No'] }))).toBe('No');
    expect(alternativeOf(item({ category: 'phrase', choices: ['common', 'rare'] }))).toBeNull();
    expect(alternativeOf(item({ category: 'meaning' }))).toBeNull();
  });
});

describe('what the reviewer said', () => {
  it('takes the answer of this page before the one of the items route', () => {
    const shown = item({ answer: saved('choice'), state: 'sent' });
    expect(given(shown, null)?.choice).toBe('yes');
    expect(given(shown, local({ state: 'sending' }))?.choice).toBe('no');
    expect(given(shown, refusal('invalid_choice'))?.choice).toBe('yes');
  });

  it.each([
    [item(), null, 'open'],
    [item({ answer: saved('choice') }), null, 'answered'],
    [item({ answer: saved('skipped') }), null, 'skipped'],
    [item({ answer: saved('not_sure') }), null, 'notSure'],
    [item({ state: 'exported' }), null, 'exported'],
    [item(), refusal('item_exported'), 'exported'],
    [item(), refusal('invalid_text', { kind: 'other', text: 'x' }), 'open'],
  ])('%#: the part is %3$s', (shown, state, status) => {
    expect(partStatus(shown, state)).toBe(status);
  });

  it('keeps a text that the server did not take', () => {
    expect(refusedText(refusal('invalid_text', { kind: 'other', text: 'x' }))).toBe('x');
    expect(refusedText(refusal('invalid_choice'))).toBeNull();
    expect(refusedText(local({ state: 'sent' }))).toBeNull();
    expect(refusedText(null)).toBeNull();
  });

  it('keeps the choice that went with a refused text', () => {
    expect(refusedChoice(refusal('invalid_text', { text: 'x' }))).toBe('no');
    expect(refusedChoice(refusal('invalid_text', { kind: 'other', choice: null }))).toBeNull();
    expect(refusedChoice(refusal('invalid_choice'))).toBeNull();
    expect(refusedChoice(null)).toBeNull();
  });

  it.each([
    [['answered', 'open'], 'open'],
    [['answered', 'skipped'], 'skipped'],
    [['notSure', 'notSure'], 'notSure'],
    [['answered', 'notSure'], 'done'],
    [['exported', 'exported'], 'exported'],
    [['exported', 'answered'], 'done'],
  ] as const)('%j makes the card %s', (parts, status) => {
    expect(cardStatus(parts)).toBe(status);
  });

  it('answers the open parts with "Not sure" and "Skip", or else all that can change', () => {
    for (const kind of ['not_sure', 'skipped'] as const) {
      expect(targets(['answered', 'open', 'skipped', 'exported'], kind)).toEqual([1, 2]);
    }
    expect(targets(['answered', 'notSure', 'exported'], 'not_sure')).toEqual([0, 1]);
    // A skip takes no answer away.
    expect(targets(['answered', 'notSure', 'exported'], 'skipped')).toEqual([]);
  });
});

describe('the next card', () => {
  it('is the next one with no answer, then a skipped one', () => {
    expect(nextCard(['done', 'open', 'open'], -1)).toBe(1);
    expect(nextCard(['open', 'done', 'done'], 1)).toBe(0);
    expect(nextCard(['skipped', 'done', 'open'], 2)).toBe(0);
    expect(nextCard(['open', 'skipped', 'open'], 0)).toBe(2);
  });

  it('is never the card just left, or one with no card', () => {
    expect(nextCard(['skipped', 'done', null], 0)).toBeNull();
    expect(nextCard([], -1)).toBeNull();
  });
});

describe('the context', () => {
  it.each<[ReviewCategory, string[]]>([
    ['script', ['example', 'script']],
    ['meaning', ['example', 'meanings_en']],
    ['register', ['register']],
    ['romanization', ['romanizations']],
    ['main-spelling', ['romanizations']],
    ['alt-word', []],
  ])('hides what a %s part asks about, until it has an answer', (category, fields) => {
    const parts = [item({ category })];
    for (const status of ['open', 'skipped'] as const) {
      expect([...hiddenFields(parts, [status])].sort()).toEqual(fields);
    }
    expect(hiddenFields(parts, ['notSure']).size).toBe(0);
  });

  it('shows each record once', () => {
    const card = cardsOf([item(), item({ item_id: 'i2' })])[0]!;
    expect(contextOf(card)).toEqual([record]);
    expect(contextOf(cardsOf([item({ context: null })])[0]!)).toEqual([]);
  });

  it('keeps the word out of the name of a script card', () => {
    const card = cardsOf([item({ category: 'script' })])[0]!;
    expect(cardTitle(card, new Set(['script']))).toEqual({ label: 'Telugu spelling', word: null });
    expect(cardTitle(card, new Set())).toEqual({ label: 'Telugu spelling', word: 'తమ్ముడు' });
  });

  it.each<[ReviewCategory[], string, string | null]>([
    [['romanization', 'main-spelling'], 'Spelling in English letters', 'తమ్ముడు'],
    [['main-spelling'], 'Spelling in English letters', 'తమ్ముడు'],
    [['confirm-list', 'confirm-list'], 'Check a list', null],
    [['confirm-list'], 'Check a list', null],
    [['meaning', 'register'], 'Word', 'తమ్ముడు'],
    [['open-question'], 'Question', 'తమ్ముడు'],
  ])('names a card of %j', (categories, label, word) => {
    const parts = categories.map((category, at) => item({ item_id: `i${at}`, category }));
    expect(cardTitle(cardsOf(parts)[0]!, new Set())).toEqual({ label, word });
  });
});

describe('"Show English"', () => {
  const example = { script: 'నా', translation_en: 'my' };

  it('shows only when English can show', () => {
    expect(canShowEnglish([record], new Set())).toBe(true);
    expect(canShowEnglish([record], new Set(['meanings_en']))).toBe(false);
    expect(canShowEnglish([{ ...record, example }], new Set(['meanings_en']))).toBe(true);
    expect(canShowEnglish([{ ...record, example }], new Set(['meanings_en', 'example']))).toBe(
      false,
    );
    expect(canShowEnglish([], new Set())).toBe(false);
  });
});

describe('the end of a set', () => {
  it.each([
    [['done', 'exported'], 'Everything is answered'],
    [['done', 'skipped', null], 'You went through all the questions'],
    [['done', null], 'You answered all the questions that this version can show'],
    [[null, null], 'No questions for this version yet'],
  ] as const)('%j says %s', (statuses, title) => {
    expect(endText(statuses).title).toBe(title);
  });
});

describe('the question', () => {
  it('names the control with the question cell', () => {
    const cells = [
      { header: 'Word', text: 'తమ్ముడు' },
      { header: 'Question', text: 'Right?' },
    ];
    expect(promptOf(cells)).toEqual({ main: 'Right?', others: [cells[0]] });
    expect(promptOf([cells[0]!])).toEqual({ main: 'తమ్ముడు', others: [] });
  });
});

it('opens a set with work first', () => {
  const set = (id: string, over: object) => ({
    assignment_id: id,
    batch_number: id,
    title: id,
    language: 'te',
    closed: false,
    items: 2,
    answered: 2,
    skipped: 0,
    left: 0,
    exported: 0,
    ...over,
  });
  expect(pickAssignment([set('1', {}), set('2', { skipped: 1 }), set('3', { left: 1 })])).toBe('3');
  expect(pickAssignment([set('1', {}), set('2', { skipped: 1 })])).toBe('2');
  expect(pickAssignment([set('1', { left: 1, closed: true }), set('2', { left: 1 })])).toBe('2');
  expect(pickAssignment([set('1', {})])).toBe('1');
  expect(pickAssignment([])).toBeNull();
});
