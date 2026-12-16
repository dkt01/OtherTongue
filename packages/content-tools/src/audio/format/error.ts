/** A file that its profile does not accept (ADR-0017 section 2, rule 5). */
export class FormatError extends Error {
  override name = 'FormatError';
}

export function check(ok: boolean, problem: string): asserts ok {
  if (!ok) throw new FormatError(problem);
}

/**
 * The longest clip of both profiles. `generation.max_length` of the TTS profile gives 30.3 s at
 * most.
 */
export const MAX_SECONDS = 35;
