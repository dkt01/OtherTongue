/**
 * The rules of ADR-0009 section 4 that compare the entries and the holders with a base commit:
 * rules 4.8.6 (last part) and 4.8.11, and section 6, rules 1 to 3 and 14. Without a base they
 * are skipped.
 */
import { isDeepStrictEqual } from 'node:util';
import type { BaseTree } from '../base.ts';
import type { Report } from '../report.ts';
import { splitBatch } from './batch.ts';
import type { ParsedBatch } from './check-batches.ts';
import { recipeKey } from './check-holders.ts';
import type { Holder } from './holders.ts';
import { entryKeyOf } from './manifest.ts';
import type { Entry, Manifest } from './manifest.ts';

/** Section 6, rule 3: the status changes that a PR can make. */
const ALLOWED: Record<string, string[]> = {
  generated: ['screened', 'screen-borderline', 'screen-failed'],
  screened: ['approved', 'rejected'],
  'screen-borderline': ['approved', 'rejected'],
  'screen-failed': ['approved', 'rejected'],
  approved: ['superseded', 'withdrawn'],
};
const NEW_STATUSES = ['generated', 'screen-failed', 'screen-borderline', 'screened'];
const FINAL = ['rejected', 'superseded', 'withdrawn'];

const isObject = (v: unknown): v is Record<string, unknown> =>
  typeof v === 'object' && v !== null && !Array.isArray(v);

/** The fields that the rules of this module read. The entry rules report the rest. */
function isEntry(v: unknown): v is Entry {
  if (!isObject(v) || !isObject(v.recipe) || !isObject(v.master) || !isObject(v.recipe.voice))
    return false;
  return (
    typeof v.id === 'string' &&
    typeof v.status === 'string' &&
    typeof v.recipe.text === 'string' &&
    typeof v.recipe.seed === 'number' &&
    typeof v.recipe.voice.preset === 'string' &&
    typeof v.master.sha256 === 'string' &&
    Array.isArray(v.renditions) &&
    Array.isArray(v.reviews) &&
    (v.superseded_by === null || typeof v.superseded_by === 'string')
  );
}

function baseEntries(base: BaseTree, report: Report): Map<string, { file: string; entry: Entry }> {
  const out = new Map<string, { file: string; entry: Entry }>();
  for (const [file, text] of base.audio) {
    const key = entryKeyOf(file);
    if (!key) continue;
    try {
      const entry: unknown = JSON.parse(text);
      if (!isEntry(entry)) throw new Error('shape');
      out.set(key, { file, entry });
    } catch {
      report.warn(
        file,
        key,
        '',
        'the file of the base is not valid JSON, or not an entry; the audio rules that compare with it are skipped',
      );
    }
  }
  return out;
}

/** The audio key of each holder (record, form) of the base, by ID. */
function baseKeys(base: BaseTree): Map<string, string | undefined> {
  const out = new Map<string, string | undefined>();
  for (const rec of base.records.values()) {
    if (rec.type !== 'lexeme' && rec.type !== 'example') continue;
    const key = (r: Record<string, unknown>) => (r.audio as string[] | undefined)?.[0];
    out.set(String(rec.id), key(rec));
    if (Array.isArray(rec.forms)) {
      for (const form of rec.forms as Record<string, unknown>[])
        out.set(String(form.id), key(form));
    }
  }
  return out;
}

export function checkEntryChanges(
  manifest: Manifest,
  holders: Holder[],
  parsed: ParsedBatch[],
  base: BaseTree,
  report: Report,
): void {
  const before = baseEntries(base, report);
  const now = manifest.entries;

  // Rule 4.8.6, last part: a holder of a rejected entry also held its key on the base.
  const held = baseKeys(base);
  for (const h of holders) {
    const key = h.audio[0];
    if (key === undefined || now.get(key)?.entry.status !== 'rejected') continue;
    if (held.get(h.id) !== key)
      report.error(
        h.file,
        h.id,
        h.field,
        'the entry is rejected, and the base did not hold this key; a rejected recipe is never asked for again (rule 4.8.6)',
      );
  }

  for (const [key, { file, entry }] of now) {
    const old = before.get(key)?.entry;
    const fail = (field: string, problem: string) => report.error(file, key, field, problem);
    if (!old) {
      // Rule 4.8.11: a new entry has a status before review and no record.
      if (!NEW_STATUSES.includes(entry.status) || entry.reviews.length > 0)
        fail(
          'status',
          'a new entry has the status generated, screen-failed, screen-borderline or screened, and no review record (rule 4.8.11)',
        );
      continue;
    }
    // Section 6, rule 1: the machine part does not change.
    for (const field of ['id', 'recipe', 'master', 'rendered'] as const) {
      if (!isDeepStrictEqual(old[field], entry[field]))
        fail(
          field,
          `${field} of an entry does not change after the entry exists (section 6, rule 1)`,
        );
    }
    if (old.screening !== null && !isDeepStrictEqual(old.screening, entry.screening))
      fail('screening', 'screening changes only from null to a result (section 6, rule 1)');
    if (!isDeepStrictEqual(entry.renditions.slice(0, old.renditions.length), old.renditions))
      fail(
        'renditions',
        'a rendition is never removed or changed; a new one is added at the end (section 6, rule 1)',
      );
    // Section 6, rule 2: the records are append-only.
    if (!isDeepStrictEqual(entry.reviews.slice(0, old.reviews.length), old.reviews))
      fail('reviews', 'a review record is never changed or removed (section 6, rule 2)');
    // Section 6, rule 3: the status.
    if (entry.status !== old.status && !ALLOWED[old.status]?.includes(entry.status))
      fail(
        'status',
        `the status cannot change from ${old.status} to ${entry.status} (section 6, rule 3)`,
      );
    if (FINAL.includes(old.status) && entry.reviews.length !== old.reviews.length)
      fail('reviews', `a ${old.status} entry is final and gets no new record (section 6, rule 3)`);
    if (old.superseded_by !== null && entry.superseded_by !== old.superseded_by)
      fail('superseded_by', 'superseded_by never changes after it is set (section 6, rule 3)');
    if (old.superseded_by === null && entry.superseded_by !== null) {
      const target = now.get(entry.superseded_by)?.entry;
      if (target?.status !== 'approved')
        fail(
          'superseded_by',
          'the target of a new superseded_by must be approved (section 6, rule 3)',
        );
    }
  }

  // Section 6, rule 14: an entry with a record, or a row, or a user, is not deleted.
  const inRows = new Set<string>();
  for (const { batch } of parsed) for (const row of batch.rows) inRows.add(row.master);
  for (const text of base.batchTexts.values()) {
    for (const cells of splitBatch(text).rows) inRows.add((cells[1] ?? '').toLowerCase());
  }
  const requested = new Set(
    manifest.requests.flatMap(({ requests }) =>
      requests.map((r) => recipeKey(r.text, r.tts_text, r.seed, r.preset)),
    ),
  );
  for (const [key, { file, entry }] of before) {
    if (now.has(key) || manifest.broken.has(key)) continue;
    const fail = (problem: string) =>
      report.error(file, key, '', `the entry is deleted, but ${problem} (section 6, rule 14)`);
    if (entry.reviews.length > 0) fail('it has a review record');
    else if (inRows.has(entry.master.sha256)) fail('a row of an audio batch names it');
    else if (holders.some((h) => h.audio[0] === key)) fail('content uses it');
    else if (
      requested.has(
        recipeKey(
          entry.recipe.text,
          entry.recipe.tts_text,
          entry.recipe.seed,
          entry.recipe.voice.preset,
        ),
      )
    )
      fail('requests.json uses it');
  }
}
