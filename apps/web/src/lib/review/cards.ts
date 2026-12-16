/**
 * The logic of the item cards of /review (docs/specs/review-portal.md section 6): the rows of one
 * group are the parts of one card, what the reviewer said about each part, what comes next, and
 * what the card must not show yet.
 */
import { shuffle } from '../lesson/random';
import type {
  AnswerBody,
  ContextRecord,
  ContextRegister,
  QuestionCell,
  QueueAssignment,
  ReviewCategory,
  ReviewBlock,
  ReviewItem,
} from '../api/client';
import type { AnswerState } from './outbox.svelte';

/** The answer control of a part. `choice`: radio buttons with "Other". `text`: a text field. */
export type Control = 'choice' | 'text';

/**
 * The control of each category. `null`: this version has no card for it. A set never holds
 * `audio` or `vulgar` (section 6, rule 6).
 */
const CONTROLS: Record<ReviewCategory, Control | null> = {
  script: 'choice',
  meaning: 'choice',
  register: 'choice',
  kin: 'choice',
  forms: 'choice',
  'alt-word': 'text',
  romanization: 'choice',
  'main-spelling': 'choice',
  phrase: 'choice',
  'confirm-list': 'choice',
  'open-question': 'text',
  audio: null,
  vulgar: null,
};

export const controlOf = (item: ReviewItem): Control | null => CONTROLS[item.category] ?? null;

/** One of many short yes-or-no checks of a list. Its choices stand side by side. */
export const isListRow = (item: ReviewItem) =>
  item.category === 'romanization' || item.category === 'confirm-list';

/**
 * The order of the choices of each part, for one show of a card (section 8, rule 12). List rows
 * with the same choices share one order, so that "yes" does not change sides between rows.
 */
export function choiceOrders(random: () => number) {
  const shared = new Map<string, string[]>();
  return (item: ReviewItem): string[] => {
    if (!isListRow(item)) return shuffle(item.choices, random);
    const key = JSON.stringify([...item.choices].sort());
    const order = shared.get(key) ?? shuffle(item.choices, random);
    shared.set(key, order);
    return order;
  };
}

/**
 * The line above a part, and its instructions with no heading: the card has its own heading line.
 * A list row or a main-spelling row does not repeat what the part above it shows.
 */
export function partHead(items: readonly ReviewItem[], at: number) {
  const prose = (item: ReviewItem): ReviewBlock[] =>
    item.instructions.filter((block) => block.kind !== 'h');
  const item = items[at]!;
  const above = isListRow(item) || item.category === 'main-spelling' ? items[at - 1] : undefined;
  const heading = above?.heading === item.heading ? '' : item.heading;
  const count = items.length > 1 ? `Part ${at + 1} of ${items.length}` : '';
  const repeated = above && JSON.stringify(prose(above)) === JSON.stringify(prose(item));
  return {
    kicker: [heading, count].filter(Boolean).join(' — '),
    instructions: repeated ? [] : prose(item),
  };
}

/**
 * The choice that opens a field for what the reviewer says instead: "no" of a phrase row
 * (section 6). The server takes a text with this choice only (section 2.5, step 7).
 */
export const alternativeOf = (item: ReviewItem): string | null =>
  item.category === 'phrase'
    ? (item.choices.find((choice) => choice.trim().toLowerCase() === 'no') ?? null)
    : null;

/** The name of a spelling card, which holds rows of both spelling categories. */
const SPELLING = 'Spelling in English letters';

const CATEGORY_LABELS: Record<ReviewCategory, string> = {
  script: 'Telugu spelling',
  meaning: 'Meaning',
  register: 'How formal',
  kin: 'Family word',
  forms: 'Word forms',
  'alt-word': 'Another word',
  romanization: SPELLING,
  'main-spelling': SPELLING,
  phrase: 'Phrase',
  'confirm-list': 'Check a list',
  'open-question': 'Question',
  audio: 'Sound',
  vulgar: 'Word',
};

export const REGISTER_LABELS: Record<ContextRegister, string> = {
  // The words of the register choices (spec section 3.5).
  colloquial: 'casual',
  neutral: 'normal',
  formal: 'formal',
  literary: 'bookish',
  'old-fashioned': 'old-fashioned',
  slang: 'slang',
  vulgar: 'vulgar',
};

/** The rows of one group, in position order. */
export interface Card {
  group: string;
  items: ReviewItem[];
}

export function cardsOf(items: readonly ReviewItem[]): Card[] {
  const groups = new Map<string, ReviewItem[]>();
  for (const item of items) {
    const parts = groups.get(item.group);
    if (parts) parts.push(item);
    else groups.set(item.group, [item]);
  }
  return [...groups].map(([group, parts]) => ({ group, items: parts }));
}

/** A card with one part that this version cannot show is not shown in part. */
export const isSupported = (card: Card) => card.items.every((item) => controlOf(item) !== null);

/** What the reviewer said about a part, or null. */
export interface Given {
  kind: AnswerBody['kind'];
  choice: string | null;
  text: string | null;
}

/** The server or the client refused the answer, and it left the store. */
const refused = (local: AnswerState | null) =>
  local?.state === 'notSent' && !local.retry ? local : null;

/**
 * The answer that the card shows: the newest one of this page, or else the one of the items
 * route. A refused answer does not count.
 */
export function given(item: ReviewItem, local: AnswerState | null): Given | null {
  const from = local && !refused(local) ? local.body : item.answer;
  return from ? { kind: from.kind, choice: from.choice ?? null, text: from.text ?? null } : null;
}

/** The text that the server did not take (`422 invalid_text`): it stays in its field. */
export function refusedText(local: AnswerState | null): string | null {
  const last = refused(local);
  return last?.code === 'invalid_text' ? (last.body.text ?? '') : null;
}

/** The choice that went with a text that the server did not take. Null: the text of "Other". */
export function refusedChoice(local: AnswerState | null): string | null {
  const last = refused(local);
  return last?.code === 'invalid_text' && 'choice' in last.body ? (last.body.choice ?? null) : null;
}

export type PartStatus = 'open' | 'answered' | 'notSure' | 'skipped' | 'exported';

export function partStatus(item: ReviewItem, local: AnswerState | null): PartStatus {
  if (item.state === 'exported' || refused(local)?.code === 'item_exported') return 'exported';
  const answer = given(item, local);
  if (!answer) return 'open';
  if (answer.kind === 'skipped') return 'skipped';
  return answer.kind === 'not_sure' ? 'notSure' : 'answered';
}

export type CardStatus = 'open' | 'done' | 'notSure' | 'skipped' | 'exported';

export function cardStatus(parts: readonly PartStatus[]): CardStatus {
  if (parts.every((part) => part === 'exported')) return 'exported';
  if (parts.includes('open')) return 'open';
  if (parts.includes('skipped')) return 'skipped';
  return parts.every((part) => part === 'notSure' || part === 'exported') ? 'notSure' : 'done';
}

/** A part that still waits for an answer. A skipped one comes back. */
export const waits = (part: PartStatus) => part === 'open' || part === 'skipped';

/**
 * The parts that "Not sure" or "Skip" answers: those with no answer. On a card with an answer for
 * each part, "Not sure" answers all parts that can still change, and "Skip" answers none, so no
 * answer is lost.
 */
export function targets(parts: readonly PartStatus[], kind: 'not_sure' | 'skipped'): number[] {
  const all = parts.map((_, at) => at).filter((at) => parts[at] !== 'exported');
  const waiting = all.filter((at) => waits(parts[at]!));
  return waiting.length > 0 || kind === 'skipped' ? waiting : all;
}

/**
 * The card to open after the card `from` (-1 at the start of a visit): the next one with no
 * answer, then the next skipped one. `null`: a card that this version cannot show.
 */
export function nextCard(statuses: readonly (CardStatus | null)[], from: number): number | null {
  for (const wanted of ['open', 'skipped'] as const) {
    for (let step = 1; step <= statuses.length; step += 1) {
      const at = (from + step) % statuses.length;
      if (at !== from && statuses[at] === wanted) return at;
    }
  }
  return null;
}

export type HiddenField = 'romanizations' | 'script' | 'example' | 'meanings_en' | 'register';

const HIDES: Partial<Record<ReviewCategory, HiddenField[]>> = {
  romanization: ['romanizations'],
  'main-spelling': ['romanizations'],
  script: ['script', 'example'],
  meaning: ['meanings_en', 'example'],
  register: ['register'],
};

/**
 * The context fields that the card does not show yet (section 6, rule 2): each field that a part
 * asks about, until every such part has an answer. A skip is not an answer here.
 */
export function hiddenFields(
  items: readonly ReviewItem[],
  parts: readonly PartStatus[],
): Set<HiddenField> {
  return new Set(
    items.flatMap((item, at) => (waits(parts[at]!) ? (HIDES[item.category] ?? []) : [])),
  );
}

/** The context records of all parts, each one once. */
export function contextOf(card: Card): ContextRecord[] {
  const records = new Map<string, ContextRecord>();
  for (const item of card.items) {
    for (const record of item.context ?? []) records.set(JSON.stringify(record), record);
  }
  return [...records.values()];
}

/** True when "Show English" can change what the card shows. */
export function canShowEnglish(
  records: readonly ContextRecord[],
  hidden: ReadonlySet<HiddenField>,
): boolean {
  return records.some(
    (record) =>
      (!hidden.has('meanings_en') && record.meanings_en.length > 0) ||
      (!hidden.has('example') && Boolean(record.example)),
  );
}

/** What the page says when no card is open. `null`: a card that this version cannot show. */
export function endText(statuses: readonly (CardStatus | null)[]) {
  if (statuses.every((status) => status === null)) {
    return {
      title: 'No questions for this version yet',
      body: 'This version of the app cannot show these questions.',
    };
  }
  if (statuses.includes('skipped')) {
    return {
      title: 'You went through all the questions',
      body: 'Thank you. The skipped questions stay in the list.',
    };
  }
  return {
    title: statuses.includes(null)
      ? 'You answered all the questions that this version can show'
      : 'Everything is answered',
    body: 'Thank you. There are no more questions for now.',
  };
}

/** The name of a card in the list. The word comes from the context, when it may show. */
export function cardTitle(card: Card, hidden: ReadonlySet<HiddenField>) {
  const only = (...wanted: ReviewCategory[]) =>
    card.items.every((item) => wanted.includes(item.category));
  // A list has many words, so no one word names it.
  if (only('confirm-list')) return { label: CATEGORY_LABELS['confirm-list'], word: null };
  const word = hidden.has('script') ? undefined : contextOf(card)[0]?.script;
  const label = only('romanization', 'main-spelling')
    ? SPELLING
    : card.items.length > 1
      ? 'Word'
      : CATEGORY_LABELS[card.items[0]!.category];
  return { label, word: word ?? null };
}

/** The question cell that names the answer control, and the cells that go with it. */
export function promptOf(cells: readonly QuestionCell[]) {
  const main = cells.find((cell) => cell.header === 'Question') ?? cells.at(-1);
  return { main: main?.text ?? '', others: cells.filter((cell) => cell !== main) };
}

/** The set that opens first: one with new items, then one with skipped items, then the first. */
export function pickAssignment(list: readonly QueueAssignment[]): string | null {
  const open = list.filter((each) => !each.closed);
  const picked =
    open.find((each) => each.left > 0) ?? open.find((each) => each.skipped > 0) ?? list[0];
  return picked?.assignment_id ?? null;
}
