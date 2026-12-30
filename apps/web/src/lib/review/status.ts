/**
 * What /review says about an answer or a comment after a send (docs/specs/review-portal.md
 * section 8, rules 5 and 9), and the progress of a set.
 */
import type { ReviewItem } from '../api/client';
import {
  cardStatus,
  cardTitle,
  given,
  hiddenFields,
  isSupported,
  partStatus,
  promptOf,
  refusedText,
  waits,
  type Card,
  type CardStatus,
  type Given,
  type PartStatus,
} from './cards';
import type { AnswerState, CommentState, FailReason, SendState } from './outbox.svelte';

export interface Note {
  text: string;
  tone: 'wait' | 'ok' | 'bad';
  /** The entry is still in the store: the same key and body can go again. */
  retry: boolean;
}

const SENT: Note = { text: 'Sent', tone: 'ok', retry: false };

const WHY: Record<FailReason, string> = {
  network: 'No connection.',
  server: 'The server did not answer.',
  signIn: 'Sign in again.',
  terms: 'Agree to the new terms first.',
  rateLimited: 'Too many at once. It goes again soon.',
  update: 'Load the new version of the app.',
};

/** Why the server refused it. */
const REFUSED: Record<string, string> = {
  item_exported: 'The team collected your earlier answer, so it is final.',
  set_closed: 'This question set is closed.',
  invalid_text: 'Change the text, then send it again.',
  comment_limit: 'This question takes no more comments.',
};

/** `null`: a held "Not sure" or "Skip", which its Undo button shows. */
export function noteOf(state: SendState): Note | null {
  if (state.state === 'held') return null;
  if (state.state !== 'notSent') {
    return state.state === 'sending' ? { text: 'Sending…', tone: 'wait', retry: false } : SENT;
  }
  const why = state.retry ? WHY[state.reason] : (REFUSED[state.code] ?? 'Answer again.');
  // A refused build sends nothing until the page loads again.
  const retry = state.retry && state.reason !== 'update';
  return { text: `Not sent. ${why}`, tone: 'bad', retry };
}

/** The answer in words, for a part and for "My answers". Empty with no answer. */
export function answerText(answer: Given | null): string {
  if (!answer) return '';
  if (answer.kind === 'not_sure') return 'Not sure';
  if (answer.kind === 'skipped') return 'Skipped';
  return [answer.choice, answer.text].filter(Boolean).join(': ');
}

/**
 * The line under a part. `refused` is the code of a refusal that the store forgot after a new read
 * of the items.
 */
export function partNote(
  item: ReviewItem,
  local: AnswerState | null,
  refused?: string,
): Note | null {
  let note: Note | null = null;
  if (local) note = noteOf(local);
  else if (refused) note = noteOf({ state: 'notSent', retry: false, code: refused });
  else if (item.state === 'sent' && item.answer) note = SENT;
  const answer = given(item, local);
  // The radio buttons do not show these two answers.
  if (!note || (answer?.kind !== 'not_sure' && answer?.kind !== 'skipped')) return note;
  return { ...note, text: `Your answer: ${answerText(answer)}. ${note.text}` };
}

/** True when the card has something to show in "My answers". A skip is not an answer. */
export const isAnswered = (parts: readonly PartStatus[]) =>
  parts.some((part) => part !== 'open' && part !== 'skipped');

/** A time for one row, for the estimate. The pilot gives the real number. */
const SECONDS_PER_ROW = 15;

/** The cards that this version can show, and the time for the rows with no answer. */
export function progressOf(cards: readonly { status: CardStatus | null; parts: PartStatus[] }[]) {
  const shown = cards.filter((card) => card.status !== null);
  const done = shown.filter((card) => card.status !== 'open' && card.status !== 'skipped').length;
  const left = shown.flatMap((card) => card.parts).filter(waits).length;
  return { done, total: shown.length, minutes: Math.ceil((left * SECONDS_PER_ROW) / 60) };
}

/** The one line for a whole card: a failure first, then a send that runs, then "Sent". */
export function worst(notes: readonly (Note | null)[]): Note | null {
  for (const tone of ['bad', 'wait', 'ok'] as const) {
    const found = notes.find((note) => note?.tone === tone);
    if (found) return found;
  }
  return null;
}

/** What the list shows about one card. `refusals`: see `partNote`. */
export function viewOf(
  card: Card,
  states: (AnswerState | null)[],
  comments: CommentState[][],
  refusals: ReadonlyMap<string, string>,
) {
  const parts = card.items.map((item, at) => partStatus(item, states[at]!));
  const notes = card.items.map((item, at) =>
    partNote(item, states[at]!, refusals.get(item.item_id)),
  );
  const all = [...notes, ...comments.flat().map(noteOf)];
  return {
    card,
    states,
    comments,
    parts,
    notes,
    status: isSupported(card) ? cardStatus(parts) : null,
    title: cardTitle(card, hiddenFields(card.items, parts)),
    held: states.some((state) => state?.state === 'held'),
    /** A text that the server did not take waits at its field. */
    refused: states.some((state) => refusedText(state) !== null),
    note: worst(all),
    /** Something of this card can go again with the same key. */
    retry: all.some((note) => note?.retry),
    /** The reviewer's answers in words, for "My answers". */
    answers: card.items.flatMap((item, at) => {
      const answer = given(item, states[at]!);
      if (!answer || answer.kind === 'skipped') return [];
      return [
        { id: item.item_id, question: promptOf(item.question).main, answer: answerText(answer) },
      ];
    }),
  };
}

export type CardView = ReturnType<typeof viewOf>;

/** What the line of a card shows (CardHead.svelte), for a text card and an audio card. */
export type HeadView = Pick<
  CardView,
  'title' | 'status' | 'refused' | 'note' | 'retry' | 'held' | 'answers'
> & { card: { group: string } };

/** Each answer or comment that was not sent, with an id that is new for each new failure. */
export function failuresOf(views: readonly CardView[]) {
  return views.flatMap((view, at) => {
    const notes = view.card.items.flatMap((item, part) => [
      { id: item.item_id, note: view.notes[part] },
      ...view.comments[part]!.map((each) => ({ id: each.key, note: noteOf(each) })),
    ]);
    return notes.flatMap(({ id, note }) =>
      note?.tone === 'bad'
        ? [{ id: `${id} ${note.text}`, text: `Card ${at + 1}: ${note.text}` }]
        : [],
    );
  });
}
