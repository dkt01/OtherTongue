/**
 * The base rules about verification states and retired items (ADR-0008 section 14, check 9):
 * change rules 4, 5, 8 and 12 of section 10, and retired items rules 5 and 6 of section 2.
 * Change rule 11 needs no code here: the head check of coverage does it.
 */
import { isDeepStrictEqual } from 'node:util';
import { changedAspects } from './aspects.ts';
import type { Corpus, Reopened, Verification } from './records.ts';
import type { Report } from './report.ts';
import { compareIds } from './sort.ts';

type Json = Record<string, unknown>;

interface Item extends Json {
  id: string;
  superseded_by?: string;
}

/** A record with a `revision` and a `verification`. The other record types have neither. */
export interface Versioned extends Item {
  type: string;
  schema_version?: unknown;
  revision: number;
  verification: Verification;
  /** Lexemes only. */
  forms?: Item[];
}

export interface VersionedFile {
  file: string;
  rec: Versioned;
}

const formsOf = (record: Json): Item[] =>
  Array.isArray(record.forms)
    ? (record.forms as unknown[]).filter((f): f is Item => typeof f === 'object' && f !== null)
    : [];

export const verificationOf = (record: Json | undefined): Partial<Verification> =>
  (record?.verification ?? {}) as Partial<Verification>;

/** A `reopened` item as the report and the warnings show it. */
export const reopenedText = ({ aspect, targets, revision }: Reopened): string =>
  `${aspect}${targets ? ` for ${[...targets].sort(compareIds).join(', ')}` : ''}, revision ${revision}`;

/** The `reopened` items of the head that the base does not have. */
export function addedReopened(rec: Versioned, base: Json): Reopened[] {
  const old = [...(verificationOf(base).reopened ?? [])];
  return rec.verification.reopened.filter((item) => {
    const at = old.findIndex((candidate) => isDeepStrictEqual(candidate, item));
    if (at === -1) return true;
    old.splice(at, 1);
    return false;
  });
}

/** Change rule 4: each change to a field of an aspect adds a `reopened` item for it. */
function checkReopen({ file, rec }: VersionedFile, base: Json, report: Report): void {
  const added = addedReopened(rec, base).filter((item) => item.revision === rec.revision);
  for (const { aspect, target } of changedAspects(base, rec)) {
    const found = added.some(
      (item) =>
        item.aspect === aspect && (target === null || (item.targets ?? []).includes(target)),
    );
    if (found) continue;
    const what = target === null ? aspect : `${aspect} for ${target}`;
    report.error(
      file,
      rec.id,
      'verification.reopened',
      `a field of ${what} changed; add a reopened item for ${what} with revision ${rec.revision}`,
    );
  }
}

/**
 * Change rule 5: a verified item that is reopened loses its state. The head checks cover the
 * fields of the lower state (`reviewer` and `promoted_by`), also for a kin rule that
 * `native-verified` rule 9 lowers.
 */
function checkDemotion({ file, rec }: VersionedFile, base: Json, report: Report): void {
  const old = verificationOf(base);
  if (old.state !== 'native-verified' || rec.verification.state !== 'native-verified') return;
  if (addedReopened(rec, base).length > 0) {
    report.error(
      file,
      rec.id,
      'verification.state',
      'the change adds a reopened item to a native-verified item; lower the state to agent-checked or draft',
    );
  }
  for (const field of ['reviewer', 'promoted_by'] as const) {
    if (rec.verification[field] !== old[field]) {
      report.error(
        file,
        rec.id,
        `verification.${field}`,
        `cannot change while the state stays native-verified; the base has ${JSON.stringify(old[field])}`,
      );
    }
  }
}

/** The forms in the order of their IDs, because their position does not count. */
const sortedForms = (forms: Item[]): Item[] =>
  [...forms].sort((a, b) => String(a.id).localeCompare(String(b.id)));

const ordered = (record: Json): Json =>
  Array.isArray(record.forms) ? { ...record, forms: sortedForms(formsOf(record)) } : record;

const differingKeys = (a: Json, b: Json): string[] =>
  [...new Set([...Object.keys(a), ...Object.keys(b)])].filter(
    (key) => !isDeepStrictEqual(a[key], b[key]),
  );

/** The record without the three fields that a promotion writes. */
function withoutPromotion(record: Json): Json {
  const verification: Json = { ...(record.verification as Json) };
  delete verification.state;
  delete verification.reviewer;
  delete verification.promoted_by;
  return { ...ordered(record), verification };
}

/** Change rule 8: a promotion to `native-verified` changes nothing but the state and its roles. */
function checkPromotion(
  { file, rec }: VersionedFile,
  base: Json | undefined,
  report: Report,
): void {
  if (rec.verification.state !== 'native-verified') return;
  const fail = (problem: string) => report.error(file, rec.id, 'verification.state', problem);
  if (base === undefined) {
    fail('a new file cannot be native-verified; add it first, then promote it in its own PR');
    return;
  }
  if (verificationOf(base).state === 'native-verified') return;
  const changed = differingKeys(withoutPromotion(base), withoutPromotion(rec));
  if (changed.length > 0) {
    fail(
      `a promotion is its own PR: only verification.state, reviewer and promoted_by can change, but ${changed.join(', ')} also changed`,
    );
  }
}

/** The item with the value of `superseded_by` hidden. A missing key stays missing. */
const hideTarget = (item: Json): Json =>
  item.superseded_by === undefined ? item : { ...item, superseded_by: true };

/**
 * The part of a superseded record that is frozen: all but the values of `superseded_by` (its own
 * and those of its superseded forms) and `revision`, which change rule 2 raises with them.
 */
function frozenPart(record: Json): Json {
  const part = hideTarget({ ...record });
  delete part.revision;
  if (Array.isArray(part.forms)) part.forms = sortedForms(formsOf(part).map(hideTarget) as Item[]);
  return part;
}

/** Section 2, retired items rule 6, and change rule 12: a superseded record or form is frozen. */
function checkFrozen(
  { file, rec }: VersionedFile,
  base: Json,
  corpus: Corpus,
  report: Report,
): void {
  if (base.superseded_by !== undefined) {
    const changed = differingKeys(frozenPart(base), frozenPart(rec));
    if (changed.length > 0) {
      report.error(
        file,
        rec.id,
        changed.join(', '),
        'the record is superseded, so it is frozen and keeps its state; only the superseded_by value can change',
      );
    }
    return;
  }
  const now = new Map(formsOf(rec).map((form) => [form.id, form]));
  for (const old of formsOf(base)) {
    if (old.superseded_by === undefined) continue;
    const form = now.get(old.id);
    // A deleted form is not an error here. The head check of shipped IDs covers a shipped one.
    const moved = !form && (corpus.byId.has(old.id) || corpus.formOwner.has(old.id));
    if (moved || (form && !isDeepStrictEqual(hideTarget(old), hideTarget(form)))) {
      report.error(
        file,
        old.id,
        'forms',
        'the form is superseded, so it is frozen; only its superseded_by value can change',
      );
    }
  }
}

/** Section 2, retired items rule 5: a lexeme that gets `superseded_by` retires its shipped forms. */
function checkRetiredForms(
  { file, rec }: VersionedFile,
  base: Json | undefined,
  shipped: Set<string>,
  report: Report,
): void {
  if (rec.superseded_by === undefined || base?.superseded_by !== undefined) return;
  for (const form of rec.forms ?? []) {
    if (!shipped.has(form.id) || form.superseded_by !== undefined) continue;
    report.error(
      file,
      form.id,
      'superseded_by',
      `the lexeme ${rec.id} is superseded, so this shipped form needs its own superseded_by`,
    );
  }
}

/** Run the rules on one record. `base` is undefined for a new file. */
export function checkStates(
  loaded: VersionedFile,
  base: Json | undefined,
  corpus: Corpus,
  shipped: Set<string>,
  report: Report,
): void {
  checkPromotion(loaded, base, report);
  checkRetiredForms(loaded, base, shipped, report);
  if (base === undefined) return;
  checkReopen(loaded, base, report);
  checkDemotion(loaded, base, report);
  checkFrozen(loaded, base, corpus, report);
}
