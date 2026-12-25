/**
 * The rules for the `evidence` and `reopened` items that a change adds (ADR-0008 section 14,
 * check 9): change rule 6, the evidence target rule of section 10, the rule for an empty `covers`
 * (section 10), kin rule 7 of section 7, the warning of batch file rule 6 and the warning of rule P2
 * (`covers` outside the category). They run only on added items, so an item of the base stays valid
 * when the record or the batch file changes later.
 */
import { isDeepStrictEqual } from 'node:util';
import { aksharas } from '@othertongue/lang-te/text';
import type { BatchRow, BatchSet } from './batches.ts';
import { rowKey } from './check-questions.ts';
import type { VersionedFile } from './check-states.ts';
import { CATEGORY_ASPECTS } from './portal-tables.ts';
import type { Corpus, Evidence, Form, KinRule, Verification } from './records.ts';
import type { Report } from './report.ts';

type Json = Record<string, unknown>;

/** The fields of a record that these rules read, for each record type. */
interface RecordFields {
  script?: string;
  forms?: Form[];
  paths?: string[];
  terms?: KinRule['terms'];
  candidates?: string[];
  /** The `name` lexeme of a festival. */
  name?: string;
}

/** The IDs or paths of this record that a target of `aspect` can name. */
function targetsFor(aspect: string, rec: VersionedFile['rec']): string[] {
  const { forms = [], paths = [] } = rec as RecordFields;
  const formIds = forms.map((form) => form.id);
  switch (aspect) {
    case 'romanization':
      return rec.type === 'lexeme' ? [rec.id, ...formIds] : [];
    case 'forms':
      return rec.type === 'lexeme' ? formIds : [];
    case 'kin-term':
    case 'kin-use':
    case 'kin-path':
      return rec.type === 'kin-rule' ? paths : [];
    default:
      return [];
  }
}

/** True if `text` holds `script` as whole aksharas. */
function hasScript(text: string, script: string): boolean {
  const needle = script.normalize('NFC');
  if (needle === '') return false;
  const parts = aksharas(text);
  const haystack = parts.join(''); // `text` in NFC
  const edges = new Set([0]);
  let end = 0;
  for (const part of parts) edges.add((end += part.length));
  for (let at = haystack.indexOf(needle); at !== -1; at = haystack.indexOf(needle, at + 1)) {
    if (edges.has(at) && edges.has(at + needle.length)) return true;
  }
  return false;
}

/**
 * True if `text` holds the kin path as a whole path. So `B` is not found in `eB`, in `W.B` or in
 * the row ID `B2-01`.
 */
function hasPath(text: string, path: string): boolean {
  const literal = path.replaceAll('.', '\\.');
  return new RegExp(`(?<![A-Za-z0-9]|[A-Za-z]\\.)${literal}(?![A-Za-z0-9]|\\.[A-Za-z])`).test(text);
}

/** Batch file rule 6: does the row text name this record in some way? */
function rowNamesRecord(row: BatchRow, rec: VersionedFile['rec'], corpus: Corpus): boolean {
  const { script, forms = [], paths = [], terms = [], candidates = [] } = rec as RecordFields;
  // A festival record has no script of its own: its name is a lexeme (Amendment 5).
  const name = rec.type === 'festival' ? (rec as RecordFields).name : undefined;
  const linked = [...terms.map((term) => term.id), ...candidates, ...(name ? [name] : [])];
  const scripts = [
    script,
    ...forms.map((form) => form.script),
    ...linked.map((id) => corpus.lexemeById.get(id)?.rec.script),
  ];
  return (
    scripts.some((s) => s !== undefined && hasScript(row.text, s)) ||
    paths.some((path) => hasPath(row.text, path))
  );
}

/** Change rule 6: the row that a new item cites is in the base, and it is answered there. */
function checkCitedRow(
  item: Evidence,
  batches: BatchSet,
  fail: (field: string, problem: string) => void,
): BatchRow | undefined {
  const batch = batches.files.get(item.batch);
  if (!batch) {
    fail(
      'batch',
      `new evidence: review/${item.batch}.md is not in the base; merge the batch file with its answer first`,
    );
    return undefined;
  }
  const row = batch.rows.get(item.item);
  if (!row) {
    fail(
      'item',
      `new evidence: batch ${item.batch} has no row ${item.item} in the base; merge the row with its answer first`,
    );
  } else if (!row.answered) {
    fail(
      'item',
      `new evidence: row ${item.item} of batch ${item.batch} is not answered in the base; merge the answer first, then cite it in a later PR`,
    );
  }
  return row;
}

/** True for an `evidence` item that is new: the base record cites no item with its batch and row. */
export function isNewEvidence(base: Json | undefined): (item: Evidence) => boolean {
  const old = (base?.verification ?? {}) as Partial<Verification>;
  const key = (e: Partial<Evidence> | null) => rowKey(String(e?.batch), String(e?.item));
  const cited = new Set((old.evidence ?? []).map(key));
  return (item) => !cited.has(key(item));
}

/**
 * Run the rules on the items that one record adds. `base` is undefined for a new file, so every
 * item of a new file is added. `batches` holds the batch files of the base. `closed` holds the
 * keys (`rowKey`) of the rows of the questions that this change closes.
 */
export function checkAdded(
  { file, rec }: VersionedFile,
  base: Json | undefined,
  batches: BatchSet,
  corpus: Corpus,
  closed: Set<string>,
  report: Report,
): void {
  const old = (base?.verification ?? {}) as Partial<Verification>;
  const isNew = isNewEvidence(base);
  const wrongRevision = (revision: number) =>
    `a new item needs the revision of the record, ${rec.revision}, not ${revision}`;

  rec.verification.evidence.forEach((item, i) => {
    if (!isNew(item)) return;
    const fail = (field: string, problem: string) =>
      report.error(file, rec.id, `verification.evidence[${i}].${field}`, problem);
    if (item.revision !== rec.revision) fail('revision', wrongRevision(item.revision));
    if (item.covers.length === 0 && !closed.has(rowKey(item.batch, item.item))) {
      fail(
        'covers',
        `new evidence: covers is empty, which is allowed only if the item closes a question in this change, and no question with row ${item.item} closes here (change rule 9: the change removes an ID that names the row, and every row of the ID is answered at the base; a new record closes none)`,
      );
    }
    const valid = new Set(item.covers.flatMap((aspect) => targetsFor(aspect, rec)));
    for (const target of item.targets ?? []) {
      if (valid.has(target)) continue;
      fail(
        'targets',
        `new evidence: "${target}" is not a target of this record for any aspect in covers (${item.covers.join(', ') || 'none'})`,
      );
    }
    const row = checkCitedRow(item, batches, fail);
    const category = row?.category ?? '';
    const allowed = CATEGORY_ASPECTS.get(category);
    if (allowed) {
      const outside = item.covers.filter((aspect) => !allowed.includes(aspect));
      if (outside.length > 0) {
        report.anomaly(
          file,
          rec.id,
          `verification.evidence[${i}].covers`,
          `row ${item.item} of batch ${item.batch} has the category "${category}", which may cover ${allowed.join(', ') || 'no aspect'}; check ${outside.join(', ')} (rule P2)`,
        );
      }
    }
    if (row && !rowNamesRecord(row, rec, corpus)) {
      report.anomaly(
        file,
        rec.id,
        `verification.evidence[${i}]`,
        `row ${item.item} of batch ${item.batch} names no script or kin path of ${rec.id}; check that the row is about this record`,
      );
    }
  });

  rec.verification.reopened.forEach((item, i) => {
    // Not `addedReopened` of check-states.ts, which counts copies: here an item is new only when
    // the base record has no equal item (the wording of the bead's acceptance criteria).
    if ((old.reopened ?? []).some((candidate) => isDeepStrictEqual(candidate, item))) return;
    const fail = (field: string, problem: string) =>
      report.error(file, rec.id, `verification.reopened[${i}].${field}`, problem);
    if (item.revision !== rec.revision) fail('revision', wrongRevision(item.revision));
    // Kin rule 7. Section 10 gives no target rule for the reopened items of other records.
    if (rec.type !== 'kin-rule') return;
    const paths = new Set((rec as RecordFields).paths);
    for (const target of item.targets ?? []) {
      if (!paths.has(target)) {
        fail('targets', `new reopened item: "${target}" is not one of the paths of this kin rule`);
      }
    }
  });
}
