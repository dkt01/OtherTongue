// Plan the answer cells of the batch files from a portal export (docs/specs/review-portal.md
// section 4; ADR-0008 Amendment 2, rules P5 to P10). Pure: the command (apply-cli.ts) reads git and
// the files, and only the human makes it write.
import { collapse, isValidAnswer } from '../answers.ts';
import { parseBatch as checkBatch } from '../batches.ts';
import type { AudioExportSet } from './apply-audio.ts';
import { isCanonicalCell } from '../portal-tables.ts';
import { newAjv } from '../schemas.ts';
import { parseBatch, splitRow, unsupportedReason, type Batch, type BatchRow } from './batch.ts';

export interface ExportAnswer {
  row_id: string;
  reviewer: string;
  kind: 'choice' | 'other' | 'text' | 'not_sure' | 'skipped';
  cell: string;
  fork: boolean;
}

export interface ExportComment {
  row_id: string;
  reviewer: string;
  text: string;
}

export interface ExportSet {
  batch: string;
  batch_number: string;
  language: string;
  source: { path: string; sha256: string; commit: string };
  answers: ExportAnswer[];
  comments: ExportComment[];
}

export interface ReviewExport {
  format: 'othertongue-review-export';
  version: 1;
  export_id: string;
  created_at: string;
  sets: (ExportSet | AudioExportSet)[];
}

/** An audio set has a batch number `A<n>`. The schema gives each form its own fields. */
export const isAudioSet = (set: ExportSet | AudioExportSet): set is AudioExportSet =>
  set.batch_number.startsWith('A');

/** The parsed schema files of `content/schema/review/v1/`. */
export interface ExportSchemas {
  set: object;
  export: object;
}

const MAX_SCHEMA_PROBLEMS = 20;

/**
 * Parse an export and check it against its schema. The schema has no field for a person other than
 * a role ID, so a username, an email address, an IP address or an account ID fails it. A problem
 * names the field and never its value.
 */
export function readExport(
  text: string,
  schemas: ExportSchemas,
): { data: ReviewExport } | { refusal: string } {
  let data: unknown;
  try {
    data = JSON.parse(text);
  } catch {
    // The message of JSON.parse quotes the text, which can hold answer text.
    return { refusal: 'the export file is not JSON (it must be UTF-8 with no byte order mark)' };
  }
  const ajv = newAjv();
  ajv.addSchema(schemas.set);
  const validate = ajv.compile(schemas.export);
  if (!validate(data)) {
    const problems = (validate.errors ?? []).map((e) => {
      const extra = (e.params as { additionalProperty?: string }).additionalProperty;
      const field = extra === undefined ? '' : ` "${extra}"`;
      return `  ${e.instancePath || '/'}: ${e.message}${field}`;
    });
    const unique = [...new Set(problems)].slice(0, MAX_SCHEMA_PROBLEMS);
    return { refusal: `the export file fails its schema:\n${unique.join('\n')}` };
  }
  const out = data as ReviewExport;
  const seen = new Set<string>();
  for (const set of out.sets) {
    if (set.source.path !== `content/review/${set.batch}.md`)
      return { refusal: `the source path of set ${set.batch} is not content/review/<batch>.md` };
    if (seen.has(set.batch)) return { refusal: `the set ${set.batch} is in the export twice` };
    seen.add(set.batch);
  }
  return { data: out };
}

/** The text of a cell, safe for a table row. `fillAnswers` adds the `\|` escape of rule P5. */
export const oneLine = (cell: string): string => cell.replace(/\r\n|[\r\n\u2028\u2029]/g, '<br>');

/** A cell as the report shows it: as it is written into the file. */
export const tableCell = (cell: string): string => oneLine(cell).replace(/\|/g, '\\|');

/** Compare two answers: line breaks, the case, the spaces and one final `.` do not count. */
const answerForm = (cell: string): string =>
  collapse(cell.replace(/<br>/g, ' ').normalize('NFC')).toLowerCase().replace(/\.$/, '');

const rawCells = (batch: Batch, row: BatchRow): string[] =>
  splitRow(batch.lines[row.line] as string) as string[];

/** The header and every cell of a row but its answer cell: what the reviewer saw (rule P6). */
function questionCells(batch: Batch, row: BatchRow): string {
  let top = row.line;
  while (top > 0 && (batch.lines[top - 1] as string).trim().startsWith('|')) top--;
  const header = splitRow(batch.lines[top] as string) ?? [];
  const cells = rawCells(batch, row).filter((_c, i) => i !== row.answerCell);
  return JSON.stringify([header.map(collapse), cells.map(collapse)]);
}

export interface Check {
  rowId: string;
  reviewer: string;
  answer: string;
  reason: string;
}

export interface SetPlan {
  batch: Batch;
  /** The `**Reviewer:**` line. Only this role ID fills cells (rule P9). */
  reviewer: string;
  /** Row ID to the canonical cell, for open rows only. */
  fills: Map<string, string>;
  check: Check[];
  /** IDs of rows of the set that are still open and have no answer in this export. */
  noAnswer: string[];
}

const NEW_ROW = 'Decide which answer is right. To ask again, use a new row of a later batch.';

interface Context {
  batch: Batch;
  rows: Map<string, BatchRow>;
  /** The batch file of the set (at `source.commit`), or null when the tool cannot read it. */
  base: Batch | null;
  baseRows: Map<string, BatchRow>;
  reviewer: string;
}

/** Why an answer does not go into its cell, or undefined when it does. */
function blocked(ctx: Context, a: ExportAnswer, twice: boolean): string | undefined {
  const row = ctx.rows.get(a.row_id);
  if (!row) return 'there is no such row in the batch file';
  if (a.reviewer !== ctx.reviewer)
    return `not written: the Reviewer line of the file is ${ctx.reviewer} (rule P9)`;
  if (twice) return 'not written: the export has more than one answer for this row';
  if (!row.open) {
    const inFile = (rawCells(ctx.batch, row)[row.answerCell] as string).trim();
    // Only the file cell has the `\|` escape. A backslash in the portal text is her text.
    const same = answerForm(inFile.replace(/\\\|/g, '|')) === answerForm(a.cell);
    const forked = a.fork ? ' The portal answer is also a fork.' : '';
    return `the row is already answered in the file with "${inFile}" and is frozen. The portal answer ${same ? 'agrees.' : `differs. ${NEW_ROW}`}${forked}`;
  }
  if (!ctx.base)
    return 'not written: the tool cannot compare the question with the batch file of the set';
  const baseRow = ctx.baseRows.get(a.row_id);
  if (!baseRow?.open) return 'not written: the row was not open in the batch file of the set';
  if (questionCells(ctx.base, baseRow) !== questionCells(ctx.batch, row))
    return 'not written: the question changed after the set was made; ask again in a new batch file (rule P6)';
  if (a.fork)
    return 'not written: the answers of two devices or tabs differ (fork). Ask the reviewer, then fill the cell by hand or leave it open';
  // "not sure" and "skipped" have their own kinds, and the schema fixes their cells. Any other
  // answer passes batch file rule 4, so a bad export cannot freeze a row with `-` or `?`.
  const given = a.kind === 'choice' || a.kind === 'other' || a.kind === 'text';
  if (
    (given && !isValidAnswer(a.cell)) ||
    (row.choices.length > 0 && !isCanonicalCell(collapse(a.cell), row.choices))
  )
    return 'not written: the cell is not canonical for this row (rule P5)';
  return undefined;
}

/** Why the human reads an answer that goes into its cell. */
function readTwice(a: ExportAnswer): string | undefined {
  if (a.kind === 'not_sure') return 'not sure';
  if (a.kind === 'other') return 'other text: read it';
  if (a.kind === 'text') return 'free text: read it';
  if (a.kind === 'choice' && /^no: /.test(a.cell)) return 'a "no" with text: read it';
  return undefined;
}

const rowsById = (batch: Batch) => new Map(batch.rows.map((r) => [r.id, r]));

/**
 * Plan one set of an export. `current` is the batch file now. `base` is the batch file at the
 * commit of the set, or null when the tool cannot read it: then no cell of the set is filled.
 */
export function planSet(
  set: ExportSet,
  current: string,
  base: string | null,
): SetPlan | { refusal: string } {
  const { file } = checkBatch(set.batch, set.source.path, current);
  const batch = parseBatch(current);
  const unsupported = unsupportedReason(batch);
  if (unsupported) return { refusal: unsupported };
  if (file.batch !== set.batch_number)
    return {
      refusal: `the export is for batch ${set.batch_number}, but the **Batch:** line of ${set.source.path} is ${file.batch ?? 'missing'}`,
    };
  if (file.reviewer === null) return { refusal: `${set.source.path} has no **Reviewer:** line` };

  const before = base === null ? null : parseBatch(base);
  const ctx: Context = {
    batch,
    rows: rowsById(batch),
    base: before,
    baseRows: before ? rowsById(before) : new Map(),
    reviewer: file.reviewer,
  };
  const plan: SetPlan = {
    batch,
    reviewer: ctx.reviewer,
    fills: new Map(),
    check: [],
    noAnswer: [],
  };

  const own = set.answers.filter((a) => a.reviewer === ctx.reviewer).map((a) => a.row_id);
  const twice = new Set(own.filter((id, i) => own.indexOf(id) !== i));
  for (const a of set.answers) {
    const stop = blocked(ctx, a, twice.has(a.row_id));
    if (stop === undefined) plan.fills.set(a.row_id, oneLine(a.cell));
    const reason = stop ?? readTwice(a);
    if (reason !== undefined)
      plan.check.push({ rowId: a.row_id, reviewer: a.reviewer, answer: a.cell, reason });
  }
  // A comment is never an answer (rule P8).
  for (const c of set.comments) {
    const known = ctx.rows.has(c.row_id) ? '' : ' There is no such row in the batch file.';
    plan.check.push({
      rowId: c.row_id,
      reviewer: c.reviewer,
      answer: c.text,
      reason: `comment, never written into a cell. ${NEW_ROW}${known}`,
    });
  }
  const setBatch = before ?? batch;
  plan.noAnswer = setBatch.rows
    .filter((r) => r.open && ctx.rows.get(r.id)?.open && !own.includes(r.id))
    .map((r) => r.id);
  return plan;
}
