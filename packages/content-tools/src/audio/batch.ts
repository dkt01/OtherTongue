type Verdict = 'approve' | 'reject' | 'withdraw';
export interface AudioRow {
  id: string;
  master: string;
  rendition: string;
  repeat: string;
  choices: string;
  correct: number | null;
  natural: number | null;
  wrong: boolean | null;
  verdict: Verdict | null;
  turned: boolean;
  group: string;
}

const norm = (cell: string) => cell.trim().toLowerCase().replace(/\.$/, '');
const score = (cell: string): number | null => {
  if (cell === '-') return null;
  if (!/^[1-5]$/.test(cell)) throw new Error(`Invalid score: ${cell}`);
  return Number(cell);
};

/** Parse the frozen header and answer cells of an audio review batch. */
export function parseBatch(
  text: string,
  groupOfMaster: (master: string) => string,
): {
  reviewer: string;
  rows: AudioRow[];
  records: AudioRow[];
} {
  const header =
    /^\*\*Batch:\*\* A\d+\s*\r?\n\s*\*\*Reviewer:\*\* (\S+)\s*\r?\n\s*\*\*Bars:\*\* correct=([1-5]) natural=([1-5])\s*\r?\n\s*\*\*Pair floor:\*\* (\d+)\s*\r?\n\s*\*\*Noise:\*\* (\d+)\/(\d+)\s*$/m.exec(
      text,
    );
  if (!header) throw new Error('Invalid audio batch header');
  const [, reviewer = '', correctBar = '', naturalBar = '', floor = '', p = '', q = ''] = header;
  if (+floor < 1 || +floor > 99 || +p < 1 || +q < +p || +q > 99)
    throw new Error('Invalid batch thresholds');
  const lines = text.split(/\r?\n/);
  const heading =
    'row|master sha-256|rendition sha-256|repeat of|choices|your score: correct sounds|your score: natural|your answer: wrong sound|your verdict';
  const tableIndex = lines.findIndex(
    (line) =>
      line
        .trim()
        .replace(/^\||\|$/g, '')
        .split('|')
        .map(norm)
        .join('|') === heading,
  );
  if (tableIndex < 0 || !/^\s*\|?[\s:|-]+\|?\s*$/.test(lines[tableIndex + 1] ?? ''))
    throw new Error('Invalid audio table header');
  const table: string[] = [];
  for (const line of lines.slice(tableIndex + 2)) {
    if (!line.trim().startsWith('|')) break;
    if (!/^\s*\|\s*A\d+-\d{3}\s*\|/i.test(line)) throw new Error('Invalid audio row ID');
    table.push(line);
  }
  const rows: AudioRow[] = table.map((line) => {
    const cells = line
      .trim()
      .replace(/^\||\|$/g, '')
      .split('|')
      .map(norm);
    if (cells.length !== 9) throw new Error('Invalid audio batch row');
    const [
      rawId = '',
      master = '',
      rendition = '',
      rawRepeat = '',
      choices = '',
      c = '',
      n = '',
      w = '',
      v = '',
    ] = cells;
    const id = rawId.toUpperCase();
    const repeat = rawRepeat.toUpperCase();
    if (
      !/^[a-f0-9]{64}$/.test(master) ||
      !/^[a-f0-9]{64}$/.test(rendition) ||
      !['approve / reject', 'approve / withdraw', 'pick / reject'].includes(choices)
    )
      throw new Error(`Invalid row ${id}`);
    const answers = [c, n, w, v];
    if (answers.every((x) => x === '') || answers.every((x) => x === '-')) {
      return {
        id,
        master,
        rendition,
        repeat,
        choices,
        correct: null,
        natural: null,
        wrong: null,
        verdict: null,
        turned: false,
        group: groupOfMaster(master),
      };
    }
    const [positive, negative] = choices.split(' / ');
    if (v !== positive && v !== negative) throw new Error(`Invalid verdict in ${id}`);
    const correct = score(c);
    const natural = score(n);
    if (!['yes', 'no', '-'].includes(w)) throw new Error(`Invalid wrong sound in ${id}`);
    const wrong = w === '-' ? null : w === 'yes';
    if (v === positive && (correct === null || natural === null || wrong === null))
      throw new Error(`Incomplete approval in ${id}`);
    const turned = v === positive && (correct! < +correctBar || natural! < +naturalBar || wrong);
    const verdict = (v === positive ? (turned ? negative : 'approve') : negative) as Verdict;
    return {
      id,
      master,
      rendition,
      repeat,
      choices,
      correct,
      natural,
      wrong,
      verdict,
      turned: Boolean(turned),
      group: groupOfMaster(master),
    };
  });
  if (!rows.length || new Set(rows.map((r) => r.id)).size !== rows.length)
    throw new Error('No rows or duplicate row IDs');
  const open = table.filter((line) =>
    line
      .trim()
      .replace(/^\||\|$/g, '')
      .split('|')
      .slice(5)
      .every((cell) => !cell.trim()),
  ).length;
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
  if (rows.some((r) => r.choices !== 'approve / withdraw') && pairs.length < +floor)
    throw new Error('Pair floor not met');
  const disagreement = (a: AudioRow, b: AudioRow) =>
    !a.verdict ||
    !b.verdict ||
    a.verdict !== b.verdict ||
    (a.correct !== null && b.correct !== null && Math.abs(a.correct - b.correct) > 1) ||
    (a.natural !== null && b.natural !== null && Math.abs(a.natural - b.natural) > 1);
  const noisy =
    pairs.length > 0 &&
    +q * pairs.filter(([a, b]) => disagreement(a, b)).length >= +p * pairs.length;
  const invalidGroups = new Set(
    rows
      .filter((r) => r.choices === 'pick / reject' && r.verdict === 'approve')
      .filter((r, _, all) => all.filter((x) => x.group === r.group).length > 1)
      .map((r) => r.group),
  );
  const records = rows.filter((row) => {
    if (!row.verdict || (row.verdict === 'approve' && (noisy || invalidGroups.has(row.group))))
      return false;
    if (!row.repeat) return true;
    const other = byId.get(row.repeat)!;
    const negative = (r: AudioRow) => r.verdict === 'reject' || r.verdict === 'withdraw';
    if (negative(row)) return !negative(other) || row.id < other.id;
    return other.verdict === 'approve' && row.id < other.id;
  });
  return { reviewer, rows, records };
}
