/**
 * The check of an `srs.reviewed` v1 payload (ADR-0011 section 4). The scheduler and the progress
 * fold use this one check, so both skip the same events.
 */
import type { Facet, ReviewEvent } from '../lesson/types';

export type Grade = ReviewEvent['outcome'];

/** The payload of `srs.reviewed` v1 (ADR-0011 section 4). */
export type SrsReviewedPayload = {
  itemRef: string;
  quizType: ReviewEvent['quizType'];
  promptFacet: Facet;
  answerFacet: Facet;
  grade: Grade;
  lessonId: string;
};

/** The one ID form for `itemRef` and `lessonId` (ADR-0011 section 4, spec progress.md section 2). */
export const ID = /^[a-z0-9-]{1,64}$/;

/** True if the payload has exactly these keys (no more, no fewer). */
export function hasOnlyKeys(
  payload: Record<string, unknown> | undefined,
  keys: readonly string[],
): boolean {
  if (!payload || typeof payload !== 'object') return false;
  const own = Object.keys(payload);
  return own.length === keys.length && keys.every((k) => Object.hasOwn(payload, k));
}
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

/**
 * The payload, or null for one that does not match the v1 schema (ADR-0011 section 4, rule 2).
 * The check covers the whole payload, also `quizType`, `lessonId` and extra fields.
 */
export function readSrsPayload(
  payload: Record<string, unknown> | undefined,
): SrsReviewedPayload | null {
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
  return valid
    ? ({ itemRef, quizType, promptFacet, answerFacet, grade, lessonId } as SrsReviewedPayload)
    : null;
}
