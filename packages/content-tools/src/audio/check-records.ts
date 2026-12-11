/** Rules 4.8.15 and 4.8.18 of ADR-0009 section 4: review records match the audio batch rows. */
import { isDeepStrictEqual } from 'node:util';
import type { Report } from '../report.ts';
import type { AudioRow } from './batch.ts';
import type { ParsedBatch } from './check-batches.ts';
import type { Manifest, Review } from './manifest.ts';

/** A real calendar date in the form `YYYY-MM-DD`. */
export function isCalendarDate(date: string): boolean {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(date);
  if (!m) return false;
  const d = new Date(Date.UTC(+m[1]!, +m[2]! - 1, +m[3]!));
  return d.toISOString().slice(0, 10) === date;
}

/** The record that a row gives, but for `date` (ADR-0009 section 3, rule 10, "Record"). */
export function recordOf(row: AudioRow, batchName: string, reviewer: string): Omit<Review, 'date'> {
  const base = { verdict: row.verdict!, reviewer, batch: batchName, item: row.id };
  const hashes = { master_sha256: row.master, rendition_sha256: row.rendition };
  if (row.verdict === 'withdraw') return { ...base, ...hashes };
  return {
    ...base,
    scores: { correct_sounds: row.correct, natural: row.natural },
    wrong_sound: row.wrong,
    ...hashes,
  };
}

const withoutDate = (review: Review): Omit<Review, 'date'> => {
  const rest: Partial<Review> = { ...review };
  delete rest.date;
  return rest as Omit<Review, 'date'>;
};

export function checkRecords(parsed: ParsedBatch[], manifest: Manifest, report: Report): void {
  const batches = new Map(parsed.map((p) => [p.name, p]));
  const used = new Map<string, string>();
  const seen = new Set<string>();
  for (const { file, entry } of manifest.entries.values()) {
    entry.reviews.forEach((review, i) => {
      const at = `reviews[${i}]`;
      const fail = (problem: string) => report.error(file, entry.id, at, problem);
      if (!isCalendarDate(review.date))
        fail('date must be a real calendar date, as YYYY-MM-DD (rule 4.8.15)');
      const tag = `${review.batch}\u0000${review.item}`;
      const other = used.get(tag);
      if (other !== undefined)
        fail(
          `batch ${review.batch}, row ${review.item} is used by another record in ${other} (rule 4.8.15)`,
        );
      used.set(tag, file);
      const batch = batches.get(review.batch);
      if (!batch) {
        fail(`batch ${review.batch} is not an audio batch file of the review folder (rule 4.8.15)`);
        return;
      }
      const row = batch.batch.rows.find((r) => r.id === review.item);
      if (!row) return fail(`batch ${review.batch} has no row ${review.item} (rule 4.8.15)`);
      if (!batch.batch.records.includes(row))
        return fail(
          `row ${review.item} of ${review.batch} gives no record: it has no valid answer, or it is the second row of a pair, or the batch is noisy (rule 4.8.18)`,
        );
      seen.add(tag);
      const want = recordOf(row, batch.name, batch.batch.reviewer);
      if (!isDeepStrictEqual(withoutDate(review), want))
        fail(
          `the record does not equal row ${review.item} of ${review.batch}; it must be ${JSON.stringify(want)} (rule 4.8.18)`,
        );
    });
  }
  // Every row that gives a record has one.
  const known = new Set([...manifest.entries.values()].map((p) => p.entry.master.sha256));
  for (const { name, rel, batch } of parsed) {
    for (const row of batch.records) {
      if (
        !seen.has(`${name}\u0000${row.id}`) &&
        known.has(row.master) &&
        manifest.broken.size === 0
      )
        report.error(
          rel,
          name,
          row.id,
          `the answer gives a ${row.verdict} record, but the entry has none; run npm run content:audio -- --language <id> --record ${name} --date <date> (rule 4.8.18)`,
        );
    }
  }
}
