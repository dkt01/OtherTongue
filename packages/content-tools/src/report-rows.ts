/**
 * The question rows of the batch files, with their cells, for the verification report: the answer
 * cells that a change fills (list 2) and the question and answer of a cited row (list 3). The
 * rules on those cells are in `check-batch-files.ts` and `audio/check-batch-changes.ts`.
 */
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import type { BaseTree } from './base.ts';
import type { BatchSet } from './batches.ts';
import { parseBatchTables } from './check-batch-files.ts';
import type { RepairReport } from './check-repair.ts';
import { rowKey } from './check-questions.ts';
import { compareIds } from './sort.ts';

export interface ReportRow {
  /** File name without `.md`. */
  batch: string;
  rel: string;
  id: string;
  header: string[];
  answerCols: number[];
  cells: string[];
}

/** The question rows of one batch file: rows of a table with an answer column, with a row ID. */
function rowsOf(batch: string, text: string): ReportRow[] {
  const rel = `review/${batch}.md`;
  return parseBatchTables(text).tables.flatMap(({ header, answerCols, rows }) =>
    answerCols.length === 0
      ? []
      : rows
          .filter((cells) => (cells[0] ?? '') !== '')
          .map((cells) => ({ batch, rel, id: cells[0] as string, header, answerCols, cells })),
  );
}

/** The question rows of the head, sorted by file and row ID. */
export function headRows(root: string, head: BatchSet): ReportRow[] {
  return [...head.files.keys()]
    .sort(compareIds)
    .flatMap((batch) =>
      rowsOf(batch, readFileSync(join(root, `review/${batch}.md`), 'utf8')).sort((a, b) =>
        compareIds(a.id, b.id),
      ),
    );
}

/** The question cells (all but the row ID and the answers) and then each answer cell in `cols`. */
export function rowText(row: ReportRow, cols: number[] = row.answerCols): string[] {
  const question = row.header
    .map((_, c) => c)
    .filter((c) => c > 0 && !row.answerCols.includes(c))
    .map((c) => row.cells[c] ?? '');
  return [
    `question: ${question.join(' | ')}`,
    ...cols.map((c) => `answer (${row.header[c]}): ${row.cells[c] || '(empty)'}`),
  ];
}

/**
 * Each row of the head with an answer cell that the base has empty, with those cells. A row that
 * the repair of a duplicate renamed is compared with the row of its old ID.
 */
export function filledRows(
  rows: ReportRow[],
  base: BaseTree,
  repairs: RepairReport,
): { row: ReportRow; cols: number[] }[] {
  const oldIds = new Map(repairs.rows.map((r) => [rowKey(r.file, r.to), r.from]));
  const before = new Map<string, ReportRow[]>();
  for (const [batch, text] of base.batchTexts) {
    for (const row of rowsOf(batch, text)) {
      const key = rowKey(row.rel, row.id);
      before.set(key, [...(before.get(key) ?? []), row]);
    }
  }
  return rows.flatMap((row) => {
    const old = before.get(rowKey(row.rel, oldIds.get(rowKey(row.rel, row.id)) ?? row.id)) ?? [];
    const cols = row.answerCols.filter(
      (c) => (row.cells[c] ?? '') !== '' && !old.some((was) => (was.cells[c] ?? '') !== ''),
    );
    return cols.length === 0 ? [] : [{ row, cols }];
  });
}
