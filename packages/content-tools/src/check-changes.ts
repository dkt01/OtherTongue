/**
 * The rules that compare the content with a base commit (ADR-0008 section 14, check 9):
 * change rules 1, 2, 3 and 7 of section 10, and the append-only rule of section 2, rule 9.
 * `check-states.ts` holds the rules about states and retired items, and `check-added.ts` the rules
 * for added evidence and `reopened` items. `check-questions.ts` holds change rules 9 and 10.
 */
import { isDeepStrictEqual } from 'node:util';
import type { BaseTree } from './base.ts';
import { checkAdded } from './check-added.ts';
import { checkQuestionChanges } from './check-questions.ts';
import type { Replaced } from './check-questions.ts';
import { checkStates } from './check-states.ts';
import type { Versioned } from './check-states.ts';
import { isContentChange } from './content-change.ts';
import { migrateRecord } from './migrate.ts';
import type { Corpus, Loaded } from './records.ts';
import type { Report } from './report.ts';
import { SHIPPED_FILE } from './shipped-ids.ts';
import type { ShippedId } from './shipped-ids.ts';

type Json = Record<string, unknown>;

/** Change rule 2: the revision of a new file, and of a file with or without a content change. */
function checkRevision(
  { file, rec }: { file: string; rec: Versioned },
  base: Json | undefined,
  report: Report,
): void {
  const fail = (problem: string) => report.error(file, rec.id, 'revision', problem);
  if (base === undefined) {
    if (rec.revision !== 1) fail(`a new file starts at revision 1, not ${rec.revision}`);
    return;
  }
  const old = base.revision;
  if (typeof old !== 'number') return;
  if (isContentChange(base, rec)) {
    if (rec.revision !== old + 1) {
      fail(
        `the content changed, so revision must be ${old + 1} (base ${old} + 1), not ${rec.revision}`,
      );
    }
  } else if (rec.revision !== old) {
    fail(`the content did not change, so revision must stay ${old}, not ${rec.revision}`);
  }
}

const describeItem: Record<'evidence' | 'reopened', (item: Json) => string> = {
  evidence: (i) => `batch ${String(i.batch)}, item ${String(i.item)}`,
  reopened: (i) => `aspect ${String(i.aspect)}, revision ${String(i.revision)}`,
};

/** Change rule 3: the head keeps every `evidence` and `reopened` item of the base, unchanged. */
function checkAppendOnly(
  { file, rec }: { file: string; rec: Versioned },
  base: Json,
  report: Report,
): void {
  const verification = base.verification as Partial<Record<string, unknown>> | undefined;
  for (const field of ['evidence', 'reopened'] as const) {
    const old = verification?.[field];
    if (!Array.isArray(old)) continue;
    // Each head item can keep only one base item.
    const unused: unknown[] = [...rec.verification[field]];
    for (const item of old as Json[]) {
      const at = unused.findIndex((candidate) => isDeepStrictEqual(candidate, item));
      if (at === -1) {
        report.error(
          file,
          rec.id,
          `verification.${field}`,
          `the item of the base (${describeItem[field](item ?? {})}) was removed or changed; ${field} is append-only`,
        );
      } else {
        unused.splice(at, 1);
      }
    }
  }
}

/** The IDs that a record of the base holds: its own and those of its forms. */
function idsOf(record: Json): unknown[] {
  const forms = Array.isArray(record.forms) ? (record.forms as (Json | null)[]) : [];
  return [record.id, ...forms.map((form) => form?.id)];
}

/**
 * Change rule 7: a shipped item can drop to `agent-checked`, but not to `draft`. A record ID and a
 * form ID can both ship, and a form has the state of its record. `base` is undefined for a new
 * file, so that a shipped ID cannot move into a new draft record. An ID that the same change adds
 * to the shipped ID file counts too. A superseded record is allowed here: `checkStates` makes its
 * shipped forms superseded too.
 */
function checkShippedState(
  { file, rec }: { file: string; rec: Versioned },
  base: Json | undefined,
  shipped: Set<string>,
  report: Report,
): void {
  if (rec.verification.state !== 'draft' || rec.superseded_by !== undefined) return;
  // An ID that this file already held as a draft in the base does not drop in this change.
  const before = (base?.verification as { state?: unknown } | undefined)?.state;
  const stillDraft = new Set(base !== undefined && before === 'draft' ? idsOf(base) : []);
  for (const { id, superseded_by: replacement } of [rec, ...(rec.forms ?? [])]) {
    if (!shipped.has(id) || replacement !== undefined || stillDraft.has(id)) continue;
    const problem =
      base === undefined
        ? 'a shipped item cannot be a draft, also in a new file'
        : 'a shipped item cannot drop to draft';
    report.error(
      file,
      id,
      'verification.state',
      `${problem}; use agent-checked, or set superseded_by`,
    );
  }
}

/** Section 2, rule 9: no entry of the base is removed, and no `first_pack` changes. */
function checkShippedIds(base: ShippedId[], head: ShippedId[], report: Report): void {
  const now = new Map(head.map((entry) => [entry.id, entry.first_pack]));
  for (const { id, first_pack: first } of base) {
    const next = now.get(id);
    if (next === undefined) {
      report.error(
        SHIPPED_FILE,
        id,
        'id',
        'the entry of the base was removed; the file is append-only',
      );
    } else if (!isDeepStrictEqual(next, first)) {
      report.error(
        SHIPPED_FILE,
        id,
        'first_pack',
        `changed from ${first.packId} version ${first.version} to ${next.packId} version ${next.version}; the file is append-only`,
      );
    }
  }
}

/** One record of the head with the record of the base that the rules compared it with. */
export interface RecordChange {
  file: string;
  rec: Versioned;
  /** The migrated base record. Undefined for a new file. */
  base: Json | undefined;
  replaced: Replaced[];
}

/**
 * Run the base rules on the records that passed the head checks. `headShipped` is null if the
 * shipped ID file of the head cannot be read (the head checks report that). Returns each record
 * that has a base to compare with, or is new, for the verification report.
 */
export function checkChanges(
  corpus: Corpus,
  headShipped: ShippedId[] | null,
  base: BaseTree,
  report: Report,
  migrationsDir?: string,
  renames?: ReadonlyMap<string, ReadonlySet<string>>,
): RecordChange[] {
  const changes: RecordChange[] = [];
  if (headShipped !== null) checkShippedIds(base.shippedIds, headShipped, report);
  const shipped = new Set([...base.shippedIds, ...(headShipped ?? [])].map((entry) => entry.id));

  const records = [
    ...corpus.lexemes,
    ...corpus.examples,
    ...corpus.kinRules,
    ...corpus.notes,
    ...corpus.festivals,
  ] as unknown as (Loaded & { rec: Versioned })[];
  // One missing script stops every record, so report each migration problem once.
  const migrationProblems = new Set<string>();
  for (const loaded of records) {
    const { file, rec } = loaded;
    if (base.unreadable.has(file)) {
      report.warn(
        file,
        rec.id,
        '',
        'the file of the base is not a JSON object; the rules that compare with it are skipped',
      );
      // This rule needs no base file, so a shipped ID cannot hide a draft behind a broken one.
      checkShippedState(loaded, undefined, shipped, report);
      continue;
    }
    const old = base.records.get(file);
    if (old === undefined) {
      checkRevision(loaded, undefined, report);
      checkShippedState(loaded, undefined, shipped, report);
      checkStates(loaded, undefined, corpus, shipped, report);
      checkAdded(loaded, undefined, base.batches, corpus, new Set(), report);
      changes.push({ file, rec, base: undefined, replaced: [] });
      continue;
    }
    const migrated = migrateRecord(old, rec.schema_version, migrationsDir);
    if ('problem' in migrated) {
      // Skipping the base rules of this record is deliberate, also when the problem was already
      // reported: without a migrated base there is nothing valid to compare with.
      if (!migrationProblems.has(migrated.problem)) {
        migrationProblems.add(migrated.problem);
        report.error(file, rec.id, 'schema_version', migrated.problem);
      }
      continue;
    }
    checkRevision(loaded, migrated.record, report);
    checkAppendOnly(loaded, migrated.record, report);
    checkShippedState(loaded, migrated.record, shipped, report);
    checkStates(loaded, migrated.record, corpus, shipped, report);
    const { closed, replaced } = checkQuestionChanges(
      loaded,
      migrated.record,
      corpus.batches,
      base.batches,
      report,
      renames,
    );
    checkAdded(loaded, migrated.record, base.batches, corpus, closed, report);
    changes.push({ file, rec, base: migrated.record, replaced });
  }
  return changes;
}
