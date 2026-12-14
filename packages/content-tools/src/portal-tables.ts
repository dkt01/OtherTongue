/**
 * Portal tables of text batch files: the `Category` and `Choices` columns (ADR-0008 section 13,
 * Amendment 2, rules P1 to P3 and P5). Pure functions, shared by the validator and the email
 * tools. Rule P6 (frozen cells) is batch file rule 5, in `check-batch-files.ts`.
 */
import { collapse, isValidAnswer } from './answers.ts';

/**
 * Rule P2: each category and the aspects that the linguist can put in `covers` for an answer.
 * `null` means "the aspects that the row names", which no tool can check.
 */
export const CATEGORY_ASPECTS: ReadonlyMap<string, readonly string[] | null> = new Map([
  ['romanization', ['romanization']],
  ['main-spelling', ['romanization']],
  ['script', ['script']],
  ['meaning', ['meaning']],
  ['register', ['register']],
  ['alt-word', []],
  ['phrase', ['text', 'register']],
  ['confirm-list', null],
  ['kin', ['kin-term', 'kin-use', 'kin-path']],
  ['forms', ['forms']],
  ['open-question', []],
  ['audio', []],
  ['vulgar', ['script', 'meaning', 'register']],
]);

/** Categories that the review tools refuse until epic OtherTongue-kd8s (rule P2). */
export const REFUSED_CATEGORIES: readonly string[] = ['audio', 'vulgar'];

/** The categories whose `Choices` cell is empty (rule P3). */
const FREE_CATEGORIES = new Set(['alt-word', 'open-question']);

const HEADERS = ['Category', 'Choices'] as const;

/** Headers that a linguist can write for one of the two columns by mistake, in lower case. */
const NEAR_HEADERS = new Map<string, (typeof HEADERS)[number]>([
  ['category', 'Category'],
  ['categories', 'Category'],
  ['choice', 'Choices'],
  ['choices', 'Choices'],
]);

/** The marks that rule 7 of section 3.5 of the portal spec refuses in a choice. */
const MARKDOWN_MARK = /[*`[]/;

/** The compare of two choices of rule P3. */
export const compareForm = (s: string) => collapse(s).toLowerCase();

export interface PortalColumns {
  category: number;
  choices: number;
}

/** The columns of a portal table, or null when the header has not both of them. */
export function portalColumns(header: string[]): PortalColumns | null {
  const category = header.indexOf('Category');
  const choices = header.indexOf('Choices');
  return category === -1 || choices === -1 ? null : { category, choices };
}

/** Rule P1: the problems of the header of one table of a text batch file. */
export function headerProblems(header: string[], answerColumns: number): string[] {
  const out: string[] = [];
  const count = (name: string) => header.filter((h) => h === name).length;
  // A table with no answer column is prose, unless it has both portal columns.
  if (answerColumns === 0 && portalColumns(header) === null) return out;
  for (const cell of header) {
    const name = NEAR_HEADERS.get(cell.replace(/[*`]/g, '').toLowerCase());
    if (name !== undefined && cell !== name)
      out.push(`the column header "${cell}" must be exactly "${name}"`);
  }
  for (const name of HEADERS) {
    if (count(name) > 1) out.push(`the column "${name}" appears ${count(name)} times`);
  }
  if (count('Category') > 0 !== count('Choices') > 0) {
    out.push('a table has both the "Category" and the "Choices" columns, or neither');
  }
  if (portalColumns(header) !== null && answerColumns !== 1) {
    out.push(
      `a table with "Category" and "Choices" has exactly one answer column, not ${answerColumns}`,
    );
  }
  return out;
}

/** Rule P3: the choices of a `Choices` cell, in order. An empty cell has none. */
export function splitChoices(cell: string): string[] {
  return collapse(cell) === '' ? [] : cell.split(';').map(collapse);
}

/** Rules P2 and P3: the problems of the `Category` and `Choices` cells of one row. */
export function rowProblems(
  category: string,
  choicesCell: string,
): { column: 'category' | 'choices'; problem: string }[] {
  const out: { column: 'category' | 'choices'; problem: string }[] = [];
  const known = CATEGORY_ASPECTS.has(category);
  if (!known) {
    out.push({
      column: 'category',
      problem: `"${category}" is not a category; use one of ${[...CATEGORY_ASPECTS.keys()].join(', ')} (rule P2)`,
    });
  }
  if (category === 'audio') {
    out.push({
      column: 'category',
      problem:
        '"audio" is not allowed in a text batch file; audio rows are in audio batch files (rule P2)',
    });
  }
  const bad = (problem: string) => out.push({ column: 'choices', problem });
  const choices = splitChoices(choicesCell);
  if (known && category !== 'audio') {
    if (FREE_CATEGORIES.has(category)) {
      if (choices.length > 0)
        bad(`the Choices cell of a "${category}" row is empty (rule P3), not "${choicesCell}"`);
    } else if (choices.length < 2) {
      bad(`a "${category}" row has two or more choices, separated by ";" (rule P3)`);
    }
  }
  const seen = new Set<string>();
  for (const choice of choices) {
    if (seen.has(compareForm(choice))) bad(`the choice "${choice}" appears twice (rule P3)`);
    seen.add(compareForm(choice));
    if (!isValidAnswer(choice))
      bad(`"${choice}" is not a choice: it must pass the test of a valid answer (rule P3)`);
    if (/^(?:other|no):/i.test(choice))
      bad(`the choice "${choice}" must not start with "other:" or "no:" (rule P3)`);
    if (choice.includes('|'))
      bad(`the choice "${choice}" has a "|"; an escaped "\\|" is not allowed either (rule P3)`);
    // review:email and the portal show a choice as it is, and rule P5 compares the raw cell.
    if (MARKDOWN_MARK.test(choice))
      bad(
        `the choice "${choice}" has a Markdown mark (*, backtick or [); write plain text (rule P3)`,
      );
    if (choice !== choice.normalize('NFC')) bad(`the choice "${choice}" is not NFC text (rule P3)`);
  }
  return out;
}

/**
 * Rule P5: is `cell` a canonical answer of a row with these choices? Both are already trimmed with
 * runs of spaces collapsed. `choices` is not empty.
 */
export function isCanonicalCell(cell: string, choices: string[]): boolean {
  if (choices.includes(cell) || cell === '-') return true;
  const word = cell.toLowerCase().replace(/\.$/, '').trim();
  if (word === 'not sure' || word === 'skipped') return true;
  const written = /^(no|other): (.*)$/.exec(cell);
  if (!written) return false;
  const [, kind, text = ''] = written;
  if (kind === 'no' && !choices.some((c) => compareForm(c) === 'no')) return false;
  return isValidAnswer(text);
}
