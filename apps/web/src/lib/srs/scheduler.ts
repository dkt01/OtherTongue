/**
 * The spaced repetition scheduler (ADR-0011, docs/specs/spaced-repetition.md): Leitner boxes as a
 * pure fold over `srs.reviewed` events. It reads no clock, no time zone, no locale, no content pack
 * and no random source, and it uses integer arithmetic only. So every device gets the same cards
 * from the same events.
 */
import { compareReplayKeys, parseOccurredAt } from '../events/progress';
import type { UserEvent } from '../events/types';
import type { Facet, ReviewEvent } from '../lesson/types';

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

/** The outcome of a scored step. A skipped step gives no event. */
export type Grade = ReviewEvent['outcome'];

/** The payload of `srs.reviewed` v1 (ADR-0011 section 4). */
export interface SrsReviewedPayload {
  itemRef: ItemRef;
  quizType: ReviewEvent['quizType'];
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
  /** Of the latest review. */
  readonly facets: CardFacets;
}

// --- Payload check ----------------------------------------------------------------------------

const ID = /^[a-z0-9-]{1,64}$/;
// A `Record` makes the type check fail when an enum gets a value that is not listed here.
const GRADES: Record<Grade, true> = { correct: true, hint: true, wrong: true };
const QUIZ_TYPES: Record<SrsReviewedPayload['quizType'], true> = {
  recognition: true,
  recall: true,
  listening: true,
  matching: true,
};
const FACETS: Record<Facet, true> = { script: true, audio: true, gloss: true, romanization: true };

const isKey = (record: object, value: unknown) =>
  typeof value === 'string' && Object.hasOwn(record, value);

const isId = (value: unknown) => typeof value === 'string' && ID.test(value);

/** The fields that the scheduler uses. */
type UsedFields = Pick<SrsReviewedPayload, 'itemRef' | 'promptFacet' | 'answerFacet' | 'grade'>;

/**
 * The fields that the scheduler uses, or null for a payload that does not match the v1 schema
 * (ADR-0011 section 4, rule 2). The check covers the whole payload, also `quizType`, `lessonId`
 * and extra fields.
 */
function readPayload(payload: Record<string, unknown> | undefined): UsedFields | null {
  const { itemRef, quizType, promptFacet, answerFacet, grade, lessonId, ...extra } = payload ?? {};
  const valid =
    isId(itemRef) &&
    isKey(QUIZ_TYPES, quizType) &&
    isKey(FACETS, promptFacet) &&
    isKey(FACETS, answerFacet) &&
    promptFacet !== answerFacet &&
    isKey(GRADES, grade) &&
    isId(lessonId) &&
    Object.keys(extra).length === 0;
  return valid ? ({ itemRef, promptFacet, answerFacet, grade } as UsedFields) : null;
}

// --- The fold ---------------------------------------------------------------------------------

const intervalMs = (box: number) => INTERVAL_DAYS[box - 1]! * DAY_MS;

/** The card after one review at time `t` (the transition table of ADR-0011 section 2). */
function review(card: Card | undefined, p: UsedFields, t: number): Card {
  // Every review replaces the facets, also an early `correct` (ADR-0011 section 2, rule 3).
  const facets: CardFacets = { prompt: p.promptFacet, answer: p.answerFacet };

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
  const unique = new Map<string, { id: string; t: number; p: UsedFields }>();
  for (const e of events) {
    if (e.type !== SRS_EVENT_TYPE || e.v !== SRS_EVENT_VERSION || e.rejected) continue;
    const t = parseOccurredAt(e.occurredAt);
    const p = readPayload(e.payload);
    if (p && !Number.isNaN(t)) unique.set(e.id, { id: e.id, t, p });
  }

  const ordered = [...unique.values()].sort((a, b) => compareReplayKeys(a.t, a.id, b.t, b.id));
  const cards = new Map<ItemRef, Card>();
  for (const { t, p } of ordered) {
    cards.set(p.itemRef, review(cards.get(p.itemRef), p, t));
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
    .sort((a, b) => compareReplayKeys(a.due, a.itemRef, b.due, b.itemRef));
}
