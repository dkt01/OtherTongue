type Verdict = 'approve' | 'reject' | 'withdraw';
export interface AudioRow {
  id: string;
  master: string;
  rendition: string;
  repeat: string;
  choices: string;
  /** All answer cells empty, all `-`, or a verdict (ADR-0009 section 3, rule 10, "Row states"). */
  state: 'open' | 'skipped' | 'answered';
  correct: number | null;
  natural: number | null;
  wrong: boolean | null;
  verdict: Verdict | null;
  turned: boolean;
  group: string;
}

export interface AudioBatch {
  /** The `**Batch:**` value, `A<n>`. */
  batch: string;
  reviewer: string;
  /** The approval bars of the header. Every rule reads them from here, never from a constant. */
  bars: { correct: number; natural: number };
  rows: AudioRow[];
  /** The rows that give a review record (section 6, rule 8). */
  records: AudioRow[];
}

/** The text of an audio batch file, split into its parts, with no checks. */
export interface SplitBatch {
  /** The header lines before the first table, in file order. */
  headers: { label: string; value: string }[];
  /** The line number of the table header, or -1. */
  tableIndex: number;
  /** The cells of every line of the file that starts with an audio row ID. */
  rows: string[][];
  lines: string[];
}

const HEADER_LABELS = ['Batch', 'Reviewer', 'Bars', 'Pair floor', 'Noise'];
const HEADING =
  'row|master sha-256|rendition sha-256|repeat of|choices|your score: correct sounds|your score: natural|your answer: wrong sound|your verdict';
const ROW_LINE = /^\s*\|\s*A\d+-\d{3}\s*\|/i;

const collapse = (cell: string) => cell.trim().replace(/\s+/g, ' ');
const norm = (cell: string) => collapse(cell).toLowerCase().replace(/\.$/, '');
const cellsOf = (line: string) =>
  line
    .trim()
    .replace(/^\||\|$/g, '')
    .split('|')
    .map(collapse);
const score = (cell: string): number | null => {
  if (cell === '-') return null;
  if (!/^[1-5]$/.test(cell)) throw new Error(`Invalid score: ${cell}`);
  return Number(cell);
};

export function splitBatch(text: string): SplitBatch {
  const lines = text.split(/\r?\n/);
  const firstTable = lines.findIndex((line) => line.trimStart().startsWith('|'));
  const headers = lines.slice(0, firstTable < 0 ? lines.length : firstTable).flatMap((line) => {
    const m = /^\*\*(Batch|Reviewer|Bars|Pair floor|Noise):\*\*(.*)$/.exec(line.trim());
    return m ? [{ label: m[1]!, value: m[2]!.trim() }] : [];
  });
  const tableIndex = lines.findIndex((line) => cellsOf(line).map(norm).join('|') === HEADING);
  const rows = lines.filter((line) => ROW_LINE.test(line)).map(cellsOf);
  return { headers, tableIndex, rows, lines };
}

function parseHeader(split: SplitBatch) {
  const labels = split.headers.map((h) => h.label);
  if (labels.join() !== HEADER_LABELS.join())
    throw new Error(
      `Invalid audio batch header: the lines ${HEADER_LABELS.map((l) => `**${l}:**`).join(', ')} must come before the first table, once each, in this order`,
    );
  const [batch = '', reviewer = '', bars = '', floor = '', noise = ''] = split.headers.map(
    (h) => h.value,
  );
  const bar = /^correct=([1-5]) natural=([1-5])$/.exec(bars);
  const threshold = /^(\d{1,2})\/(\d{1,2})$/.exec(noise);
  if (!/^A\d+$/.test(batch) || !/^\S+$/.test(reviewer) || !bar || !threshold)
    throw new Error('Invalid audio batch header');
  const [p, q] = [Number(threshold[1]), Number(threshold[2])];
  if (!/^\d{1,2}$/.test(floor) || +floor < 1 || p < 1 || q < p)
    throw new Error('Invalid batch thresholds');
  return {
    batch,
    reviewer,
    bars: { correct: Number(bar[1]), natural: Number(bar[2]) },
    floor: Number(floor),
    p,
    q,
  };
}

/** Text group to its approved rows, for each group with two or more of them: no approve record. */
export function multiApproveGroups(rows: AudioRow[]): Map<string, string[]> {
  const approved = new Map<string, string[]>();
  for (const row of rows)
    if (row.choices === 'pick / reject' && row.verdict === 'approve')
      approved.set(row.group, [...(approved.get(row.group) ?? []), row.id]);
  return new Map([...approved].filter(([, ids]) => ids.length > 1));
}

/** Parse the frozen header and answer cells of an audio review batch. */
export function parseBatch(text: string, groupOfMaster: (master: string) => string): AudioBatch {
  const split = splitBatch(text);
  const { batch, reviewer, bars, floor, p, q } = parseHeader(split);
  const { lines, tableIndex } = split;
  if (tableIndex < 0 || !/^\s*\|?[\s:|-]+\|?\s*$/.test(lines[tableIndex + 1] ?? ''))
    throw new Error('Invalid audio table header');
  const table: string[] = [];
  for (const line of lines.slice(tableIndex + 2)) {
    if (!line.trim().startsWith('|')) break;
    if (!ROW_LINE.test(line)) throw new Error('Invalid audio row ID');
    table.push(line);
  }
  if (table.length !== split.rows.length) throw new Error('Audio rows outside the audio table');
  const rows: AudioRow[] = table.map((line) => {
    const raw = cellsOf(line);
    if (raw.length !== 9) throw new Error('Invalid audio batch row');
    const [rawId = '', master = '', rendition = '', rawRepeat = '', choices = ''] = raw.map(norm);
    const id = rawId.toUpperCase();
    const repeat = rawRepeat.toUpperCase();
    if (
      !/^[a-f0-9]{64}$/.test(master) ||
      !/^[a-f0-9]{64}$/.test(rendition) ||
      !['approve / reject', 'approve / withdraw', 'pick / reject'].includes(choices)
    )
      throw new Error(`Invalid row ${id}`);
    const base = { id, master, rendition, repeat, choices, group: groupOfMaster(master) };
    const empty = { correct: null, natural: null, wrong: null, verdict: null, turned: false };
    // Open means that the cells hold only spaces (ADR-0008 batch file rule 3).
    if (raw.slice(5).every((x) => x === '')) return { ...base, ...empty, state: 'open' };
    const [c = '', n = '', w = '', v = ''] = raw.slice(5).map(norm);
    if ([c, n, w, v].every((x) => x === '-')) return { ...base, ...empty, state: 'skipped' };
    const [positive, negative] = choices.split(' / ');
    if (v !== positive && v !== negative) throw new Error(`Invalid verdict in ${id}`);
    const correct = score(c);
    const natural = score(n);
    if (!['yes', 'no', '-'].includes(w)) throw new Error(`Invalid wrong sound in ${id}`);
    const wrong = w === '-' ? null : w === 'yes';
    if (v === positive && (correct === null || natural === null || wrong === null))
      throw new Error(`Incomplete approval in ${id}`);
    const turned = v === positive && (correct! < bars.correct || natural! < bars.natural || wrong!);
    const verdict = (v === positive ? (turned ? negative : 'approve') : negative) as Verdict;
    return {
      ...base,
      state: 'answered',
      correct,
      natural,
      wrong,
      verdict,
      turned: Boolean(turned),
    };
  });
  if (!rows.length || new Set(rows.map((r) => r.id)).size !== rows.length)
    throw new Error('No rows or duplicate row IDs');
  const open = rows.filter((row) => row.state === 'open').length;
  if (open !== 0 && open !== rows.length)
    throw new Error('A batch cannot mix open and answered rows');
  const byId = new Map(rows.map((row) => [row.id, row]));
  const pairs: [AudioRow, AudioRow][] = [];
  const masters = new Map<string, AudioRow[]>();
  for (const row of rows) masters.set(row.master, [...(masters.get(row.master) ?? []), row]);
  for (const same of masters.values()) {
    if (same.length > 2 || (same.length === 2 && (!same[0]!.repeat || !same[1]!.repeat)))
      throw new Error(`Duplicate master: ${same[0]!.master}`);
  }
  for (const row of rows.filter((r) => r.repeat)) {
    const other = byId.get(row.repeat);
    if (
      !other ||
      row.choices === 'pick / reject' ||
      other.repeat !== row.id ||
      other.master !== row.master ||
      other.rendition !== row.rendition ||
      other.choices !== row.choices ||
      other.id === row.id
    )
      throw new Error(`Invalid repeat pair ${row.id}`);
    if (row.id < other.id) pairs.push([row, other]);
  }
  if (rows.some((r) => r.choices !== 'approve / withdraw') && pairs.length < floor)
    throw new Error('Pair floor not met');
  const disagreement = (a: AudioRow, b: AudioRow) =>
    !a.verdict ||
    !b.verdict ||
    a.verdict !== b.verdict ||
    (a.correct !== null && b.correct !== null && Math.abs(a.correct - b.correct) > 1) ||
    (a.natural !== null && b.natural !== null && Math.abs(a.natural - b.natural) > 1);
  const noisy =
    pairs.length > 0 && q * pairs.filter(([a, b]) => disagreement(a, b)).length >= p * pairs.length;
  const invalidGroups = multiApproveGroups(rows);
  const records = rows.filter((row) => {
    if (!row.verdict || (row.verdict === 'approve' && (noisy || invalidGroups.has(row.group))))
      return false;
    if (!row.repeat) return true;
    const other = byId.get(row.repeat)!;
    const negative = (r: AudioRow) => r.verdict === 'reject' || r.verdict === 'withdraw';
    if (negative(row)) return !negative(other) || row.id < other.id;
    return other.verdict === 'approve' && row.id < other.id;
  });
  return { batch, reviewer, bars, rows, records };
}
