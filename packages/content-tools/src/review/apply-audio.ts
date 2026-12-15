// Plan the answer cells of an audio batch file from a closed audio set of a portal export
// (docs/specs/review-portal.md section 13; ADR-0019 sections 5 and 6). One write fills all four
// answer cells of every row, so any doubt about the set writes nothing. Pure: the command
// (apply-cli.ts) reads git and the files.
import { parseBatch, splitBatch, type SplitBatch } from '../audio/batch.ts';
import { splitRow } from './batch.ts';

export interface AudioAnswer {
  row_id: string;
  /** The number that the reviewer saw: "Clip N". */
  position: number;
  reviewer: string;
  kind: 'audio' | 'not_sure' | 'skipped';
  verdict: 'approve' | 'not_approve' | null;
  correct_sounds: number | null;
  natural: number | null;
  wrong_sound: boolean | null;
  fork: boolean;
}

export interface AudioExportSet {
  batch: string;
  /** `A<n>`. */
  batch_number: string;
  language: string;
  source: { path: string; sha256: string; commit: string };
  /** The close mark: the UTC time of `review set close`. */
  closed_at: string;
  answers: AudioAnswer[];
  comments: [];
}

export interface AudioCheck {
  rowId: string;
  text: string;
}

export interface AudioPlan {
  reviewer: string;
  /** Row ID to the four answer cells, for every row, or empty when nothing is written. */
  fills: Map<string, string[]>;
  /** Why nothing is written for this batch. */
  blocked?: string;
  check: AudioCheck[];
  /** Rows with no answer in the export. Each gets `-` in all four cells. */
  noAnswer: string[];
  before: string[];
  after: string[];
  eol: string;
}

const FIRST_ANSWER_CELL = 5;
const SKIPPED = ['-', '-', '-', '-'];
const yesNo = (wrong: boolean) => (wrong ? 'yes' : 'no');

/** The record date: the local date of the close, `YYYY-MM-DD` (factory.md rule 11). */
export function localDate(utc: string): string {
  const d = new Date(utc);
  const two = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${two(d.getMonth() + 1)}-${two(d.getDate())}`;
}

/** What must not change after the set was made: the header lines and the question cells. */
const frozen = (split: SplitBatch) =>
  JSON.stringify([split.headers, split.rows.map((r) => r.slice(0, FIRST_ANSWER_CELL))]);

/** The four cells of one row: correct sounds, natural, wrong sound, verdict. */
function answerCells(answer: AudioAnswer | undefined, choices: string): string[] {
  // A forked approve is not written. A forked "no" is written, because it must not be lost.
  if (!answer || answer.kind !== 'audio' || (answer.fork && answer.verdict === 'approve'))
    return SKIPPED;
  const [positive = '', negative = ''] = choices.split(' / ');
  return [
    String(answer.correct_sounds ?? '-'),
    String(answer.natural ?? '-'),
    answer.wrong_sound === null ? '-' : yesNo(answer.wrong_sound),
    answer.verdict === 'approve' ? positive : negative,
  ];
}

function forkNote(answer: AudioAnswer): string {
  const fork = 'the answers of two devices or tabs differ (fork).';
  if (answer.kind !== 'audio')
    return `${fork} The latest one is ${answer.kind}: "-" in each cell. Ask the reviewer if an earlier one was "not approve".`;
  return answer.verdict === 'approve'
    ? `${fork} The latest one is approve: not written, "-" in each cell.`
    : `${fork} The latest one is not approve: written.`;
}

/** Why the answers of the set cannot go into this file, or undefined when they can. */
function mismatch(set: AudioExportSet, ids: Set<string>, reviewer: string): string | undefined {
  const seen = new Set<string>();
  for (const a of set.answers) {
    if (a.reviewer !== reviewer)
      return `the export has an answer of ${a.reviewer}, but the Reviewer line of the file is ${reviewer}`;
    if (!ids.has(a.row_id)) return `there is no row ${a.row_id} in the batch file`;
    if (seen.has(a.row_id)) return `the export has more than one answer for row ${a.row_id}`;
    seen.add(a.row_id);
  }
  return undefined;
}

/**
 * Plan one audio set. `current` is the batch file now. `base` is the batch file of the set (at
 * `source.commit`), or null when the tool cannot read it. `groupOfMaster` gives the text group of
 * the entry of a master.
 */
export function planAudioSet(
  set: AudioExportSet,
  current: string,
  base: string | null,
  groupOfMaster: (master: string) => string,
): AudioPlan | { refusal: string } {
  const split = splitBatch(current);
  const eol = current.includes('\r\n') ? '\r\n' : '\n';
  const plan: AudioPlan = {
    reviewer: split.headers.find((h) => h.label === 'Reviewer')?.value ?? '',
    fills: new Map(),
    check: [],
    noAnswer: [],
    before: split.lines,
    after: split.lines,
    eol,
  };
  const blocked = (reason: string): AudioPlan => ({ ...plan, blocked: reason });

  // Before the parser: it refuses a file with only some cells filled.
  if (split.rows.some((r) => r.slice(FIRST_ANSWER_CELL).some((c) => c !== '')))
    return blocked('the batch file already has a filled cell');
  let parsed;
  try {
    parsed = parseBatch(current, groupOfMaster);
  } catch (e) {
    return { refusal: `${set.source.path}: ${(e as Error).message}` };
  }
  if (parsed.batch !== set.batch_number)
    return {
      refusal: `the export is for batch ${set.batch_number}, but the **Batch:** line of ${set.source.path} is ${parsed.batch}`,
    };
  if (base === null) return blocked('the tool cannot read the batch file of the set');
  if (frozen(splitBatch(base)) !== frozen(split))
    return blocked('the header or the rows of the batch file changed after the set was made');
  const problem = mismatch(set, new Set(parsed.rows.map((r) => r.id)), parsed.reviewer);
  if (problem !== undefined) return blocked(problem);

  const answers = new Map(set.answers.map((a) => [a.row_id, a]));
  const after = [...split.lines];
  /** Text group to the rows of the group whose approve meets the bars. */
  const approved = new Map<string, string[]>();
  for (const row of parsed.rows) {
    const answer = answers.get(row.id);
    const cells = answerCells(answer, row.choices);
    plan.fills.set(row.id, cells);
    if (!answer) plan.noAnswer.push(row.id);
    else if (answer.fork)
      plan.check.push({
        rowId: row.id,
        text: `clip ${answer.position}: ${forkNote(answer)}`,
      });
    const line = after.findIndex((l) => splitRow(l)?.[0]?.trim().toUpperCase() === row.id);
    const parts = splitRow(after[line] ?? '');
    if (!parts) return { refusal: `${set.source.path}: row ${row.id} must end with "|"` };
    parts.splice(FIRST_ANSWER_CELL, cells.length, ...cells.map((c) => ` ${c} `));
    after[line] = `|${parts.join('|')}|`;
  }
  // The filled file must pass the parser that --record and the validator use.
  let filled;
  try {
    filled = parseBatch(after.join(eol), groupOfMaster);
  } catch (e) {
    return { refusal: `${set.source.path}: the filled file is not valid: ${(e as Error).message}` };
  }
  for (const row of filled.rows)
    if (row.choices === 'pick / reject' && row.verdict === 'approve')
      approved.set(row.group, [...(approved.get(row.group) ?? []), row.id]);
  for (const ids of approved.values())
    if (ids.length > 1)
      for (const rowId of ids)
        plan.check.push({
          rowId,
          text: `two or more approves in one group (${ids.join(', ')}): they give no approve record`,
        });
  plan.after = after;
  return plan;
}
