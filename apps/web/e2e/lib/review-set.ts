/** A made-up review set for the tests of the item cards of /review. It is not a real batch. */
import type { ContextRecord, ReviewItem, ReviewItems, ReviewQueue } from '../../src/lib/api/client';

export const SET_ID = '6d1f0a52-3b7e-4c11-9a0e-1f2b3c4d5e6f';

const brother: ContextRecord = {
  type: 'lexeme',
  script: 'తమ్ముడు',
  romanizations: ['thammudu', 'tammudu'],
  meanings_en: ['younger brother'],
  register: 'colloquial',
  example: { script: 'నా తమ్ముడు ఇంట్లో ఉన్నాడు.', translation_en: 'My brother is at home.' },
};
const grandfather: ContextRecord = {
  type: 'lexeme',
  script: 'తాతయ్య',
  romanizations: ['thathayya'],
  meanings_en: ['grandfather'],
  register: 'neutral',
  example: null,
};

const item = (
  at: number,
  over: Partial<ReviewItem> & Pick<ReviewItem, 'category' | 'group'>,
): ReviewItem => ({
  item_id: `00000000-0000-4000-8000-00000000000${at}`,
  row_id: `B900-0${at}`,
  position: at,
  heading: 'Part B. Words',
  instructions: [{ kind: 'h', level: 2, text: 'Part B. Words' }],
  question: [{ header: 'Question', text: 'Is this right?' }],
  choices: ['yes', 'no'],
  reason: null,
  context: null,
  state: 'not_answered',
  answer: null,
  comments: [],
  ...over,
});

/** Card 1 has two parts, card 4 has no card in this version. */
export const items = (): ReviewItem[] => [
  item(1, {
    group: 'B900-01',
    category: 'meaning',
    question: [
      { header: 'Word', text: 'తమ్ముడు' },
      { header: 'Question', text: 'Is "younger brother" the right meaning?' },
    ],
    reason: 'Two lists give two meanings.',
    context: [brother],
  }),
  item(2, {
    group: 'B900-01',
    category: 'register',
    question: [{ header: 'Question', text: 'How formal is this word?' }],
    choices: ['casual', 'neutral', 'formal'],
    context: [brother],
  }),
  item(3, {
    group: 'B900-02',
    category: 'script',
    question: [{ header: 'Question', text: 'Which spelling of *grandfather* is right?' }],
    choices: ['తాతయ్య', 'తాతాయ్య'],
    context: [grandfather],
  }),
  item(4, {
    group: 'B900-03',
    category: 'alt-word',
    question: [{ header: 'Question', text: 'Which other word do you use for మామయ్య?' }],
    choices: [],
  }),
  item(5, { group: 'B900-04', category: 'audio' }),
];

const lexeme = (script: string, romanizations: string[], meaning: string): ContextRecord => ({
  type: 'lexeme',
  script,
  romanizations,
  meanings_en: [meaning],
  register: 'neutral',
  example: null,
});

const son = lexeme('కొడుకు', ['koduku', 'kodukhu'], 'son');
const mother = lexeme('అమ్మ', ['amma'], 'mother');
const father = lexeme('నాన్న', ['nanna'], 'father');
const house = lexeme('ఇల్లు', ['illu'], 'house');

/** One row of a list card: the question cell names what it asks about. */
const row = (
  at: number,
  group: string,
  category: ReviewItem['category'],
  heading: string,
  text: string,
  context: ContextRecord,
  choices = ['yes', 'no'],
) =>
  item(at, {
    group,
    category,
    heading,
    instructions: [{ kind: 'h', level: 2, text: heading }],
    question: [{ header: 'Question', text }],
    choices,
    context: [context],
  });

const SPELLING = 'Part A. Spelling in English letters';
const LIST = 'Part D. Quick confirm list';

/**
 * A spelling card, a phrase, a confirm list and an open question: the cards of the other
 * categories.
 */
export const moreItems = (): ReviewItem[] => [
  row(1, 'B900-11', 'romanization', SPELLING, 'Do people type కొడుకు as koduku?', son),
  row(2, 'B900-11', 'romanization', SPELLING, 'Do people type కొడుకు as kodukhu?', son),
  row(
    3,
    'B900-11',
    'main-spelling',
    SPELLING,
    'Which spelling of కొడుకు do you type most often?',
    son,
    ['koduku', 'kodukhu'],
  ),
  item(4, {
    group: 'B900-12',
    category: 'phrase',
    heading: 'Part B. Phrases',
    question: [
      { header: 'Phrase', text: 'మళ్ళీ కలుద్దాం' },
      { header: 'Question', text: 'Is this a natural way to say "see you again"?' },
    ],
  }),
  row(5, 'B900-13', 'confirm-list', LIST, 'Does అమ్మ mean "mother"?', mother),
  row(6, 'B900-13', 'confirm-list', LIST, 'Does నాన్న mean "father"?', father),
  row(7, 'B900-13', 'confirm-list', LIST, 'Does ఇల్లు mean "house"?', house),
  item(8, {
    group: 'B900-14',
    category: 'open-question',
    heading: 'Part C. Say it your way',
    instructions: [
      { kind: 'h', level: 2, text: 'Part C. Say it your way' },
      { kind: 'p', text: 'There is no wrong answer.' },
    ],
    question: [{ header: 'Question', text: "How do you greet a friend's mother?" }],
    choices: [],
  }),
];

export const reviewSet = (over: Partial<ReviewItems> = {}): ReviewItems => ({
  assignment_id: SET_ID,
  batch_number: '900',
  title: 'Made-up batch for tests',
  language: 'te',
  intro: [{ kind: 'p', text: '**How to answer:** pick one choice.' }],
  closed: false,
  items: items(),
  ...over,
});

export const setQueue = (): ReviewQueue => ({
  terms: { current_version: 'reviewer-terms-2026-12-11-1', accepted: true },
  contact_email: 'reviews@example.net',
  assignments: [
    {
      assignment_id: SET_ID,
      batch_number: '900',
      title: 'Made-up batch for tests',
      language: 'te',
      closed: false,
      items: 5,
      answered: 0,
      skipped: 0,
      left: 5,
      exported: 0,
    },
  ],
});
