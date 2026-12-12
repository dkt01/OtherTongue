import { lstatSync, readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import type { ContentError } from './errors.ts';
import { headerProblems, portalColumns, rowProblems } from './portal-tables.ts';

/** One question row of a review batch file (ADR-0008 section 10, batch file rules 2 to 4). */
export interface BatchRow {
  id: string;
  /** Every answer cell holds a valid answer (rule 4). */
  answered: boolean;
  /** The row text, for the warning of rule 6. */
  text: string;
  /** The `Category` cell of a portal table (rule P2). */
  category?: string;
}

export interface BatchFile {
  /** File name without `.md`: the `batch` value in evidence. */
  name: string;
  rel: string;
  /** The `**Batch:**` value, or null when it is missing. */
  batch: string | null;
  /** The `**Reviewer:**` value, or null when it is missing. */
  reviewer: string | null;
  rows: Map<string, BatchRow>;
}

export interface BatchSet {
  files: Map<string, BatchFile>;
}

/** A batch row ID in the `B<n>-` form, and a batch question ID. Group 1 is the batch number. */
export const BATCH_ID = /^B([0-9]+)-[0-9]{2,3}[a-z]?$/;

const NOT_AN_ANSWER = new Set(['', 'not sure', 'unknown', 'skipped', '?', '-']);

/** Rule 4: trim, lower case, drop one trailing `.`, and it must not be empty or a non-answer. */
export function isValidAnswer(cell: string): boolean {
  const v = cell.trim().toLowerCase().replace(/\.$/, '').trim();
  return !NOT_AN_ANSWER.has(v);
}

export function collapse(s: string): string {
  return s.trim().replace(/\s+/g, ' ');
}

export function splitRow(line: string): string[] {
  let t = line.trim();
  if (t.startsWith('|')) t = t.slice(1);
  if (t.endsWith('|') && !t.endsWith('\\|')) t = t.slice(0, -1);
  return t.split(/(?<!\\)\|/).map(collapse);
}

export function isSeparator(cells: string[]): boolean {
  return cells.length > 0 && cells.every((c) => /^:?-{1,}:?$/.test(c));
}

/** Is `id` a valid row ID for a batch file with this batch value (rule 2)? */
export function rowIdFits(id: string, batch: string | null): boolean {
  if (batch !== null && /^A[0-9]+$/.test(batch)) return new RegExp(`^${batch}-[0-9]{3}$`).test(id);
  if (batch !== null && /^[0-9]+$/.test(batch)) {
    if (new RegExp(`^B${Number(batch)}-[0-9]{2,3}[a-z]?$`).test(id)) return true;
    // The short form is only for the two batches written before the ADR (rule 2).
    return (batch === '1' || batch === '2') && /^[A-Z][0-9]{1,2}[a-z]?$/.test(id);
  }
  return /^[A-Z][0-9]{1,2}[a-z]?$/.test(id) || BATCH_ID.test(id);
}

/** Parse one batch file. Pure, so it is easy to test. */
export function parseBatch(
  name: string,
  rel: string,
  text: string,
): { file: BatchFile; problems: Omit<ContentError, 'file' | 'id'>[] } {
  const problems: Omit<ContentError, 'file' | 'id'>[] = [];
  const lines = text.split(/\r?\n/);
  const firstTable = lines.findIndex((l) => l.trimStart().startsWith('|'));
  const head = firstTable === -1 ? lines : lines.slice(0, firstTable);

  const header = (label: string): string | null => {
    const found = head
      .map((l) => new RegExp(`^\\*\\*${label}:\\*\\*[ \\t]*(.*?)[ \\t]*$`).exec(l))
      .filter((m): m is RegExpExecArray => m !== null);
    if (found.length === 0) {
      problems.push({
        field: label.toLowerCase(),
        problem: `missing header line "**${label}:** <value>" before the first table (batch file rule 1)`,
      });
      return null;
    }
    if (found.length > 1) {
      problems.push({
        field: label.toLowerCase(),
        problem: `header line "**${label}:**" appears ${found.length} times; it must appear once`,
      });
    }
    return (found[0] as RegExpExecArray)[1] as string;
  };

  const batch = header('Batch');
  const reviewer = header('Reviewer');
  if (batch !== null && !/^A?(0|[1-9][0-9]*)$/.test(batch)) {
    problems.push({
      field: 'batch',
      problem: `batch number "${batch}" must be an integer with no leading zero, or A<n> for an audio batch`,
    });
  }
  if (reviewer !== null && !/^[a-z][a-z0-9]*(-[a-z0-9]+)*$/.test(reviewer)) {
    problems.push({ field: 'reviewer', problem: `"${reviewer}" is not a reviewer role ID` });
  }

  const rows = new Map<string, BatchRow>();
  let i = firstTable === -1 ? lines.length : firstTable;
  while (i < lines.length) {
    if (!(lines[i] as string).trimStart().startsWith('|')) {
      i++;
      continue;
    }
    const block: string[] = [];
    while (i < lines.length && (lines[i] as string).trimStart().startsWith('|')) {
      block.push(lines[i] as string);
      i++;
    }
    const headerCells = splitRow(block[0] as string);
    const answerCols = headerCells.flatMap((h, c) => (/\byour\b/i.test(h) ? [c] : []));
    // Audio batch files have their own `Choices` column (ADR-0009), so rules P1 to P3 skip them.
    const audio = /^A[0-9]+$/.test(batch ?? '');
    if (!audio) {
      for (const problem of headerProblems(headerCells, answerCols.length))
        problems.push({ field: 'table header', problem: `${problem} (rule P1)` });
    }
    if (answerCols.length === 0) continue; // not a question table (rule 2)
    const portal = audio ? null : portalColumns(headerCells);
    for (const line of block.slice(1)) {
      const cells = splitRow(line);
      if (isSeparator(cells)) continue;
      const id = cells[0] ?? '';
      if (!rowIdFits(id, batch)) {
        problems.push({
          field: id === '' ? 'row' : `row ${id}`,
          problem: `row ID "${id}" has no valid form for batch ${batch ?? '(unknown)'} (batch file rule 2)`,
        });
        continue;
      }
      if (rows.has(id)) {
        problems.push({ field: `row ${id}`, problem: `row ID "${id}" appears twice in this file` });
        continue;
      }
      const row: BatchRow = {
        id,
        answered: answerCols.every((c) => isValidAnswer(cells[c] ?? '')),
        text: cells.join(' | '),
      };
      rows.set(id, row);
      if (portal === null) continue;
      if (cells.length !== headerCells.length) {
        problems.push({
          field: `row ${id}`,
          problem: `the row has ${cells.length} cells and the header has ${headerCells.length}; a cell of a portal table has no "|" (rules P1 and P3)`,
        });
        continue;
      }
      row.category = cells[portal.category] as string;
      for (const p of rowProblems(row.category, cells[portal.choices] as string, isValidAnswer))
        problems.push({ field: `row ${id} ${p.column}`, problem: p.problem });
    }
  }
  return { file: { name, rel, batch, reviewer, rows }, problems };
}

/** True for the name of a batch file in the review folder: each `.md` file except the README. */
export function isBatchFileName(name: string): boolean {
  return name.endsWith('.md') && name !== 'README.md';
}

/** Read every `review/*.md` file. Returns the parsed set and the problems found in the files. */
export function loadBatches(root: string): { set: BatchSet; errors: ContentError[] } {
  const set: BatchSet = { files: new Map() };
  const errors: ContentError[] = [];
  const dir = join(root, 'review');
  let names: string[];
  try {
    names = readdirSync(dir).filter(isBatchFileName).sort();
  } catch {
    return { set, errors }; // no review folder: nothing to read
  }
  const batchOwner = new Map<string, string>();
  const rowOwner = new Map<string, string>();
  for (const n of names) {
    const abs = join(dir, n);
    const name = n.replace(/\.md$/, '');
    const rel = `review/${n}`;
    if (lstatSync(abs).isSymbolicLink()) {
      errors.push({ file: rel, id: name, field: '', problem: 'symbolic links are not allowed' });
      continue;
    }
    const { file, problems } = parseBatch(name, rel, readFileSync(abs, 'utf8'));
    for (const p of problems) errors.push({ file: rel, id: name, ...p });
    if (file.batch !== null) {
      const other = batchOwner.get(file.batch);
      if (other !== undefined) {
        errors.push({
          file: rel,
          id: name,
          field: 'batch',
          problem: `batch number ${file.batch} is also used by ${other} (batch numbers are unique)`,
        });
      } else batchOwner.set(file.batch, name);
    }
    for (const id of file.rows.keys()) {
      const other = rowOwner.get(id);
      if (other !== undefined) {
        errors.push({
          file: rel,
          id: name,
          field: `row ${id}`,
          problem: `row ID ${id} is also used in ${other} (row IDs are unique across batch files)`,
        });
      } else rowOwner.set(id, name);
    }
    set.files.set(name, file);
  }
  return { set, errors };
}
