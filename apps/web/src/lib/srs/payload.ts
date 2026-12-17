/**
 * The check of an `srs.reviewed` payload, v1 and v2 (ADR-0011 section 4). The scheduler and the
 * progress fold use this one check, so both skip the same events.
 */
import type { Facet, ReviewEvent } from '../lesson/types';

export type Grade = ReviewEvent['outcome'];

/** The payload of `srs.reviewed` v1, and of v2 with `variant` (ADR-0011 section 4). */
export type SrsReviewedPayload = {
  itemRef: string;
  quizType: ReviewEvent['quizType'];
  promptFacet: Facet;
  answerFacet: Facet;
  grade: Grade;
  lessonId: string;
  /** Only in v2: the learner answered with letter names (ADR-0010 section 5, rule 13). */
  variant?: 'non-visual';
};

/** The payload version: 2 only with `variant`. */
export const srsVersion = (payload: object): 1 | 2 => ('variant' in payload ? 2 : 1);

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
 * The payload, or null for one that does not match the schema of its `v` (ADR-0011 section 4,
 * rule 2), and for an unknown `v`. The check covers the whole payload, also `quizType`,
 * `lessonId` and extra fields. v2 also needs `variant`, a `script` facet and no `recall`.
 */
export function readSrsPayload(
  payload: Record<string, unknown> | undefined,
  v: number,
): SrsReviewedPayload | null {
  const { variant, ...rest } = payload ?? {};
  const { itemRef, quizType, promptFacet, answerFacet, grade, lessonId, ...extra } = rest;
  const versionFits =
    v === 1
      ? !!payload && !Object.hasOwn(payload, 'variant')
      : v === 2 &&
        variant === 'non-visual' &&
        quizType !== 'recall' &&
        (promptFacet === 'script' || answerFacet === 'script');
  const valid =
    versionFits &&
    isId(itemRef) &&
    isKey(QUIZ_TYPES, quizType) &&
    isKey(FACETS, promptFacet) &&
    isKey(FACETS, answerFacet) &&
    promptFacet !== answerFacet &&
    isKey(GRADES, grade) &&
    isId(lessonId) &&
    Object.keys(extra).length === 0;
  if (!valid) return null;
  const read = { itemRef, quizType, promptFacet, answerFacet, grade, lessonId };
  return (v === 2 ? { ...read, variant } : read) as SrsReviewedPayload;
}
