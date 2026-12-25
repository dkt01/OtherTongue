/**
 * The repair of a duplicate batch number or row ID in a text batch file (ADR-0008 section 10,
 * batch file rule 5): the only exception to the frozen rules of `check-batch-files.ts`.
 * Class 1 is a `**Batch:**` value or a row ID that two base files hold. Class 2 is a row ID that
 * one base file holds twice. The repair of an audio file is in `audio/check-batch-changes.ts`.
 * This module also holds the data of a repair for the verification report.
 */
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { answerColumns, collapse, isAudio } from './answers.ts';
import type { BaseTree } from './base.ts';
import { BATCH_ID, isInGroup, isSeparator, splitRow } from './batches.ts';
import type { BatchSet } from './batches.ts';
import { plannedIds, readSpec } from './check-questions.ts';
import type { Corpus } from './records.ts';
import type { Report } from './report.ts';

/** What a change repaired, for the verification report. `file` of a change is the batch file. */
export interface RepairReport {
  /** Each changed `**Batch:**` value. */
  lines: { file: string; from: string; to: string }[];
  /** Each changed row ID. */
  rows: { file: string; from: string; to: string }[];
  /** Each record of the head whose `questions` names an old or a new ID. */
  questions: { file: string; id: string; question: string }[];
  /** Each evidence item of the head that cites an old ID. */
  evidence: { file: string; id: string; batch: string; item: string }[];
  /** Each audio batch file whose open rows the change filled with `-`, and those rows. */
  skippedAudio: { file: string; rows: string[] }[];
}

export interface Repairs {
  report: RepairReport;
  /** The text batch files that the change repairs or tries to repair. The frozen rules skip them. */
  files: Set<string>;
  /** For change rule 10: each old question ID and the new IDs that can replace it. */
  renames: Map<string, Set<string>>;
}

export const emptyRepairReport = (): RepairReport => ({
  lines: [],
  rows: [],
  questions: [],
  evidence: [],
  skippedAudio: [],
});

/** A repair needs exactly two copies. `found` says where more of them are. */
export const noRepair = (found: string, rule: string) =>
  `${found}, so no repair is possible: ask the human (${rule})`;

const BATCH_LINE = /^\*\*Batch:\*\*\s*(.*)$/;
const LETTER = /[a-z]$/;

/** One line of a batch file, with the format removed. */
interface Line {
  /** The cells of a table line. */
  cells?: string[];
  text: string;
  /** A row of a question table. */
  question: boolean;
  /** A question row with only empty answer cells. */
  open: boolean;
}

/** The lines of a file. A run of blank lines is one line, and the ends of the file have none. */
function linesOf(text: string): Line[] {
  const out: Line[] = [];
  let answerCols: number[] | null = null; // of the current table
  for (const raw of text.split(/\r?\n/)) {
    if (!raw.trimStart().startsWith('|')) {
      answerCols = null;
      const line = collapse(raw);
      if (line === '' && (out.length === 0 || out.at(-1)?.text === '')) continue;
      const batch = BATCH_LINE.exec(line);
      out.push({
        text: batch ? `**Batch:** ${batch[1]}` : line,
        question: false,
        open: false,
      });
      continue;
    }
    const cells = splitRow(raw);
    while (cells.at(-1) === '') cells.pop();
    let question = false;
    if (answerCols === null) {
      answerCols = answerColumns(cells);
    } else if (!isSeparator(cells)) {
      question = answerCols.length > 0 && (cells[0] ?? '') !== '';
    }
    const separator = isSeparator(cells);
    out.push({
      cells,
      text: separator ? `|${cells.map(() => '---').join('|')}` : `|${cells.join('|')}`,
      question,
      open: question && answerCols.every((c) => (cells[c] ?? '') === ''),
    });
  }
  while (out.at(-1)?.text === '') out.pop();
  return out;
}

const idOf = (line: Line): string => line.cells?.[0] ?? '';
const batchOf = (lines: Line[]): string | undefined => {
  for (const line of lines) {
    if (line.cells) break;
    const m = BATCH_LINE.exec(line.text);
    if (m) return m[1];
  }
  return undefined;
};

function countIds(lines: Line[]): Map<string, number> {
  const out = new Map<string, number>();
  for (const line of lines) if (line.question) out.set(idOf(line), (out.get(idOf(line)) ?? 0) + 1);
  return out;
}

/** The names of the files that an evidence item or an audio review record of the base names. */
export function baseNamedBatches(base: BaseTree): Set<string> {
  const names = new Set<string>();
  for (const text of base.audio.values()) {
    try {
      for (const r of (JSON.parse(text) as { reviews?: { batch: string }[] }).reviews ?? [])
        names.add(r.batch);
    } catch {
      // The audio entry rules report a file that is not valid.
    }
  }
  for (const rec of base.records.values()) {
    const list = (rec as { verification?: { evidence?: { batch: string }[] } }).verification
      ?.evidence;
    for (const e of list ?? []) names.add(e.batch);
  }
  return names;
}

/** The file that a class 1 repair changes: the later one by name that no base record names. */
const repairFile = (holders: string[], named: Set<string>): string | undefined =>
  [...holders]
    .sort()
    .reverse()
    .find((name) => !named.has(name));

/** The new row IDs that are used: each row ID, question ID and planned ID of the base. */
class UsedIds {
  private ids = new Set<string>();

  add(id: string): void {
    this.ids.add(id);
  }

  /** `B2-05` is used if any `B2-05<letter>` is, and `B2-05a` is used if `B2-05` is. */
  has(id: string): boolean {
    if (this.ids.has(id)) return true;
    if (LETTER.test(id)) return this.ids.has(id.slice(0, -1));
    return [...this.ids].some((used) => isInGroup(used, id));
  }
}

interface Context {
  /** The lines of each text batch file of the base, by name. */
  files: Map<string, Line[]>;
  named: Set<string>;
  used: () => UsedIds;
}

type Fail = (field: string, problem: string) => void;

interface Rename {
  index: number;
  from: string;
  to: string;
}

/** A new row ID uses the `B<n>-` form of its file and is unused. */
function checkNewId(to: string, batch: string | undefined, ctx: Context, fail: Fail): void {
  const n = BATCH_ID.exec(to)?.[1];
  if (n === undefined || n !== batch) {
    fail(`row ${to}`, `the new row ID ${to} must have the form B${batch}- (batch file rule 2)`);
  } else if (ctx.used().has(to)) {
    fail(
      `row ${to}`,
      `the new row ID ${to} is used: a new ID is not in a batch file, a "questions" list or the planned questions (the repair of a duplicate, batch file rule 5)`,
    );
  } else ctx.used().add(to);
}

/** A changed `**Batch:**` line: class 1. It changes the batch part of every row ID. */
function checkBatchRepair(
  name: string,
  was: Line[],
  now: Line[],
  ctx: Context,
  fail: Fail,
): Rename[] {
  const from = batchOf(was) as string;
  const to = batchOf(now) ?? '';
  const holders = [...ctx.files].filter(([, lines]) => batchOf(lines) === from).map(([n]) => n);
  if (holders.length > 2) {
    const found = `batch number ${from} is in ${holders.length} files`;
    fail('batch', noRepair(found, 'batch file rule 5'));
    return [];
  }
  const target = repairFile(holders, ctx.named);
  if (holders.length < 2) {
    fail('batch', `batch number ${from} has no duplicate to repair (batch file rule 5)`);
  } else if (ctx.named.has(name)) {
    fail(
      'batch',
      'an evidence item or a review record of the base names this file, so its batch number is frozen (batch file rule 5)',
    );
  } else if (target !== name) {
    fail(
      'batch',
      `the repair of a duplicate changes the later file, ${target} (batch file rule 5)`,
    );
  }
  const integer = /^(0|[1-9][0-9]*)$/.test(to);
  if (!integer || [...ctx.files.values()].some((lines) => batchOf(lines) === to))
    fail('batch', `the new batch number "${to}" is not an unused integer (batch file rule 5)`);
  if (!integer) return []; // With no number, there are no new row IDs to check.

  const renames: Rename[] = [];
  const prefix = `B${Number(from)}-`;
  was.forEach((line, index) => {
    if (!line.question || !idOf(line).startsWith(prefix)) return;
    const id = idOf(line);
    const next = `B${Number(to)}-${id.slice(prefix.length)}`;
    const actual = now[index]?.question ? idOf(now[index]) : '';
    if (actual !== next) {
      fail(`row ${id}`, `with batch ${to}, row ${id} becomes ${next} (batch file rule 5)`);
      return;
    }
    renames.push({ index, from: id, to: next });
    checkNewId(next, to, ctx, fail);
  });
  return renames;
}

/** Changed row IDs with no changed `**Batch:**` line: class 2, or class 1 for one row ID. */
function checkRowRepair(
  name: string,
  was: Line[],
  now: Line[],
  ctx: Context,
  fail: Fail,
): Rename[] {
  const renames: Rename[] = [];
  was.forEach((line, index) => {
    const next = now[index];
    if (line.question && next?.question && idOf(line) !== idOf(next))
      renames.push({ index, from: idOf(line), to: idOf(next) });
  });
  const inFile = countIds(was);
  const done = new Set<string>();
  for (const { index, from, to } of renames) {
    const field = `row ${from}`;
    const copies = inFile.get(from) ?? 0;
    const holders = [...ctx.files].filter(([, lines]) => countIds(lines).has(from)).map(([n]) => n);
    if (copies > 2 || holders.length > 2) {
      const found =
        copies > 2
          ? `row ID ${from} is ${copies} times in one file`
          : `row ID ${from} is in ${holders.length} files`;
      if (!done.has(from)) fail(field, noRepair(found, 'batch file rule 5'));
      done.add(from);
      continue;
    }
    if (copies > 1) {
      // Class 2: one open row, the lowest one.
      const open = was.flatMap((line, i) =>
        line.question && line.open && idOf(line) === from ? [i] : [],
      );
      if (open.length === 0)
        fail(field, `no row ${from} is open, so no repair is possible (batch file rule 5)`);
      else if (done.has(from) || index !== open.at(-1))
        fail(
          field,
          `the repair renames one row ${from}: the open one, and the lower one if both are open (batch file rule 5)`,
        );
      done.add(from);
    } else {
      const target = repairFile(holders, ctx.named);
      if (holders.length < 2)
        fail(field, `row ID ${from} has no duplicate to repair (batch file rule 5)`);
      else if (ctx.named.has(name))
        fail(
          field,
          'an evidence item or a review record of the base names this file, so its row IDs are frozen (batch file rule 5)',
        );
      else if (target !== name)
        fail(
          field,
          `the repair of a duplicate changes the later file, ${target} (batch file rule 5)`,
        );
    }
    checkNewId(to, batchOf(was), ctx, fail);
  }
  return renames;
}

/** The repair changes no other line and no other cell. */
function checkNothingElse(was: Line[], now: Line[], renames: Rename[], fail: Fail): void {
  const expected = was.map((line) => line.text);
  const newBatch = batchOf(now);
  const batchAt = was.findIndex((line) => !line.cells && BATCH_LINE.test(line.text));
  if (batchAt !== -1 && newBatch !== undefined) expected[batchAt] = `**Batch:** ${newBatch}`;
  for (const { index, to } of renames)
    expected[index] = `|${[to, ...(was[index]?.cells ?? []).slice(1)].join('|')}`;
  const i = expected.findIndex((text, at) => text !== now[at]?.text);
  if (i !== -1)
    fail(
      '',
      `the repair of a duplicate changes no other line or cell; expected "${expected[i]}", not "${now[i]?.text}" (batch file rule 5)`,
    );
}

/** True if the change removes a duplicate of the base from this file: it is a repair, or tries. */
function isRepair(was: Line[], now: Line[], ctx: Context): boolean {
  const batch = batchOf(was);
  if (batch !== undefined && batchOf(now) !== batch) {
    const holders = [...ctx.files.values()].filter((lines) => batchOf(lines) === batch);
    if (holders.length > 1) return true;
  }
  const total = new Map<string, number>();
  for (const lines of ctx.files.values())
    for (const [id, n] of countIds(lines)) total.set(id, (total.get(id) ?? 0) + n);
  const left = countIds(now);
  return [...countIds(was)].some(([id, n]) => (total.get(id) ?? 0) > 1 && (left.get(id) ?? 0) < n);
}

function usedIds(ctxFiles: Map<string, Line[]>, base: BaseTree, specsDir: string): UsedIds {
  const used = new UsedIds();
  for (const lines of ctxFiles.values()) for (const id of countIds(lines).keys()) used.add(id);
  for (const rec of base.records.values()) {
    if (Array.isArray(rec.questions)) for (const id of rec.questions) used.add(String(id));
  }
  for (const id of plannedIds(readSpec(specsDir, 'kinship.md'))) used.add(id);
  return used;
}

/** A renumbered row also renames its group ID, for a record that asks about the group. */
function addRenames(out: Map<string, Set<string>>, renames: Rename[], renumbered: boolean): void {
  const add = (from: string, to: string) => out.set(from, (out.get(from) ?? new Set()).add(to));
  for (const { from, to } of renames) {
    add(from, to);
    if (renumbered && LETTER.test(from)) add(from.slice(0, -1), to.slice(0, -1));
  }
}

/** Check each repair of a text batch file in the change. */
export function findRepairs(
  root: string,
  head: BatchSet,
  base: BaseTree,
  specsDir: string,
  report: Report,
): Repairs {
  const out: Repairs = { report: emptyRepairReport(), files: new Set(), renames: new Map() };
  const files = new Map<string, Line[]>();
  for (const [name, text] of base.batchTexts) {
    if (!isAudio(base.batches.files.get(name)?.batch ?? null)) files.set(name, linesOf(text));
  }
  let used: UsedIds | undefined;
  const ctx: Context = {
    files,
    named: baseNamedBatches(base),
    used: () => (used ??= usedIds(files, base, specsDir)),
  };

  for (const [name, was] of files) {
    if (!head.files.has(name)) continue; // the frozen rules report a deleted file
    const rel = `review/${name}.md`;
    const now = linesOf(readFileSync(join(root, rel), 'utf8'));
    if (!isRepair(was, now, ctx)) continue;
    out.files.add(name);
    let failed = false;
    const fail: Fail = (field, problem) => {
      failed = true;
      report.error(rel, name, field, problem);
    };
    const from = batchOf(was);
    const to = batchOf(now);
    const renumbered = from !== undefined && to !== from;
    const check = renumbered ? checkBatchRepair : checkRowRepair;
    let renames: Rename[] = [];
    // With another number of lines, rows do not line up, so there is nothing more to compare.
    if (was.length !== now.length)
      fail(
        '',
        'a line is added or removed; the repair of a duplicate changes no other line or cell (batch file rule 5)',
      );
    else renames = check(name, was, now, ctx, fail);
    if (!failed) checkNothingElse(was, now, renames, fail);
    if (failed) continue;
    addRenames(out.renames, renames, renumbered);
    if (renumbered) out.report.lines.push({ file: rel, from, to: to as string });
    for (const r of renames) out.report.rows.push({ file: rel, from: r.from, to: r.to });
    report.warn(
      rel,
      name,
      renumbered ? 'batch' : '',
      `repair of a duplicate: ${renumbered ? `batch ${from} is now ${to}; ` : ''}changed rows: ${renames.map((r) => `${r.from} to ${r.to}`).join(', ')}`,
    );
  }
  return out;
}

/** List the records of the head that name a changed row ID, for the verification report. */
export function listReferences(corpus: Corpus, out: RepairReport): void {
  const old = new Set(out.rows.map((r) => r.from));
  if (old.size === 0) return;
  const changed = new Set([...old, ...out.rows.map((r) => r.to)]);
  // A group ID (no letter) names each row with that ID and one letter.
  const names = (question: string) =>
    changed.has(question) || [...changed].some((id) => isInGroup(id, question));
  const records = [
    ...corpus.lexemes,
    ...corpus.examples,
    ...corpus.kinRules,
    ...corpus.notes,
    ...corpus.festivals,
  ];
  for (const { file, rec } of records) {
    for (const question of rec.questions ?? [])
      if (names(question)) out.questions.push({ file, id: rec.id, question });
    for (const { batch, item } of rec.verification.evidence)
      if (old.has(item)) out.evidence.push({ file, id: rec.id, batch, item });
  }
}
