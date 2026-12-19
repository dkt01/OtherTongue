/**
 * Rules 4.8.5 and 4.8.13 of ADR-0009 section 4, and section 6, rules 4 to 6 and 13: the status of
 * an entry follows its screening result and its review records. These checks need no base.
 */
import type { ClipStatus } from '../lesson-states.ts';
import type { Report } from '../report.ts';
import type { ParsedBatch } from './check-batches.ts';
import type { Entry, Manifest } from './manifest.ts';

/** Rule 4.8.13: the status of an entry that has no review record. */
export const SCREENING_STATUS = {
  null: 'generated',
  removed: 'screen-failed',
  borderline: 'screen-borderline',
  pass: 'screened',
} as const;

/** The status of each key, for the lesson states (ADR-0010 section 6). */
export const clipStatusOf =
  (manifest: Manifest): ClipStatus =>
  (key) =>
    manifest.entries.get(key)?.entry.status;

/**
 * Section 6, rule 13: the renditions that a pack can ship for an `approved` entry. Only a rendition
 * that an `approve` record names ships. The pack build reads this, so that it ships what the
 * speaker heard.
 */
export function approvedRenditions(entry: Entry): string[] {
  if (entry.status !== 'approved') return [];
  const heard = new Set(
    entry.reviews.filter((r) => r.verdict === 'approve').map((r) => r.rendition_sha256),
  );
  return entry.renditions.map((r) => r.sha256).filter((sha) => heard.has(sha));
}

const isScore = (v: unknown) => typeof v === 'number' && v >= 1 && v <= 5;

export function checkStatus(manifest: Manifest, parsed: ParsedBatch[], report: Report): void {
  const bars = new Map(parsed.map((p) => [p.name, p.batch.bars]));
  for (const { file, entry } of manifest.entries.values()) {
    const fail = (field: string, problem: string) => report.error(file, entry.id, field, problem);
    const { reviews, status } = entry;

    // Section 6, rule 4: the status follows the records.
    reviews.forEach((r, i) => {
      const before = reviews[i - 1]?.verdict;
      if (i === 0 && r.verdict === 'withdraw')
        fail('reviews[0]', 'the first record must be approve or reject (section 6, rule 4)');
      else if (before === 'reject' || before === 'withdraw')
        fail(`reviews[${i}]`, `no record can follow a ${before} record (section 6, rule 4)`);
      else if (i > 0 && r.verdict === 'reject')
        fail(
          `reviews[${i}]`,
          'after an approve record only approve and withdraw can follow (section 6, rule 4)',
        );
      if (r.verdict === 'approve' && entry.screening === null)
        fail(`reviews[${i}]`, 'an approve record needs a screening result (section 6, rule 4)');
    });
    const last = reviews.at(-1)?.verdict;
    const approvedBefore = reviews.some((r) => r.verdict === 'approve');
    let want: string;
    if (entry.superseded_by !== null) {
      want = 'superseded';
      if (!approvedBefore)
        fail('superseded_by', 'a superseded entry was approved, so it needs an approve record');
    } else if (last === undefined) {
      want = SCREENING_STATUS[entry.screening?.verdict ?? 'null'];
    } else {
      want = { approve: 'approved', reject: 'rejected', withdraw: 'withdrawn' }[last];
    }
    if (status !== want)
      fail(
        'status',
        `the status is ${status}, but the records and the screening result give ${want} (rules 4.8.5 and 4.8.13, section 6, rule 4)`,
      );
    if (entry.superseded_by === null && status === 'superseded')
      fail('superseded_by', 'a superseded entry needs superseded_by (section 6, rule 4)');

    // Section 6, rules 5 and 6: the fields of a record, and the bytes it binds.
    reviews.forEach((r, i) => {
      const at = `reviews[${i}]`;
      const rf = (problem: string) => fail(at, `${problem} (section 6, rule 5)`);
      if (r.verdict === 'withdraw') {
        if (r.scores !== undefined || r.wrong_sound !== undefined)
          rf('a withdraw record has no scores and no wrong_sound');
      } else if (r.scores === undefined || r.wrong_sound === undefined) {
        rf(`a ${r.verdict} record needs scores and wrong_sound`);
      } else if (r.verdict === 'approve') {
        const bar = bars.get(r.batch);
        const { correct_sounds: c, natural: n } = r.scores;
        if (!isScore(c) || !isScore(n) || r.wrong_sound !== false)
          rf('an approve record has two scores from 1 to 5 and wrong_sound false');
        else if (bar && (c! < bar.correct || n! < bar.natural))
          rf(
            `the scores miss the bars of batch ${r.batch}: correct ${bar.correct}, natural ${bar.natural}`,
          );
      }
      if (r.master_sha256 !== entry.master.sha256)
        fail(at, 'master_sha256 is not the master of the entry (section 6, rule 6)');
      if (!entry.renditions.some((x) => x.sha256 === r.rendition_sha256))
        fail(at, 'rendition_sha256 is not a rendition of the entry (section 6, rule 6)');
    });
  }
}
