/**
 * The spaced repetition scheduler (ADR-0011, docs/specs/spaced-repetition.md): Leitner boxes as a
 * pure fold over `srs.reviewed` events. It reads no clock, no time zone, no locale, no content pack
 * and no random source, and it uses integer arithmetic only. So every device gets the same cards
 * from the same events.
 */
import { compareReplayKeys, parseOccurredAt } from '../events/progress';
import type { UserEvent } from '../events/types';
import type { Facet, QuizType } from '../lesson/types';

// --- Constants (spec section 2). A change needs a spec PR. ------------------------------------

/** Days until the next review, for box 1 to box 7. */
export const INTERVAL_DAYS = [1, 3, 7, 14, 30, 60, 120] as const;
const DAY_MS = 86_400_000;
/** A card is due, and a `correct` is on time, this long before the due time. */
export const GRACE_MS = 43_200_000; // 12 hours
/** The most due reviews that a lesson starts with. The caller applies it, not this module. */
export const MAX_DUE_IN_LESSON = 10;

export const SRS_EVENT_TYPE = 'srs.reviewed';
export const SRS_EVENT_VERSION = 1;

// --- Types ------------------------------------------------------------------------------------

/** A lexeme, form, example or akshara ID. */
export type ItemRef = string;

export type Grade = 'correct' | 'hint' | 'wrong';

/** The payload of `srs.reviewed` v1 (ADR-0011 section 4). */
export interface SrsReviewedPayload {
  itemRef: ItemRef;
  quizType: Exclude<QuizType, 'tracing'>;
  promptFacet: Facet;
  answerFacet: Facet;
  grade: Grade;
  lessonId: string;
}

export interface CardFacets {
  readonly prompt: Facet;
  readonly answer: Facet;
}

/** The schedule state of one item ref. */
export interface Card {
  readonly itemRef: ItemRef;
  /** 1 to 7. */
  readonly box: number;
  /** Integer milliseconds since the epoch, UTC. */
  readonly due: number;
  /** Of the latest review that is not `matching`. Null if the card has only `matching` reviews. */
  readonly facets: CardFacets | null;
}

// --- Payload check ----------------------------------------------------------------------------

const ITEM_ID = /^[a-z0-9-]{1,64}$/;
const GRADES: readonly unknown[] = ['correct', 'hint', 'wrong'] satisfies Grade[];
const QUIZ_TYPES: readonly unknown[] = [
  'recognition',
  'recall',
  'listening',
  'matching',
] satisfies SrsReviewedPayload['quizType'][];
const FACETS: readonly unknown[] = ['script', 'audio', 'gloss', 'romanization'] satisfies Facet[];

type ReadFields = Omit<SrsReviewedPayload, 'lessonId'>;

/** The fields that the scheduler reads, or null for a bad payload. It does not read `lessonId`. */
function readPayload(payload: Record<string, unknown> | undefined): ReadFields | null {
  const { itemRef, quizType, promptFacet, answerFacet, grade } = payload ?? {};
  const valid =
    typeof itemRef === 'string' &&
    ITEM_ID.test(itemRef) &&
    QUIZ_TYPES.includes(quizType) &&
    FACETS.includes(promptFacet) &&
    FACETS.includes(answerFacet) &&
    promptFacet !== answerFacet &&
    GRADES.includes(grade);
  return valid ? ({ itemRef, quizType, promptFacet, answerFacet, grade } as ReadFields) : null;
}

// --- The fold ---------------------------------------------------------------------------------

const intervalMs = (box: number) => INTERVAL_DAYS[box - 1]! * DAY_MS;

/** The card after one review at time `t` (the transition table of ADR-0011 section 2). */
function review(card: Card | undefined, p: ReadFields, t: number): Card {
  // A due review never copies a `matching` step, so its facets are of no use.
  const facets: CardFacets | null =
    p.quizType === 'matching'
      ? (card?.facets ?? null)
      : { prompt: p.promptFacet, answer: p.answerFacet };

  let box = 1; // The first review of a ref, and `wrong`.
  if (card && p.grade === 'hint') box = Math.max(card.box - 1, 1);
  if (card && p.grade === 'correct') {
    // An early `correct` moves nothing.
    if (t < card.due - GRACE_MS) return { ...card, facets };
    box = Math.min(card.box + 1, INTERVAL_DAYS.length);
  }
  return { itemRef: p.itemRef, box, due: t + intervalMs(box), facets };
}

/**
 * The cards that the events give. The events can be in any order and can hold other event types.
 * Duplicate IDs count once. Rejected events, unknown versions, bad times and bad payloads are
 * skipped, never an error.
 */
export function schedule(events: Iterable<UserEvent>): Map<ItemRef, Card> {
  // Each time is parsed once. A parse inside the sort made the rebuild many times slower.
  const unique = new Map<string, { t: number; e: UserEvent }>();
  for (const e of events) {
    if (e.type !== SRS_EVENT_TYPE || e.v !== SRS_EVENT_VERSION || e.rejected) continue;
    const t = parseOccurredAt(e.occurredAt);
    if (!Number.isNaN(t)) unique.set(e.id, { t, e });
  }

  const ordered = [...unique.values()].sort((a, b) => compareReplayKeys(a.t, a.e.id, b.t, b.e.id));
  const cards = new Map<ItemRef, Card>();
  for (const { t, e } of ordered) {
    const p = readPayload(e.payload);
    if (p) cards.set(p.itemRef, review(cards.get(p.itemRef), p, t));
  }
  return cards;
}

/**
 * The cards that are due at `now` (integer milliseconds): most overdue first, then by item ref in
 * code unit order. It applies no limit and does not look at the content pack.
 */
export function dueCards(cards: ReadonlyMap<ItemRef, Card>, now: number): Card[] {
  return [...cards.values()]
    .filter((card) => now >= card.due - GRACE_MS)
    .sort((a, b) => a.due - b.due || (a.itemRef < b.itemRef ? -1 : a.itemRef > b.itemRef ? 1 : 0));
}
