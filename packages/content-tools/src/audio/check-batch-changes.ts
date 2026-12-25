/**
 * Rule 4.8.20 of ADR-0009 section 4: audio batch files against the base. A file on the base is
 * frozen: its rows stay, and only empty answer cells fill (ADR-0008 batch file rules 5 and 7). The
 * one other change is the repair of a duplicate batch number. A new file has the current bars.
 */
import { isDeepStrictEqual } from 'node:util';
import { collapse } from '../answers.ts';
import type { BaseTree } from '../base.ts';
import type { BatchSet } from '../batches.ts';
import { baseNamedBatches, noRepair } from '../check-repair.ts';
import type { RepairReport } from '../check-repair.ts';
import type { Corpus } from '../records.ts';
import type { Report } from '../report.ts';
import { splitBatch } from './batch.ts';
import type { SplitBatch } from './batch.ts';
import type { ParsedBatch } from './check-batches.ts';
import type { Manifest } from './manifest.ts';

/** The values of ADR-0006 D4 that a new batch holds in its header. A change of D4 changes these. */
export const BATCH_VALUES = { correct: 4, natural: 3, pairFloor: 3, noise: '2/3' };

/** The statuses that can have a new row (section 3, rule 10; `screen-failed` by question Q7). */
export const ASKABLE = ['screened', 'screen-borderline', 'screen-failed', 'approved'];
const LABELS = ['Batch', 'Reviewer', 'Bars', 'Pair floor', 'Noise'];

/** The `Choices` value of a new row. `size` is the number of clips of its text in the batch. */
export const choicesFor = (status: string, size: number) =>
  status === 'approved' ? 'approve / withdraw' : size > 1 ? 'pick / reject' : 'approve / reject';

const headerOf = (split: SplitBatch, label: string) =>
  split.headers.find((h) => h.label === label)?.value;
const isAudioBatch = (value: string | null | undefined) => /^A\d+$/.test(value ?? '');

export interface ChangeInput {
  /** The text of each audio batch file on the head, by name without `.md`. */
  texts: Map<string, string>;
  parsed: ParsedBatch[];
  manifest: Manifest;
  corpus: Corpus;
  base: BaseTree;
  /** The batch files of the head, with any `**Batch:**` value. */
  batches?: BatchSet;
  /** Gets the accepted repairs and the skipped files, for the verification report. */
  repairs?: RepairReport;
}

/** Batch names that a review record or an evidence item names, on the head or on the base. */
function namedBatches({ manifest, corpus, base }: ChangeInput): Set<string> {
  const names = baseNamedBatches(base);
  for (const { entry } of manifest.entries.values())
    for (const r of entry.reviews) names.add(r.batch);
  for (const loaded of [
    ...corpus.lexemes,
    ...corpus.examples,
    ...corpus.kinRules,
    ...corpus.notes,
    ...corpus.festivals,
  ])
    for (const e of loaded.rec.verification.evidence) names.add(e.batch);
  return names;
}

/** The lines outside the table, without the `**Batch:**` line and without the format. */
const otherLines = ({ lines }: SplitBatch) =>
  lines
    .map(collapse)
    .filter((line) => line !== '' && !line.startsWith('|') && !line.startsWith('**Batch:**'));

/** The repair of a duplicate batch number in an audio file (section 4, rule 8, item 20). */
function checkRepair(
  name: string,
  b: SplitBatch,
  h: SplitBatch,
  input: ChangeInput,
  fail: (field: string, problem: string) => void,
  report: Report,
): void {
  const { base } = input;
  const before = report.errors.length;
  const rel = `review/${name}.md`;
  const oldBatch = headerOf(b, 'Batch')!;
  const newBatch = headerOf(h, 'Batch') ?? '';
  const named = namedBatches(input);
  const same = [...base.batches.files.values()].filter((f) => f.batch === oldBatch);
  if (same.length > 2) {
    const found = `batch number ${oldBatch} is in ${same.length} files`;
    return fail('Batch', noRepair(found, 'rule 4.8.20'));
  }
  const later = same
    .map((f) => f.name)
    .sort()
    .reverse()
    .find((n) => !named.has(n));
  if (same.length < 2)
    fail(
      'Batch',
      'the batch number changes, but the base has no duplicate to repair (rule 4.8.20)',
    );
  else if (named.has(name))
    fail(
      'Batch',
      'a review record or an evidence item names this file, so its batch number is frozen (rule 4.8.20)',
    );
  else if (later !== name)
    fail(
      'Batch',
      `the repair of a duplicate changes the later file, ${later ?? 'none is free'} (rule 4.8.20)`,
    );
  if (!isAudioBatch(newBatch) || [...base.batches.files.values()].some((f) => f.batch === newBatch))
    fail('Batch', `the new batch number ${newBatch} is not an unused A<n> value (rule 4.8.20)`);
  if (!isDeepStrictEqual(otherLines(b), otherLines(h)))
    fail('', 'the repair of a duplicate changes no other line (rule 4.8.20)');
  const renamed: { file: string; from: string; to: string }[] = [];
  const newIds = new Map(b.rows.map((row, i) => [row[0]!, h.rows[i]![0]!]));
  b.rows.forEach((row, i) => {
    const next = h.rows[i]!;
    const wanted = `${newBatch}-${row[0]!.slice(row[0]!.indexOf('-') + 1)}`;
    if (!next[0]!.startsWith(`${newBatch}-`))
      fail(row[0]!, `the new row ID ${next[0]} must start with ${newBatch}- (rule 4.8.20)`);
    else if (next[0] !== wanted)
      fail(row[0]!, `the new row ID ${next[0]} must be ${wanted} (rule 4.8.20)`);
    if (next[3] !== (row[3] === '' ? '' : newIds.get(row[3]!)))
      fail(row[0]!, 'Repeat of must name the new ID of the row that it named (rule 4.8.20)');
    for (const c of [1, 2, 4, 5, 6, 7, 8]) {
      if (row[c] !== next[c])
        fail(
          row[0]!,
          `cell ${c + 1} changes; the repair changes only the batch number and the row IDs (rule 4.8.20)`,
        );
    }
    if (row[0] !== next[0]) renamed.push({ file: rel, from: row[0]!, to: next[0]! });
  });
  if (report.errors.length === before) {
    input.repairs?.lines.push({ file: rel, from: oldBatch, to: newBatch });
    input.repairs?.rows.push(...renamed);
    report.warn(
      rel,
      name,
      'Batch',
      `repair of a duplicate: batch ${oldBatch} is now ${newBatch}; changed rows: ${renamed.map((r) => `${r.from} to ${r.to}`).join(', ')}`,
    );
  }
}

function compareFile(name: string, text: string, input: ChangeInput, report: Report): void {
  const rel = `review/${name}.md`;
  const fail = (field: string, problem: string) => report.error(rel, name, field, problem);
  const b = splitBatch(input.base.batchTexts.get(name)!);
  const h = splitBatch(text);
  if (b.rows.length !== h.rows.length)
    return fail(
      '',
      'a row is added or removed; a batch file of the base keeps its rows (rule 4.8.20)',
    );
  let repair = false;
  for (const label of LABELS) {
    if (headerOf(b, label) === headerOf(h, label)) continue;
    if (label === 'Batch') repair = true;
    else fail(label, `the ${label} line of a batch file of the base does not change (rule 4.8.20)`);
  }
  const idCells = b.rows.some((row, i) => row[0] !== h.rows[i]![0] || row[3] !== h.rows[i]![3]);
  if (repair || idCells) {
    if (!repair)
      fail(
        'Row',
        'a row ID or a Repeat of cell changes, but the batch number does not (rule 4.8.20)',
      );
    else checkRepair(name, b, h, input, fail, report);
    return;
  }
  b.rows.forEach((row, i) => {
    const next = h.rows[i]!;
    if (row.length !== next.length)
      return fail(row[0]!, 'the number of cells changes (rule 4.8.20)');
    for (const c of [1, 2, 4]) {
      if (row[c] !== next[c])
        fail(row[0]!, `cell ${c + 1} of a row of the base does not change (rule 4.8.20)`);
    }
    for (const c of [5, 6, 7, 8]) {
      if (row[c] !== '' && row[c] !== next[c])
        fail(row[0]!, `an answer cell that is filled in the base does not change (rule 4.8.20)`);
    }
  });
  if (
    b.rows.length > 0 &&
    b.rows.every((r) => r.slice(5).every((c) => c === '')) &&
    h.rows.every((r) => r.slice(5).every((c) => c === '-'))
  ) {
    input.repairs?.skippedAudio.push({ file: rel, rows: b.rows.map((r) => r[0]!) });
    report.warn(
      rel,
      name,
      '',
      'the open rows of this file are skipped with "-" (the repair of an open-row conflict)',
    );
  }
}

function checkNewFile(name: string, text: string, input: ChangeInput, report: Report): void {
  const rel = `review/${name}.md`;
  const fail = (field: string, problem: string) => report.error(rel, name, field, problem);
  const split = splitBatch(text);
  const { correct, natural, pairFloor, noise } = BATCH_VALUES;
  const want: Record<string, string> = {
    Bars: `correct=${correct} natural=${natural}`,
    'Pair floor': String(pairFloor),
    Noise: noise,
  };
  for (const [label, value] of Object.entries(want)) {
    if (headerOf(split, label) !== value)
      fail(label, `a new batch has ${label} ${value}, the value of ADR-0006 D4 (rule 4.8.20)`);
  }
  const parsed = input.parsed.find((p) => p.name === name);
  if (!parsed) return; // The batch rules report a file that does not parse.
  const byMaster = new Map(
    [...input.manifest.entries.values()].map((p) => [p.entry.master.sha256, p.entry]),
  );
  const masters = new Map<string, Set<string>>();
  for (const row of parsed.batch.rows)
    masters.set(row.group, (masters.get(row.group) ?? new Set()).add(row.master));
  for (const row of parsed.batch.rows) {
    const entry = byMaster.get(row.master);
    if (row.state !== 'open') fail(row.id, 'a new row has empty answer cells (rule 4.8.20)');
    if (!entry) continue;
    if (!ASKABLE.includes(entry.status)) {
      fail(row.id, `an entry that is ${entry.status} cannot have a row (rule 4.8.20)`);
      continue;
    }
    const size = masters.get(row.group)!.size;
    const choices = choicesFor(entry.status, size);
    if (row.choices !== choices)
      fail(
        row.id,
        `an entry that is ${entry.status} has the Choices value "${choices}" here (rule 4.8.20)`,
      );
    if (entry.status === 'approved' && size > 1)
      fail(
        row.id,
        'an approved clip is not in a batch with another clip of the same text (rule 4.8.20)',
      );
  }
}

export function checkBatchChanges(input: ChangeInput, report: Report): void {
  const { base, texts } = input;
  const baseAudio = new Set(
    [...base.batches.files.values()].filter((f) => isAudioBatch(f.batch)).map((f) => f.name),
  );
  for (const name of baseAudio) {
    const text = texts.get(name);
    const now = [...(input.batches?.files.values() ?? [])].find((f) => f.name === name);
    if (text === undefined && now)
      report.error(
        `review/${name}.md`,
        name,
        'Batch',
        `the Batch line of a batch file of the base is now "${now.batch ?? ''}", not A<n>; only the repair of a duplicate changes it, to another A<n> value (rule 4.8.20)`,
      );
    else if (text === undefined)
      report.error(
        `review/${name}.md`,
        name,
        '',
        'a batch file of the base is not deleted (rule 4.8.20)',
      );
    else compareFile(name, text, input, report);
  }
  for (const [name, text] of texts) {
    if (!baseAudio.has(name)) checkNewFile(name, text, input, report);
  }
}
