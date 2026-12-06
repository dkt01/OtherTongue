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

export function formatError(e: ContentError): string {
  const field = e.field === '' ? '(file)' : e.field;
  return `${e.file}: ${e.id}: ${field}: ${e.problem}`;
}
