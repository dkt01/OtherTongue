/**
 * The verification report of a change (ADR-0008 section 10, "Verification report"). The Review
 * Packet of a content PR includes it. It reports and never fails a run. `history.ts` reads the git
 * history for the warning of question H13 and for a re-promotion.
 */
import { aspectDiff, changedAspects, objects } from './aspects.ts';
import type { BaseTree } from './base.ts';
import type { BatchSet } from './batches.ts';
import { isNewEvidence } from './check-added.ts';
import type { RecordChange } from './check-changes.ts';
import { rowKey } from './check-questions.ts';
import type { RepairReport } from './check-repair.ts';
import { addedReopened, reopenedText, verificationOf } from './check-states.ts';
import { coveringEvidence, requiredCoverage } from './check-verification.ts';
import type { Verified } from './check-verification.ts';
import { escapeControl, formatError } from './errors.ts';
import type { ContentError } from './errors.ts';
import { lastVerified } from './history.ts';
import type { History } from './history.ts';
import type { Evidence } from './records.ts';
import { filledRows, headRows, rowText } from './report-rows.ts';
import type { ReportRow } from './report-rows.ts';
import { compareIds } from './sort.ts';

type Json = Record<string, unknown>;

/** One item of a list: a headline, then its detail lines. */
export type Entry = string[];

/** The lines of one list of a report: its title, then each entry, or `(none)`. */
export function listLines(title: string, entries: Entry[]): string[] {
  const out = [title];
  if (entries.length === 0) out.push('  (none)');
  for (const [headline = '', ...details] of entries) {
    out.push(`  - ${headline}`, ...details.map((line) => `      ${line}`));
  }
  return out;
}

export interface VerificationReport {
  anomalies: Entry[];
  answers: Entry[];
  evidence: Entry[];
  reopened: Entry[];
  promotions: Entry[];
  removedQuestions: Entry[];
  /** Record files that failed the checks on each file. No list covers them. */
  unchecked: number;
  /** True in a shallow checkout: the checks that read the git history did not run. */
  shallow: boolean;
}

const strings = (value: unknown): string[] =>
  Array.isArray(value) ? value.filter((x): x is string => typeof x === 'string') : [];

const sorted = (list: string[]): string[] => [...list].sort(compareIds);

/** The evidence items that the change adds. */
const addedEvidence = ({ rec, base }: RecordChange): Evidence[] =>
  rec.verification.evidence.filter(isNewEvidence(base));

const value = (v: unknown): string => (v === undefined ? '(absent)' : JSON.stringify(v));

/** "Answer applied as a correction": new evidence for an aspect whose fields the change edits. */
function corrections(change: RecordChange): Entry[] {
  const { rec, base } = change;
  if (base === undefined) return [];
  const added = addedEvidence(change);
  return changedAspects(base, rec).flatMap(({ aspect, target }) => {
    const rows = added
      .filter(
        (e) => e.covers.includes(aspect) && (target === null || (e.targets ?? []).includes(target)),
      )
      .map((e) => `batch ${e.batch} row ${e.item}`);
    if (rows.length === 0) return [];
    const what = target === null ? aspect : `${aspect} for ${target}`;
    return [
      [
        `answer applied as a correction: ${rec.id}: ${what} (${sorted(rows).join(', ')})`,
        ...aspectDiff(base, rec, aspect, target).map(
          (d) => `${d.field}: ${value(d.from)} -> ${value(d.to)}`,
        ),
      ],
    ];
  });
}

const isVerified = (record: Json | undefined): boolean =>
  verificationOf(record).state === 'native-verified';

function demotions({ rec, base }: RecordChange): Entry[] {
  if (!isVerified(base) || rec.verification.state === 'native-verified') return [];
  return [[`demoted from native-verified: ${rec.id}: now ${rec.verification.state}`]];
}

/** The form IDs of a lexeme or the paths of a kin rule. */
const targetsOf = (record: Json): string[] =>
  record.type === 'kin-rule'
    ? strings(record.paths)
    : strings(objects(record.forms).map((form) => form.id));

function removedTargets({ rec, base }: RecordChange): Entry[] {
  if (base === undefined || !isVerified(base)) return [];
  const now = new Set(targetsOf(rec as unknown as Json));
  const gone = targetsOf(base).filter((target) => !now.has(target));
  if (gone.length === 0) return [];
  return [[`targets removed from a native-verified record: ${rec.id}: ${sorted(gone).join(', ')}`]];
}

/** A deleted `native-verified` record loses all its targets. */
function removedRecords(base: BaseTree, headFiles: ReadonlySet<string>): Entry[] {
  return [...base.records]
    .filter(([file, record]) => !headFiles.has(file) && isVerified(record))
    .map(([file, record]) => [`native-verified record removed: ${String(record.id)} (${file})`])
    .sort((a, b) => compareIds(a[0] as string, b[0] as string));
}

const replacedQuestions = ({ rec, replaced }: RecordChange): Entry[] =>
  [...replaced]
    .sort((a, b) => compareIds(a.id, b.id))
    .map(({ id, by }) => [`question replaced: ${rec.id}: ${id} -> ${sorted(by).join(', ')}`]);

/** The lines of a repair of a duplicate and of the audio open-row repair (batch file rule 5). */
function repairEntries(repairs: RepairReport): Entry[] {
  const lines = (list: string[]) => sorted(list).map((line) => [line]);
  return [
    ...lines(repairs.lines.map((l) => `repair: ${l.file}: **Batch:** ${l.from} -> ${l.to}`)),
    ...lines(repairs.rows.map((r) => `repair: ${r.file}: row ${r.from} -> ${r.to}`)),
    ...lines(
      repairs.questions.map(
        (q) => `repair: ${q.id} (${q.file}) has "${q.question}" in questions; check the row`,
      ),
    ),
    ...lines(
      repairs.evidence.map(
        (e) =>
          `repair: ${e.id} (${e.file}) cites the old ID ${e.item} of batch ${e.batch}; check the file`,
      ),
    ),
    ...lines(
      repairs.skippedAudio.map(
        (s) => `open audio rows filled with "-": ${s.file}: rows ${sorted(s.rows).join(', ')}`,
      ),
    ),
  ];
}

const warningEntries = (warnings: ContentError[]): Entry[] =>
  warnings
    .map((w) => `warning: ${formatError(w)}`)
    .sort(compareIds)
    .map((line) => [line]);

/** List 3: each row once, then each record that cites it. */
function evidenceEntries(changes: RecordChange[], rows: ReportRow[]): Entry[] {
  const byRow = new Map<string, { batch: string; item: string; records: string[] }>();
  for (const change of changes) {
    for (const e of addedEvidence(change)) {
      const key = rowKey(e.batch, e.item);
      const group = byRow.get(key) ?? { batch: e.batch, item: e.item, records: [] };
      group.records.push(`${change.rec.id}: ${coversText(e)}`);
      byRow.set(key, group);
    }
  }
  return [...byRow.values()]
    .sort((a, b) => compareIds(a.batch, b.batch) || compareIds(a.item, b.item))
    .map(({ batch, item, records }) => {
      const row = rows.find((r) => r.batch === batch && r.id === item);
      const text = row ? rowText(row) : ['(the row is not in the batch files)'];
      return [`batch ${batch} row ${item}`, ...text, ...records];
    });
}

const coversText = ({ covers, targets }: Evidence): string =>
  `covers ${sorted(covers).join(', ') || '(none)'}; targets ${sorted(targets ?? []).join(', ') || '(none)'}`;

function reopenedEntries({ rec, base }: RecordChange): Entry[] {
  return addedReopened(rec, base ?? {})
    .map((item) => `${rec.id}: ${reopenedText(item)}`)
    .sort(compareIds)
    .map((line) => [line]);
}

/** List 5, re-promotion: the items added since the record was last `native-verified`. */
function sinceVerified(change: RecordChange, input: ReportInput): string[] {
  const last = input.history && lastVerified(input.history, change, input.migrationsDir);
  if (!last) return [];
  const { rec } = change;
  const lines = [
    ...rec.verification.evidence
      .filter(isNewEvidence(last.record))
      .map((e) => `  evidence: batch ${e.batch} row ${e.item}: ${coversText(e)}`),
    ...addedReopened(rec, last.record).map((item) => `  reopened: ${reopenedText(item)}`),
  ].sort(compareIds);
  const title = `added since it was last native-verified (commit ${last.commit.slice(0, 12)}):`;
  return [title, ...(lines.length > 0 ? lines : ['  (none)'])];
}

/** List 5: a promotion or re-promotion, with the evidence for each required aspect and target. */
function promotionEntries(change: RecordChange, input: ReportInput): Entry[] {
  const { file, rec, base } = change;
  if (rec.verification.state !== 'native-verified' || isVerified(base)) return [];
  const verified = rec as unknown as Verified;
  const { reviewer, promoted_by: promotedBy } = rec.verification;
  const required = requiredCoverage(verified).sort(
    (a, b) => compareIds(a.aspect, b.aspect) || compareIds(a.target ?? '', b.target ?? ''),
  );
  const coverage = required.map(({ aspect, target }) => {
    const what = target === null ? aspect : `${aspect} for ${target}`;
    const e = coveringEvidence(verified, aspect, target);
    return e
      ? `${what}: batch ${e.batch} row ${e.item} (${e.reviewer}, revision ${e.revision})`
      : `${what}: (no evidence)`;
  });
  const headline = `${rec.id} (${file}): reviewer ${reviewer}, promoted_by ${promotedBy}`;
  return [[headline, ...coverage, ...sinceVerified(change, input)]];
}

/** List 6: the IDs that leave `questions`. A deleted record loses all of its IDs. */
function removedQuestionEntries(
  changes: RecordChange[],
  base: BaseTree,
  headFiles: ReadonlySet<string>,
): Entry[] {
  const gone = (id: string, before: unknown, after: unknown) => {
    const now = new Set(strings(after));
    return [...new Set(strings(before))]
      .filter((question) => !now.has(question))
      .map((question) => ({ id, question }));
  };
  return [
    ...changes.flatMap(({ rec, base: old }) =>
      gone(rec.id, old?.questions, (rec as unknown as Json).questions),
    ),
    ...[...base.records]
      .filter(([file]) => !headFiles.has(file))
      .flatMap(([, record]) => gone(String(record.id), record.questions, [])),
  ]
    .sort((a, b) => compareIds(a.id, b.id) || compareIds(a.question, b.question))
    .map(({ id, question }) => [`${id}: ${question}`]);
}

export interface ReportInput {
  root: string;
  head: BatchSet;
  base: BaseTree;
  /** Each record of the head with its base record. */
  changes: RecordChange[];
  /** The record files of the head, also those that failed a check. */
  headFiles: ReadonlySet<string>;
  /** The warnings that are anomalies: batch file rule 6 and rule P2. */
  anomalyWarnings: ContentError[];
  repairs: RepairReport;
  unchecked: number;
  /** Undefined in a shallow checkout. */
  history: History | undefined;
  migrationsDir?: string;
}

export function buildReport(input: ReportInput): VerificationReport {
  const { base, repairs } = input;
  const changes = [...input.changes].sort((a, b) => compareIds(a.rec.id, b.rec.id));
  const rows = headRows(input.root, input.head);
  const each = (list: (change: RecordChange) => Entry[]) => changes.flatMap(list);
  return {
    // The order of the list in ADR-0008 section 10.
    anomalies: [
      ...warningEntries(input.anomalyWarnings),
      ...each(corrections),
      ...each(demotions),
      ...each(removedTargets),
      ...removedRecords(base, input.headFiles),
      ...each(replacedQuestions),
      ...repairEntries(repairs),
    ],
    answers: filledRows(rows, base, repairs).map(({ row, cols }) => [
      `${row.rel} row ${row.id}`,
      ...rowText(row, cols),
    ]),
    evidence: evidenceEntries(changes, rows),
    reopened: each(reopenedEntries),
    promotions: each((change) => promotionEntries(change, input)),
    removedQuestions: removedQuestionEntries(changes, base, input.headFiles),
    unchecked: input.unchecked,
    shallow: input.history === undefined,
  };
}

export function formatReport(report: VerificationReport): string {
  const out = ['Verification report'];
  if (report.unchecked > 0) {
    out.push(
      `Not complete: ${report.unchecked} record(s) failed the checks on each file and are not in these lists.`,
    );
  }
  if (report.shallow) {
    out.push(
      'Notice: this shallow checkout has no complete history, so the run skips the git-history warning (H13) and the history of a re-promotion. To run them, fetch the full history (git fetch --unshallow).',
    );
  }
  const list = (title: string, entries: Entry[]) => void out.push(...listLines(title, entries));
  list('1. Anomalies (check these first)', report.anomalies);
  list('2. Answer cells filled', report.answers);
  list('3. Evidence added', report.evidence);
  list('4. Reopened items added', report.reopened);
  list('5. Promotions to native-verified', report.promotions);
  list('6. Question IDs removed', report.removedQuestions);
  // A cell or a field value cannot add a line or hide text.
  return out.map(escapeControl).join('\n');
}
