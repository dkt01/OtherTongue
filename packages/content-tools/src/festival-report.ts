/**
 * The festival report of a change (festival spec section 2, rule 6). The Review Packet of a PR
 * that changes a festival record includes it, and the human reads it at merge. It reports and never
 * fails a run. It prints no reader role and no count of readers: it gives the state of each record
 * and no reason for that state.
 */
import { isDeepStrictEqual } from 'node:util';
import { objects } from './aspects.ts';
import type { BaseTree } from './base.ts';
import type { RecordChange } from './check-changes.ts';
import { escapeControl } from './errors.ts';
import { festivalStatus } from './festivals.ts';
import type { NeededRecord } from './festivals.ts';
import type { Citation, Corpus, FestivalDate } from './records.ts';
import { compareIds } from './sort.ts';
import { listLines } from './verification-report.ts';
import type { Entry } from './verification-report.ts';

type Json = Record<string, unknown>;

export interface FestivalReport {
  /** Each festival of the head: its kind, its state in the pack, and its decoration. */
  festivals: Entry[];
  /** Each date row that the change adds, changes or removes, with the title of each source. */
  dates: Entry[];
}

export interface FestivalReportInput {
  corpus: Corpus;
  /** Each record of the head with its base record. */
  changes: RecordChange[];
  base: BaseTree;
  /** The record files of the head, also those that failed a check. */
  headFiles: ReadonlySet<string>;
}

const isChanged = ({ rec, base }: RecordChange): boolean =>
  base === undefined || !isDeepStrictEqual(base, rec);

const stateList = (records: NeededRecord[]): string =>
  records.map(({ id, state }) => `${id} (${state})`).join(', ');

/** List 1. A festival with no decoration names each record that blocks it. */
function festivalEntries(corpus: Corpus): Entry[] {
  return [...corpus.festivals]
    .sort((a, b) => compareIds(a.rec.id, b.rec.id))
    .map(({ rec }) => {
      const status = festivalStatus(corpus, rec);
      const state = status.state ?? 'not in the pack';
      const entry = [
        `${rec.id}: ${rec.kind}, ${state}, decoration ${status.decoration ? 'yes' : 'no'}`,
      ];
      if (status.leftOutBy.length > 0) {
        entry.push(`not in the pack because of: ${stateList(status.leftOutBy)}`);
      }
      if (status.blockedBy.length > 0) {
        entry.push(`decoration blocked by: ${stateList(status.blockedBy)}`);
      }
      return entry;
    });
}

const rowText = ({ start, end, certainty }: FestivalDate): string =>
  `${start === end ? start : `${start} to ${end}`} (${certainty})`;

/** The title of each source of a row. A `fixed` row needs no source. */
function sourceLines(corpus: Corpus, citations: Citation[] | undefined): string[] {
  if (citations === undefined || citations.length === 0) return ['source: (none)'];
  return citations.map(({ source, locator }) => {
    const record = corpus.byId.get(source)?.rec as { type: string; title?: string } | undefined;
    const title = record?.type === 'source' ? record.title : undefined;
    const place = locator === undefined ? '' : `, ${locator}`;
    return `source: ${title ?? '(no source record)'} (${source})${place}`;
  });
}

/** List 2: the rows of the changed festival records that the base does not have, and the reverse. */
function dateEntries(input: FestivalReportInput): Entry[] {
  const { corpus, changes, base, headFiles } = input;
  const out: { id: string; start: string; entry: Entry }[] = [];
  for (const change of changes) {
    if (change.rec.type !== 'festival' || !isChanged(change)) continue;
    const id = change.rec.id;
    const head = objects((change.rec as Json).dates) as unknown as FestivalDate[];
    const old = objects(change.base?.dates) as unknown as FestivalDate[];
    const missingIn = (rows: FestivalDate[]) => (row: FestivalDate) =>
      !rows.some((other) => isDeepStrictEqual(other, row));
    for (const row of head.filter(missingIn(old))) {
      out.push({
        id,
        start: row.start,
        entry: [`${id}: ${rowText(row)}, new or changed`, ...sourceLines(corpus, row.sources)],
      });
    }
    // A row that keeps its days and gets other citations is one row: "new or changed" has it.
    const kept = (row: FestivalDate) => head.some((other) => rowText(other) === rowText(row));
    for (const row of old.filter(missingIn(head))) {
      if (kept(row)) continue;
      out.push({ id, start: String(row.start), entry: [`${id}: ${rowText(row)}, removed`] });
    }
  }
  for (const [file, record] of base.records) {
    if (record.type !== 'festival' || headFiles.has(file)) continue;
    const id = String(record.id);
    out.push({ id, start: '', entry: [`${id}: the festival record was removed (${file})`] });
  }
  return out
    .sort((a, b) => compareIds(a.id, b.id) || compareIds(a.start, b.start))
    .map(({ entry }) => entry);
}

/**
 * The report, or undefined if the change touches no festival. A change touches a festival when it
 * adds, changes or removes a festival record, or when it changes a record that a festival of the
 * head names in `name`, `culture_note` or `greetings`: such a change can start or stop a decoration.
 */
export function buildFestivalReport(input: FestivalReportInput): FestivalReport | undefined {
  const { corpus, changes, base, headFiles } = input;
  const named = new Set(
    corpus.festivals.flatMap(({ rec }) => [rec.name, rec.culture_note, ...rec.greetings]),
  );
  const touched =
    changes.some(
      (change) => isChanged(change) && (change.rec.type === 'festival' || named.has(change.rec.id)),
    ) ||
    [...base.records].some(([file, record]) => record.type === 'festival' && !headFiles.has(file));
  if (!touched) return undefined;
  return { festivals: festivalEntries(corpus), dates: dateEntries(input) };
}

export function formatFestivalReport(report: FestivalReport): string {
  const out = [
    'Festival report',
    ...listLines('1. Festivals (kind, state in the pack, decoration)', report.festivals),
    ...listLines('2. Date rows changed', report.dates),
  ];
  // A field value cannot add a line or hide text.
  return out.map(escapeControl).join('\n');
}
