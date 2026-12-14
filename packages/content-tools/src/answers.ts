/**
 * Small tests of batch file cells, shared by the parsers and the checks. A leaf module: it imports
 * nothing, so each of them can use it without an import cycle.
 */

const NOT_AN_ANSWER = new Set(['', 'not sure', 'unknown', 'skipped', '?', '-']);

/** Batch file rule 4: trim, lower case, drop one trailing `.`, and it must not be a non-answer. */
export function isValidAnswer(cell: string): boolean {
  const v = cell.trim().toLowerCase().replace(/\.$/, '').trim();
  return !NOT_AN_ANSWER.has(v);
}

/** Trim, and make each run of white space one space. */
export function collapse(s: string): string {
  return s.trim().replace(/\s+/g, ' ');
}

/** The question columns of a table: those whose header has the whole word "your" (rule 3). */
export function answerColumns(header: string[]): number[] {
  return header.flatMap((h, c) => (/\byour\b/i.test(h) ? [c] : []));
}

/** Is this `**Batch:**` value the value of an audio batch file (`A<n>`)? */
export function isAudio(batch: string | null): boolean {
  return /^A[0-9]+$/.test(batch ?? '');
}
