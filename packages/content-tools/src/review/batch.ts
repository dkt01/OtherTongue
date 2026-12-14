// Read a review batch file (content/review/*.md) into rows, and fill answer cells.
// Batch file rules: ADR-0008 section 10. The first cell of a row is the row ID.
// A header that contains the whole word "your" marks an answer column (rule 3).
import { portalColumns, REFUSED_CATEGORIES, splitChoices } from '../portal-tables.ts';

/** A piece of prose or a heading, copied from the batch file for the email. */
export interface Block {
  kind: 'h' | 'p' | 'li';
  /** Heading level (2 or more) when kind is `h`. */
  level?: number;
  /** Plain text. Bold marks become CAPS, other marks are removed (but see `ParseOptions`). */
  text: string;
}

export interface BatchRow {
  /** Row ID, for example `B2-01b` or `A7`. Internal: it does not go into the email body. */
  id: string;
  /** 1-based number among the open rows of the file, in file order. 0 if the row is answered. */
  number: number;
  /** True when every answer cell is empty. */
  open: boolean;
  /** Section heading above the table. */
  heading: string;
  /** 0-based index of the line in the file. */
  line: number;
  /** Index of the answer cell that a reply fills (the only answer column). */
  answerCell: number;
  cells: { header: string; text: string; kind: 'question' | 'guess' | 'other' }[];
  /** The choices of a row of a portal table (rule P3). Empty for any other row. */
  choices: string[];
  /** Headings and prose between the previous row and this row. */
  lead: Block[];
  /** The active headings, each with the prose right under it. For a part that starts at this row. */
  chain: Block[];
}

export interface Batch {
  title: string;
  /** Batch number from `**Batch:**` or from "batch N" in the title. */
  batchNo: string;
  /** Prose before the first heading. */
  intro: Block[];
  rows: BatchRow[];
  /** Table rows in an answer table that the tool cannot use (no row ID, or a wrong cell count). */
  skipped: { line: number; text: string }[];
  /** True for an audio batch (`**Batch:** A<n>`). The email tools do not support it. */
  audio: boolean;
  /** IDs of rows with a category that the review tools refuse (rule P2). */
  refused: string[];
  /** Headings of tables that have more than one answer column. Not supported. */
  multiAnswer: string[];
  lines: string[];
  eol: string;
}

const SPLIT = /(?<!\\)\|/;

export function splitRow(line: string): string[] | undefined {
  const t = line.trim();
  if (!t.startsWith('|') || !t.endsWith('|') || t.length < 2) return undefined;
  return t.slice(1, -1).split(SPLIT);
}

const clean = (s: string) => s.trim().replace(/\s+/g, ' ');

/**
 * Remove Markdown marks. With `caps`, bold text becomes CAPS (plain text has no bold). With
 * `marks`, the `**bold**` and `*italic*` marks stay: the portal shows them.
 */
export function stripMarkdown(s: string, mode: 'plain' | 'caps' | 'marks' = 'plain'): string {
  let out = clean(s).replace(/\\\|/g, '|');
  if (mode !== 'marks')
    out = out
      .replace(/\*\*([^*]+)\*\*/g, (_m, t: string) => (mode === 'caps' ? t.toUpperCase() : t))
      .replace(/\*([^*]+)\*/g, '$1');
  return out.replace(/`([^`]+)`/g, '$1').replace(/\[([^\]]+)\]\([^)]*\)/g, '$1');
}

function isSeparator(parts: string[]): boolean {
  return parts.every((p) => /^\s*:?-{2,}:?\s*$/.test(p));
}

function isAnswerHeader(h: string): boolean {
  return /\byour\b/i.test(h);
}

export interface ParseOptions {
  /** Keep the bold and italic marks in blocks and question cells (`review:set`). */
  keepMarks?: boolean;
}

export function parseBatch(source: string, { keepMarks = false }: ParseOptions = {}): Batch {
  const text = (s: string) => stripMarkdown(s, keepMarks ? 'marks' : 'caps');
  const eol = source.includes('\r\n') ? '\r\n' : '\n';
  const lines = source.split(/\r?\n/);
  const title = stripMarkdown((lines.find((l) => /^#\s/.test(l)) ?? '').replace(/^#\s*/, ''));
  const batchNo =
    /^\*\*Batch:\*\*\s*([^\s·]+)/m.exec(source)?.[1] ?? /\bbatch\s+(\d+)/i.exec(title)?.[1] ?? '';
  const audio = /^\*\*Batch:\*\*\s*A\d/m.test(source);
  const rows: BatchRow[] = [];
  const skipped: { line: number; text: string }[] = [];
  const multiAnswer: string[] = [];
  const refused: string[] = [];
  const intro: Block[] = [];
  let pending: Block[] = [];
  const stack: { block: Block; prose: Block[] }[] = [];
  let rowsUnderTop = false;
  let para: string[] = [];
  let heading = '';
  let header: string[] | undefined;
  let answerCols: number[] = [];
  let next = 1;

  const emit = (b: Block) => {
    if (stack.length === 0) {
      intro.push(b);
      return;
    }
    pending.push(b);
    if (!rowsUnderTop) (stack[stack.length - 1] as (typeof stack)[number]).prose.push(b);
  };
  const flush = () => {
    if (para.length > 0) emit({ kind: 'p', text: text(para.join(' ')) });
    para = [];
  };

  for (let i = 0; i < lines.length; i++) {
    const line = lines[i] as string;
    const h = /^(#{2,6})\s+(.*)$/.exec(line);
    if (h) {
      flush();
      heading = stripMarkdown(h[2] as string);
      header = undefined;
      const block: Block = {
        kind: 'h',
        level: (h[1] as string).length,
        text: text(h[2] as string),
      };
      while (stack.length > 0 && (stack[stack.length - 1]?.block.level ?? 0) >= (block.level ?? 0))
        stack.pop();
      stack.push({ block, prose: [] });
      pending.push(block);
      rowsUnderTop = false;
      continue;
    }
    const parts = splitRow(line);
    if (!parts) {
      header = undefined;
      const t = line.trim();
      if (t === '' || /^-{3,}$/.test(t) || /^#\s/.test(t)) flush();
      else if (/^[-*]\s+/.test(t)) {
        flush();
        emit({ kind: 'li', text: text(t.replace(/^[-*]\s+/, '')) });
      } else para.push(t);
      continue;
    }
    flush();
    if (!header) {
      const sep = splitRow(lines[i + 1] ?? '');
      if (sep && isSeparator(sep)) {
        header = parts.map(clean);
        answerCols = header.flatMap((x, c) => (isAnswerHeader(x) ? [c] : []));
        if (answerCols.length > 1) multiAnswer.push(heading);
        i++;
      }
      continue;
    }
    if (answerCols.length === 0) continue;
    const id = parts.length === header.length ? clean(parts[0] as string).replace(/[*`]/g, '') : '';
    if (!id || /\s/.test(id)) {
      skipped.push({ line: i + 1, text: line.trim() });
      continue;
    }
    const open = answerCols.every((c) => clean(parts[c] as string) === '');
    const portal = portalColumns(header);
    if (portal && REFUSED_CATEGORIES.includes(clean(parts[portal.category] as string)))
      refused.push(id);
    const cells = parts.flatMap((p, c) => {
      const cell = text(p);
      if (c === 0 || answerCols.includes(c) || cell === '') return [];
      // The category is for the portal. The choices are a list of their own.
      if (c === portal?.category || c === portal?.choices) return [];
      const hd = header?.[c] ?? '';
      const kind = /^(question|situation)$/i.test(hd)
        ? ('question' as const)
        : /guess|current value|understanding/i.test(hd)
          ? ('guess' as const)
          : ('other' as const);
      return [{ header: stripMarkdown(hd), text: cell, kind }];
    });
    rows.push({
      id,
      number: open ? next++ : 0,
      open,
      heading,
      line: i,
      answerCell: answerCols[0] as number,
      cells,
      // As in the cell: she copies a choice back, and rule P5 compares it with the cell. The
      // validator refuses Markdown marks here, so there is nothing to strip.
      choices: portal ? splitChoices(parts[portal.choices] as string) : [],
      lead: pending,
      chain: stack.flatMap((s) => [s.block, ...s.prose]),
    });
    pending = [];
    rowsUnderTop = true;
  }
  return { title, batchNo, intro, rows, skipped, audio, refused, multiAnswer, lines, eol };
}

/** Why the email tools cannot handle this batch, or undefined when they can. */
export function unsupportedReason(batch: Batch): string | undefined {
  if (batch.audio)
    return 'This is an audio batch (**Batch:** A<n>). The email tools handle text batches only.';
  if (batch.refused.length > 0)
    return `The review tools do not handle rows of the category audio or vulgar yet (rows ${batch.refused.join(', ')}).`;
  if (batch.multiAnswer.length > 0)
    return `A table has more than one answer column (under: ${batch.multiAnswer.join('; ')}). The review tools handle one answer column only.`;
  return undefined;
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
export function unifiedPatch(path: string, before: string[], after: string[], eol = '\n'): string {
  const cr = eol === '\r\n' ? '\r' : '';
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
      if (before[i] === after[i]) out.push(` ${before[i]}${cr}`);
      else out.push(`-${before[i]}${cr}`, `+${after[i]}${cr}`);
    }
  }
  return out.join('\n') + '\n';
}
