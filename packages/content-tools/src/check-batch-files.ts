/**
 * Batch file change rules of ADR-0008 section 10, rules 1, 2 and 5, for the text batch files in
 * `content/review/`. Audio batch files (`A<n>`) have their own rules in `audio/check-batch-changes.ts`.
 * These rules also freeze the `Category` and `Choices` cells (rule P6). The canonical form of a
 * filled answer cell (rule P5) is checked here too, because only the base shows which cells the
 * change fills.
 * A file that a change repairs (`check-repair.ts`) is not compared here. In every other file, a
 * change of a `**Batch:**` line or of a row ID is an error. Every compare trims each cell and collapses runs of spaces.
 */
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { answerColumns, collapse, isAudio } from './answers.ts';
import type { BaseTree } from './base.ts';
import { isSeparator, splitRow } from './batches.ts';
import type { BatchSet } from './batches.ts';
import { isCanonicalCell, portalColumns, splitChoices } from './portal-tables.ts';
import type { Report } from './report.ts';

const SHORT_ID = /^[A-Z][0-9]{1,2}[a-z]?$/;
/** Header lines of a text batch file that do not change once they are in the base (rule 1). */
const FROZEN_LINES = ['Batch', 'Reviewer'];

export interface Table {
  header: string[];
  /** The question columns: those whose header has the whole word "your" (rule 3). */
  answerCols: number[];
  rows: string[][];
}

export interface Parsed {
  lines: Map<string, string>;
  tables: Table[];
}

/** Not `parseBatch`: this parser keeps the tables and the header lines, which the compare needs. */
export function parseBatchTables(text: string): Parsed {
  const lines = text.split(/\r?\n/);
  const first = lines.findIndex((l) => l.trimStart().startsWith('|'));
  const lineValues = new Map<string, string>();
  for (const l of first === -1 ? lines : lines.slice(0, first)) {
    const m = /^\*\*([^:*]+):\*\*[ \t]*(.*?)[ \t]*$/.exec(l);
    if (m && !lineValues.has(m[1] as string))
      lineValues.set(m[1] as string, collapse(m[2] as string));
  }
  const tables: Table[] = [];
  let i = first === -1 ? lines.length : first;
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
    const header = splitRow(block[0] as string);
    const answerCols = answerColumns(header);
    const rows = block
      .slice(1)
      .map(splitRow)
      .filter((cells) => !isSeparator(cells));
    tables.push({ header, answerCols, rows });
  }
  return { lines: lineValues, tables };
}

const same = (a: string[], b: string[]) => a.length === b.length && a.every((c, i) => c === b[i]);
const isEmpty = (c: string | undefined) => (c ?? '') === '';
/** Pad a row to the header length, so a trailing empty cell left out of an open row is the same. */
const pad = (row: string[], length: number) =>
  row.length >= length ? row : [...row, ...Array<string>(length - row.length).fill('')];

type Fail = (field: string, problem: string) => void;

/** Rule 1: the `**Batch:**` and `**Reviewer:**` lines of the base do not change. */
function checkLines(b: Parsed, h: Parsed, fail: Fail): void {
  for (const label of FROZEN_LINES) {
    const was = b.lines.get(label);
    if (was !== undefined && h.lines.get(label) !== was) {
      fail(
        label.toLowerCase(),
        `the **${label}:** line of a batch file of the base does not change (batch file rule 1)`,
      );
    }
  }
  if (h.tables.length < b.tables.length)
    fail('', 'a table of a batch file of the base is removed (batch file rule 5)');
}

/** Rule 5 for a row that is in the same table at the base. */
function checkOldRow(id: string, was: string[], row: string[], table: Table, fail: Fail): void {
  const cols = table.answerCols;
  const field = `row ${id}`;
  if (was.length !== row.length) {
    fail(field, `the number of cells of row ${id} changes (batch file rule 5)`);
    return;
  }
  if (cols.some((c) => !isEmpty(was[c]))) {
    const c = was.findIndex((cell, i) => cell !== row[i]);
    if (c !== -1) {
      fail(
        field,
        `row ${id} has an answer in the base, so it is frozen; cell ${c + 1} changes (batch file rule 5)`,
      );
    }
    return;
  }
  const other = was.findIndex((cell, i) => !cols.includes(i) && cell !== row[i]);
  if (other !== -1) {
    fail(
      field,
      `cell ${other + 1} of row ${id} is not an answer cell and does not change (batch file rule 5)`,
    );
  }
  const filled = cols.filter((c) => !isEmpty(row[c])).length;
  if (filled !== 0 && filled !== cols.length) {
    fail(
      field,
      `a PR that fills the answer cells of row ${id} fills every answer cell of it (batch file rule 5)`,
    );
  }
  checkFilled(id, row, table, fail);
}

/** Rule P5 for the answer cells that the change fills in a row with choices. */
function checkFilled(id: string, row: string[], table: Table, fail: Fail): void {
  const portal = portalColumns(table.header);
  if (portal === null) return;
  const choices = splitChoices(row[portal.choices] ?? '');
  if (choices.length === 0) return;
  for (const c of table.answerCols) {
    const cell = row[c] ?? '';
    if (isEmpty(cell) || isCanonicalCell(cell, choices)) continue;
    fail(
      `row ${id}`,
      `the answer "${cell}" is not canonical: write one of the choices (${choices.join('; ')}), "other: <text>", "no: <text>" (only with the choice no), "not sure", "skipped" or "-" (rule P5)`,
    );
  }
}

/** Rules 2 and 5 for a row that is not in the same table at the base. */
function checkNewRow(
  id: string,
  row: string[],
  table: Table,
  movedFromBase: boolean,
  baseIds: Set<string>,
  fail: Fail,
): void {
  const field = `row ${id}`;
  if (movedFromBase) {
    fail(field, `row ${id} of the base is now in another table (batch file rule 5)`);
    return;
  }
  if (isEmpty(id) || baseIds.has(id)) return;
  if (SHORT_ID.test(id)) {
    fail(field, `a new row uses the B<n>- form, not the short form ${id} (batch file rule 2)`);
  }
  if (!table.answerCols.every((c) => isEmpty(row[c]))) {
    fail(field, `a new row has an answer; its answer cells must be empty (batch file rule 5)`);
  }
}

/** Rules 2 and 5 for one table of the head against the table at the same place at the base. */
function checkTable(
  n: number,
  table: Table,
  old: Table | undefined,
  known: Set<string>,
  baseIds: Set<string>,
  fail: Fail,
): void {
  if (old && !same(old.header, table.header)) {
    fail(
      `table ${n + 1}`,
      `the header row of a table of the base does not change: "${old.header.join(' | ')}" is now "${table.header.join(' | ')}" (batch file rule 5)`,
    );
    return;
  }
  if (table.answerCols.length === 0) return; // not a question table
  const rowsOf = (t: Table | undefined) => {
    const rows = new Map<string, string[]>();
    for (const r of t?.rows ?? []) rows.set(r[0] ?? '', pad(r, t?.header.length ?? 0));
    return rows;
  };
  const oldRows = rowsOf(old);
  oldRows.delete('');
  const newRows = rowsOf(table);
  for (const id of oldRows.keys()) {
    if (!newRows.has(id)) {
      fail(
        `row ${id}`,
        `row ${id} of the base is removed from table ${n + 1}, or its row ID changes (batch file rule 5)`,
      );
    }
  }
  for (const [id, row] of newRows) {
    const was = oldRows.get(id);
    if (was && old) checkOldRow(id, was, row, old, fail);
    else checkNewRow(id, row, table, known.has(id), baseIds, fail);
  }
}

/** The IDs of the rows of the question tables of a file of the base. */
function knownIds(b: Parsed | undefined): Set<string> {
  const known = new Set<string>();
  for (const t of b?.tables ?? [])
    if (t.answerCols.length > 0)
      for (const r of t.rows) if (!isEmpty(r[0])) known.add(r[0] as string);
  return known;
}

function compareFile(
  report: Report,
  name: string,
  rel: string,
  b: Parsed | undefined,
  h: Parsed,
  baseIds: Set<string>,
): void {
  const fail: Fail = (field, problem) => report.error(rel, name, field, problem);
  if (b) checkLines(b, h, fail);
  const known = knownIds(b);
  h.tables.forEach((table, n) => checkTable(n, table, b?.tables[n], known, baseIds, fail));
}

export function checkBatchFiles(
  root: string,
  head: BatchSet,
  base: BaseTree,
  report: Report,
  repaired: ReadonlySet<string> = new Set(),
): void {
  const baseIds = new Set<string>();
  for (const f of base.batches.files.values()) for (const id of f.rows.keys()) baseIds.add(id);
  const compare = (name: string, rel: string, b: Parsed | undefined, h: Parsed) =>
    compareFile(report, name, rel, b, h, baseIds);

  for (const [name, text] of base.batchTexts) {
    const baseFile = base.batches.files.get(name);
    if (isAudio(baseFile?.batch ?? null) || repaired.has(name)) continue;
    const rel = `review/${name}.md`;
    if (!head.files.has(name)) {
      report.error(rel, name, '', 'a batch file of the base is not deleted (batch file rule 5)');
      continue;
    }
    compare(
      name,
      rel,
      parseBatchTables(text),
      parseBatchTables(readFileSync(join(root, rel), 'utf8')),
    );
  }
  for (const [name, file] of head.files) {
    if (base.batchTexts.has(name) || isAudio(file.batch)) continue;
    compare(
      name,
      file.rel,
      undefined,
      parseBatchTables(readFileSync(join(root, file.rel), 'utf8')),
    );
  }
}
