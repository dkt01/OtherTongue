/** A file that its profile does not accept (ADR-0017 section 2, rule 5). */
export class FormatError extends Error {
  override name = 'FormatError';
}

export function check(ok: boolean, problem: string): asserts ok {
  if (!ok) throw new FormatError(problem);
}
