// Make a review set from the text of one batch file and the records that it names
// (docs/specs/review-portal.md section 3). Pure: the command (set-cli.ts) reads git and the files.
import type { ValidateFunction } from 'ajv';
import { isAudio } from '../answers.ts';
import { parseBatch as checkBatch } from '../batches.ts';
import type { Example, Form, KinRule, Lexeme } from '../records.ts';
import { newAjv } from '../schemas.ts';
import { compareForm } from '../portal-tables.ts';
import type { AudioSet } from './audio-set.ts';
import { parseBatch, unsupportedReason, type Batch, type BatchRow, type Block } from './batch.ts';
import { TELUGU } from './render.ts';

/** Batch files are Telugu only, and have no line for the language. */
const LANGUAGE = 'te';

export interface Records {
  lexemes: Lexeme[];
  examples: Example[];
  kinRules: KinRule[];
}

export interface SetInput {
  /** Path from the repository root, for example `content/review/2026-12-06-batch2.md`. */
  path: string;
  /** The text of the file at `commit`. */
  text: string;
  sha256: string;
  /** The last commit that changed the file. */
  commit: string;
  records: Records;
  /** The parsed `content/schema/review/v1/review-set.json`. */
  schema: object;
}

interface ContextRecord {
  type: 'lexeme' | 'example';
  script: string;
  romanizations: string[];
  meanings_en: string[];
  register: string;
  example: { script: string; translation_en: string } | null;
}

export interface ReviewItem {
  row_id: string;
  group: string;
  position: number;
  category: string;
  heading: string;
  instructions: Block[];
  question: { header: string; text: string }[];
  choices: string[];
  reason: string | null;
  context: ContextRecord[] | null;
}

export interface ReviewSet {
  format: 'othertongue-review-set';
  version: 1;
  language: string;
  batch: string;
  batch_number: string;
  reviewer: string;
  source: { path: string; sha256: string; commit: string };
  title: string;
  intro: Block[];
  items: ReviewItem[];
}

export type SetResult = { set: ReviewSet; warnings: string[] } | { refusal: string };

const REASON_HEADER = 'Why we ask';
const MAX_CONTEXT = 5;
/** The header lines of a batch file. They are for the team, not for the card. */
const HEADER_LINE = /^\*\*(?:Date|Bead|Batch|Reviewer):\*\*/i;

/** The `register` choices of a batch file and their record values (content-batch skill). */
const REGISTER_VALUES: ReadonlyMap<string, string> = new Map([
  ['casual', 'colloquial'],
  ['normal', 'neutral'],
  ['bookish', 'literary'],
]);

const nfc = (s: string) => s.normalize('NFC');
/** The compare of rule P3. A record value can be in another Unicode form than a choice. */
const normalized = (s: string) => compareForm(nfc(s));
const byId = (a: { id: string }, b: { id: string }) => (a.id < b.id ? -1 : a.id > b.id ? 1 : 0);
/** The row ID without its letter suffix: the group of the row. */
const groupOf = (rowId: string) => rowId.replace(/[a-z]$/, '');

const copyBlock = (b: Block): Block =>
  b.kind === 'h'
    ? { kind: b.kind, level: b.level as number, text: nfc(b.text) }
    : { kind: b.kind, text: nfc(b.text) };

/** The records whose `questions` hold the row or its group, in record ID order. */
function namedBy<T extends { id: string; questions?: string[] }>(records: T[], rowId: string): T[] {
  return records
    .filter((r) => r.questions?.some((q) => q === rowId || q === groupOf(rowId)))
    .sort(byId);
}

interface Named {
  lexemes: Lexeme[];
  examples: Example[];
  kinRules: KinRule[];
}

function namedRecords(records: Records, rowId: string): Named {
  return {
    lexemes: namedBy(records.lexemes, rowId),
    examples: namedBy(records.examples, rowId),
    kinRules: namedBy(records.kinRules, rowId),
  };
}

/** Section 3.3: the context of a row, or a refusal (section 3.5, rule 8). */
function contextOf(
  records: Records,
  named: Named,
  rowId: string,
): { context: ContextRecord[] | null } | { refusal: string } {
  const examples = new Map(records.examples.map((e) => [e.id, e]));
  const out: { id: string; record: ContextRecord }[] = [];
  const vulgar = (id: string) => ({
    refusal: `row ${rowId}: the context record ${id} has the register vulgar (spec section 3.5, rule 8)`,
  });
  for (const l of named.lexemes) {
    const first = examples.get(l.examples?.[0] ?? '');
    if (l.register === 'vulgar') return vulgar(l.id);
    if (first?.register === 'vulgar') return vulgar(first.id);
    out.push({
      id: l.id,
      record: {
        type: 'lexeme',
        script: nfc(l.script),
        romanizations: l.romanization_casual.map(nfc),
        meanings_en: l.gloss_en.map(nfc),
        register: l.register,
        example: first
          ? { script: nfc(first.script), translation_en: nfc(first.translation_en) }
          : null,
      },
    });
  }
  for (const e of named.examples) {
    if (e.register === 'vulgar') return vulgar(e.id);
    out.push({
      id: e.id,
      record: {
        type: 'example',
        script: nfc(e.script),
        romanizations: e.romanization_casual.map(nfc),
        meanings_en: [nfc(e.translation_en)],
        register: e.register,
        example: null,
      },
    });
  }
  const shown = out
    .sort(byId)
    .slice(0, MAX_CONTEXT)
    .map((c) => c.record);
  return { context: shown.length > 0 ? shown : null };
}

type WithForms = (Lexeme | Example) & { forms?: Form[] };

/** The values of a record (and of its forms) that a row of this category asks about. */
function currentValues(record: WithForms, category: string): string[] {
  const forms = record.forms ?? [];
  const all = [record, ...forms];
  switch (category) {
    case 'romanization':
    case 'main-spelling':
      return all.flatMap((r) => r.romanization_casual?.slice(0, 1) ?? []);
    case 'script':
    case 'phrase':
    case 'forms':
      return all.map((r) => r.script);
    case 'meaning':
      return 'translation_en' in record
        ? [record.translation_en]
        : all.flatMap((r) => ('gloss_en' in r ? (r.gloss_en ?? []) : []));
    case 'register':
      return all.flatMap((r) => r.register ?? []);
    // For example `confirm-list`: one row asks many facts, so no one record value answers it.
    default:
      return [];
  }
}

/**
 * Rule P3: warn when the current value of a record is not one of the choices. The tool cannot
 * check a `yes; no` row (the value is in the question) or a `confirm-list` row.
 */
function choiceWarnings(
  records: Records,
  named: Named,
  row: { id: string; category: string; choices: string[] },
): string[] {
  const choices = new Set(row.choices.map(normalized));
  if (choices.size === 0 || (choices.has('yes') && choices.has('no'))) return [];
  if (row.category === 'register')
    for (const c of [...choices]) choices.add(REGISTER_VALUES.get(c) ?? c);
  const missing = (values: string[]) =>
    values.length > 0 && !values.some((v) => choices.has(normalized(v)));
  const warn = (id: string, values: string[]) =>
    `row ${row.id}: the current ${row.category} value "${[...new Set(values)].join('", "')}" of ${id} is not one of the choices (rule P3)`;

  const found: (Lexeme | Example)[] = [...named.lexemes, ...named.examples];
  if (row.category === 'kin') {
    // One kin row names several words, so the choices need only one of them. With no Telugu
    // choice (yes, no, a sentence) there is no word to compare.
    if (!row.choices.some((c) => TELUGU.test(c))) return [];
    const terms = new Set(named.kinRules.flatMap((k) => k.terms.map((t) => t.id)));
    const words = records.lexemes.flatMap((l) => [l, ...(l.forms ?? [])]);
    const values = [...found, ...words.filter((w) => terms.has(w.id))].map((r) => r.script);
    const ids = [...named.lexemes, ...named.examples, ...named.kinRules].map((r) => r.id);
    return missing(values) ? [warn(ids.sort().join(', '), values)] : [];
  }
  return found.flatMap((r) => {
    const values = currentValues(r, row.category);
    return missing(values) ? [warn(r.id, values)] : [];
  });
}

/**
 * The prose between the table above and this table. `chain` lacks it, and ADR-0016 section 11
 * says that the card shows the instruction text above the table. By row ID.
 */
function tableNotes(rows: BatchRow[]): Map<string, Block[]> {
  const notes = new Map<string, Block[]>();
  let current: Block[] = [];
  let previous = -2;
  for (const row of rows) {
    // Rows of one table are on lines that follow each other.
    if (row.line !== previous + 1) {
      // Prose before the last heading belongs to the section above, not to this table.
      const heading = row.lead.findLastIndex((b) => b.kind === 'h');
      current = row.lead.slice(heading + 1).filter((b) => !row.chain.includes(b));
    }
    previous = row.line;
    notes.set(row.id, current);
  }
  return notes;
}

/** Section 3.4: doubtful groups first, then file order. A group stays together, by suffix. */
function orderRows<T extends { id: string }>(rows: T[], doubtful: Set<string>): T[] {
  const groups = new Map<string, T[]>();
  for (const row of rows) {
    const group = groupOf(row.id);
    groups.set(group, [...(groups.get(group) ?? []), row]);
  }
  const ordered = [...groups];
  return [
    ...ordered.filter(([g]) => doubtful.has(g)),
    ...ordered.filter(([g]) => !doubtful.has(g)),
  ].flatMap(([, members]) => members.sort(byId));
}

const reasonOf = (row: BatchRow) => row.cells.find((c) => c.header === REASON_HEADER)?.text ?? null;

function itemOf(
  records: Records,
  row: BatchRow,
  notes: Block[],
  category: string | undefined,
  position: number,
): { item: ReviewItem; warnings: string[] } | { refusal: string } {
  const oldStyle = category === undefined;
  const named = namedRecords(records, row.id);
  // A row of an old-style table shows its question cells only (ADR-0016 section 11).
  const found = oldStyle ? { context: null } : contextOf(records, named, row.id);
  if ('refusal' in found) return found;
  const reason = reasonOf(row);
  const item: ReviewItem = {
    row_id: row.id,
    group: groupOf(row.id),
    position,
    category: category ?? 'open-question',
    heading: nfc(row.heading),
    instructions: [...row.chain, ...notes].map(copyBlock),
    question: row.cells
      .filter((c) => c.header !== REASON_HEADER)
      .map((c) => ({ header: nfc(c.header), text: nfc(c.text) })),
    choices: row.choices,
    reason: reason === null ? null : nfc(reason),
    context: found.context,
  };
  const warnings = choiceWarnings(records, named, {
    id: row.id,
    category: item.category,
    choices: row.choices,
  });
  return { item, warnings };
}

export const NO_OPEN_ROW = 'the batch file has no open row';

export const checksRefusal = (problems: { field: string; problem: string }[]): string =>
  `the batch file fails the checks (npm run content:validate):\n${problems.map((p) => `  ${p.field}: ${p.problem}`).join('\n')}`;

/** Why a set fails its schema, or nothing. An error in the list `list` of the set names its row. */
export function schemaRefusal(
  validate: ValidateFunction,
  set: object,
  list: string,
  rows: { row_id: string }[],
): string | undefined {
  if (validate(set)) return undefined;
  const lines = (validate.errors ?? []).map((e) => {
    const [, key, index] = e.instancePath.split('/');
    const row = key === list && index !== undefined ? ` (row ${rows[Number(index)]?.row_id})` : '';
    return `  ${e.instancePath || '/'}${row}: ${e.message}`;
  });
  return `the set fails its schema:\n${lines.join('\n')}`;
}

/** The reasons of section 3.5 and the validator problems that stop the set before it is made. */
function refuseFile(batch: Batch, checked: ReturnType<typeof checkBatch>): string | undefined {
  const { file, problems } = checked;
  if (isAudio(file.batch) || batch.audio)
    return 'this is an audio batch (**Batch:** A<n>); it makes an audio set, not a text set';
  const unsupported = unsupportedReason(batch);
  if (unsupported) return unsupported;
  if (problems.length > 0) return checksRefusal(problems);
  // A row that this parser cannot read must not drop out of the set in silence.
  const read = new Set(batch.rows.map((r) => r.id));
  const lost = [...file.rows.keys()].filter((id) => !read.has(id));
  if (lost.length > 0)
    return `cannot read the table row of ${lost.join(', ')} (it needs a "|" at both ends and as many cells as its header)`;
  return undefined;
}

/** Make the review set of a committed batch file, or say why not (section 3.5). */
export function buildReviewSet(input: SetInput): SetResult {
  const name = input.path.replace(/^.*\//, '').replace(/\.md$/, '');
  const batch = parseBatch(input.text, { keepMarks: true });
  const checked = checkBatch(name, input.path, input.text);
  const refusal = refuseFile(batch, checked);
  if (refusal !== undefined) return { refusal };

  const open = batch.rows.filter((r) => r.open);
  if (open.length === 0) return { refusal: NO_OPEN_ROW };
  const doubtful = new Set(
    batch.rows.filter((r) => reasonOf(r) !== null).map((r) => groupOf(r.id)),
  );

  const notes = tableNotes(batch.rows);
  const items: ReviewItem[] = [];
  const warnings: string[] = [];
  for (const row of orderRows(open, doubtful)) {
    const category = checked.file.rows.get(row.id)?.category;
    const made = itemOf(input.records, row, notes.get(row.id) ?? [], category, items.length + 1);
    if ('refusal' in made) return made;
    items.push(made.item);
    warnings.push(...made.warnings);
  }

  const set: ReviewSet = {
    format: 'othertongue-review-set',
    version: 1,
    language: LANGUAGE,
    batch: name,
    batch_number: checked.file.batch as string,
    reviewer: checked.file.reviewer as string,
    source: { path: input.path, sha256: input.sha256, commit: input.commit },
    title: nfc(batch.title),
    intro: batch.intro.filter((b) => !HEADER_LINE.test(b.text)).map(copyBlock),
    items,
  };
  const invalid = schemaRefusal(newAjv().compile(input.schema), set, 'items', set.items);
  if (invalid !== undefined) return { refusal: invalid };
  return { set, warnings };
}

/** The bytes of the file (section 3.1, rule 2). */
export const serialize = (set: ReviewSet | AudioSet): string => `${JSON.stringify(set, null, 2)}\n`;
