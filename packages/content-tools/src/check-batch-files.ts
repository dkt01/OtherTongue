/**
 * Batch file change rules of ADR-0008 section 10, rules 1, 2 and 5, for the text batch files in
 * `content/review/`. Audio batch files (`A<n>`) have their own rules in `audio/check-batch-changes.ts`.
 * The repair of a duplicate is not part of these rules: any change of a `**Batch:**` line or of a
 * row ID is an error here. Every compare trims each cell and collapses runs of spaces.
 */
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import type { BaseTree } from './base.ts';
import { collapse, isSeparator, splitRow } from './batches.ts';
import type { BatchSet } from './batches.ts';
import type { Report } from './report.ts';

const SHORT_ID = /^[A-Z][0-9]{1,2}[a-z]?$/;
/** Header lines of a text batch file that do not change once they are in the base (rule 1). */
const FROZEN_LINES = ['Batch', 'Reviewer'];

interface Table {
  header: string[];
  /** The question columns: those whose header has the whole word "your" (rule 3). */
  answerCols: number[];
  rows: string[][];
}

interface Parsed {
  lines: Map<string, string>;
  tables: Table[];
}

function parse(text: string): Parsed {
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
    const answerCols = header.flatMap((h, c) => (/\byour\b/i.test(h) ? [c] : []));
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

export function checkBatchFiles(
  root: string,
  head: BatchSet,
  base: BaseTree,
  report: Report,
): void {
  const baseIds = new Set<string>();
  for (const f of base.batches.files.values()) for (const id of f.rows.keys()) baseIds.add(id);
  const isAudio = (batch: string | null) => /^A[0-9]+$/.test(batch ?? '');

  const compare = (name: string, rel: string, b: Parsed | undefined, h: Parsed) => {
    const fail = (field: string, problem: string) => report.error(rel, name, field, problem);
    if (b) {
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
    const baseTables = b?.tables ?? [];
    const known = new Set<string>();
    for (const t of baseTables) for (const r of t.rows) known.add(r[0] ?? '');
    h.tables.forEach((table, n) => {
      const old = baseTables[n];
      if (old && !same(old.header, table.header)) {
        fail(
          `table ${n + 1}`,
          `the header row of a table of the base does not change: "${old.header.join(' | ')}" is now "${table.header.join(' | ')}" (batch file rule 5)`,
        );
        return;
      }
      if (table.answerCols.length === 0) return; // not a question table
      const oldRows = new Map<string, string[]>();
      for (const r of old?.rows ?? []) if (!isEmpty(r[0])) oldRows.set(r[0] as string, r);
      const newRows = new Map<string, string[]>();
      for (const r of table.rows) newRows.set(r[0] ?? '', r);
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
        if (!was) {
          if (known.has(id)) {
            fail(`row ${id}`, `row ${id} of the base is now in another table (batch file rule 5)`);
          } else if (!isEmpty(id) && !baseIds.has(id)) {
            if (SHORT_ID.test(id)) {
              fail(
                `row ${id}`,
                `a new row uses the B<n>- form, not the short form ${id} (batch file rule 2)`,
              );
            }
            if (!table.answerCols.every((c) => isEmpty(row[c]))) {
              fail(`row ${id}`, `a new row has empty answer cells (batch file rule 5)`);
            }
          }
          continue;
        }
        if (was.length !== row.length) {
          fail(`row ${id}`, `the number of cells of row ${id} changes (batch file rule 5)`);
          continue;
        }
        const cols = old!.answerCols;
        const frozen = cols.some((c) => !isEmpty(was[c]));
        if (frozen) {
          const c = was.findIndex((cell, i) => cell !== row[i]);
          if (c !== -1) {
            fail(
              `row ${id}`,
              `row ${id} has an answer in the base, so it is frozen; cell ${c + 1} changes (batch file rule 5)`,
            );
          }
          continue;
        }
        const other = was.findIndex((cell, i) => !cols.includes(i) && cell !== row[i]);
        if (other !== -1) {
          fail(
            `row ${id}`,
            `cell ${other + 1} of row ${id} is not an answer cell and does not change (batch file rule 5)`,
          );
        }
        const filled = cols.filter((c) => !isEmpty(row[c])).length;
        if (filled !== 0 && filled !== cols.length) {
          fail(
            `row ${id}`,
            `a PR that fills the answer cells of row ${id} fills every answer cell of it (batch file rule 5)`,
          );
        }
      }
    });
  };

  for (const [name, text] of base.batchTexts) {
    const baseFile = base.batches.files.get(name);
    if (isAudio(baseFile?.batch ?? null)) continue;
    const rel = `review/${name}.md`;
    if (!head.files.has(name)) {
      report.error(rel, name, '', 'a batch file of the base is not deleted (batch file rule 5)');
      continue;
    }
    compare(name, rel, parse(text), parse(readFileSync(join(root, rel), 'utf8')));
  }
  for (const [name, file] of head.files) {
    if (base.batchTexts.has(name) || isAudio(file.batch)) continue;
    compare(name, file.rel, undefined, parse(readFileSync(join(root, file.rel), 'utf8')));
  }
}
