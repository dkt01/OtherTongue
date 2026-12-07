/** One problem found in one content file. */
export interface ContentError {
  /** Path relative to the content root, with forward slashes. */
  file: string;
  /** The item ID from the file, or the file name stem when the ID is not readable. */
  id: string;
  /** The field that has the problem, for example `forms[0].kind`. Empty for a whole-file problem. */
  field: string;
  problem: string;
}

/**
 * Escape control and format characters (and U+2028 and U+2029), so that author text cannot
 * fake a CI annotation (a line that starts with `::error`) or hide text with direction marks.
 */
export function escapeControl(s: string): string {
  return s.replace(/[\p{Cc}\p{Cf}\u{2028}\u{2029}]/gu, (ch) => {
    const cp = ch.codePointAt(0) ?? 0;
    return '\\u{' + cp.toString(16) + '}';
  });
}

export function formatError(e: ContentError): string {
  const field = e.field === '' ? '(file)' : e.field;
  return escapeControl(`${e.file}: ${e.id}: ${field}: ${e.problem}`);
}
