// Read a review batch file (content/review/*.md) into rows, and fill answer cells.
// Batch file rules: ADR-0008 section 10. The first cell of a row is the row ID.
// A header that contains the whole word "your" marks an answer column (rule 3).

export interface BatchRow {
  /** Row ID, for example `B2-01b` or `A7`. */
  id: string;
  /** 1-based number among the open rows of the file, in file order. 0 if the row is answered. */
  number: number;
  /** True when every answer cell is empty. */
  open: boolean;
  /** Section heading above the table. */
  heading: string;
  /** 0-based index of the line in the file. */
  line: number;
  /** Index of the answer cell that a reply fills (first answer column). */
  answerCell: number;
  cells: { header: string; text: string; kind: 'question' | 'guess' | 'other' }[];
}

export interface Batch {
  title: string;
  rows: BatchRow[];
  lines: string[];
  eol: string;
}

const SPLIT = /(?<!\\)\|/;

export function splitRow(line: string): string[] | undefined {
  const t = line.trim();
  if (!t.startsWith('|') || !t.endsWith('|') || t.length < 2) return undefined;
  const parts = t.slice(1, -1).split(SPLIT);
  return parts;
}

const clean = (s: string) => s.trim().replace(/\s+/g, ' ');

export function stripMarkdown(s: string): string {
  return clean(s)
    .replace(/\\\|/g, '|')
    .replace(/\*\*([^*]+)\*\*/g, '$1')
    .replace(/\*([^*]+)\*/g, '$1')
    .replace(/`([^`]+)`/g, '$1')
    .replace(/\[([^\]]+)\]\([^)]*\)/g, '$1');
}

function isSeparator(parts: string[]): boolean {
  return parts.every((p) => /^\s*:?-{2,}:?\s*$/.test(p));
}

function isAnswerHeader(h: string): boolean {
  return /\byour\b/i.test(h);
}

export function parseBatch(source: string): Batch {
  const eol = source.includes('\r\n') ? '\r\n' : '\n';
  const lines = source.split(/\r?\n/);
  const title = stripMarkdown((lines.find((l) => /^#\s/.test(l)) ?? '').replace(/^#\s*/, ''));
  const rows: BatchRow[] = [];
  let heading = '';
  let header: string[] | undefined;
  let answerCols: number[] = [];
  let next = 1;
  for (let i = 0; i < lines.length; i++) {
    const line = lines[i] as string;
    const h = /^#{2,6}\s+(.*)$/.exec(line);
    if (h) {
      heading = stripMarkdown(h[1] as string);
      header = undefined;
      continue;
    }
    const parts = splitRow(line);
    if (!parts) {
      header = undefined;
      continue;
    }
    if (!header) {
      const sep = splitRow(lines[i + 1] ?? '');
      if (sep && isSeparator(sep)) {
        header = parts.map(clean);
        answerCols = header.flatMap((x, c) => (isAnswerHeader(x) ? [c] : []));
        i++;
      }
      continue;
    }
    if (answerCols.length === 0 || parts.length !== header.length) continue;
    const id = clean(parts[0] as string).replace(/[*`]/g, '');
    if (!id || /\s/.test(id)) continue;
    const open = answerCols.every((c) => clean(parts[c] as string) === '');
    const cells = parts.flatMap((p, c) => {
      const text = stripMarkdown(p);
      if (c === 0 || answerCols.includes(c) || text === '') return [];
      const hd = header?.[c] ?? '';
      const kind = /^(question|situation)$/i.test(hd)
        ? ('question' as const)
        : /guess|current value|understanding/i.test(hd)
          ? ('guess' as const)
          : ('other' as const);
      return [{ header: stripMarkdown(hd), text, kind }];
    });
    rows.push({
      id,
      number: open ? next++ : 0,
      open,
      heading,
      line: i,
      answerCell: answerCols[0] as number,
      cells,
    });
  }
  return { title, rows, lines, eol };
}

/** Return new file lines with the answer cell of each row ID filled. Only open rows change. */
export function fillAnswers(batch: Batch, answers: Map<string, string>): string[] {
  const out = [...batch.lines];
  for (const row of batch.rows) {
    const a = answers.get(row.id);
    if (a === undefined || !row.open) continue;
    const parts = splitRow(batch.lines[row.line] as string) as string[];
    parts[row.answerCell] = ` ${a.replace(/\|/g, '\\|')} `;
    out[row.line] = `|${parts.join('|')}|`;
  }
  return out;
}

/** Unified diff of two line arrays of the same length. */
export function unifiedPatch(path: string, before: string[], after: string[]): string {
  const changed = before.flatMap((l, i) => (l === after[i] ? [] : [i]));
  if (changed.length === 0) return '';
  const ctx = 3;
  const hunks: [number, number][] = [];
  for (const c of changed) {
    const last = hunks[hunks.length - 1];
    if (last && c - ctx * 2 <= last[1]) last[1] = c;
    else hunks.push([c, c]);
  }
  const out = [`--- a/${path}`, `+++ b/${path}`];
  for (const [a, b] of hunks) {
    const start = Math.max(0, a - ctx);
    const end = Math.min(before.length - 1, b + ctx);
    out.push(`@@ -${start + 1},${end - start + 1} +${start + 1},${end - start + 1} @@`);
    for (let i = start; i <= end; i++) {
      if (before[i] === after[i]) out.push(` ${before[i]}`);
      else out.push(`-${before[i]}`, `+${after[i]}`);
    }
  }
  return out.join('\n') + '\n';
}
