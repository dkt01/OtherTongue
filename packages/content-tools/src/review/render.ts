// Render the open rows of a batch as plain-text emails (and a small HTML copy).
// Plain text comes first: phone mail apps open HTML attachments badly.
// The email has no row IDs. The map file (map.ts) holds them.
import type { Batch, BatchRow, Block } from './batch.ts';

export interface Email {
  part: number;
  parts: number;
  subject: string;
  minutes: number;
  text: string;
  html: string;
  first: number;
  last: number;
}

type Item =
  Block | { kind: 'row'; n: number; lines: string[]; choices: string[] } | { kind: 'rule' };

export const TELUGU = /[\u0C00-\u0C7F]/;

export function rowMinutes(row: BatchRow): number {
  const texts = [...row.cells.map((c) => c.text), ...row.choices];
  const words = texts.reduce((n, t) => n + t.split(/\s+/).length, 0);
  return 0.5 + words / 40;
}

/** The lines of one row. A cell with no question label gets its column name. */
function rowLines(row: BatchRow): string[] {
  const out: string[] = [];
  for (const c of row.cells) {
    const label =
      c.kind === 'question'
        ? ''
        : c.kind === 'guess' && !/current value/i.test(c.header)
          ? 'Our guess (we may be wrong)'
          : c.header;
    if (!label) out.push(c.text);
    else if (TELUGU.test(c.text)) out.push(`${label}:`, `   ${c.text}`);
    else out.push(`${label}: ${c.text}`);
  }
  return out;
}

/** "(1)", not "1.": review:parse reads "1." at the start of a line as the answer to question 1. */
function choiceLines(choices: string[]): string[] {
  return choices.map((c, i) => `(${i + 1}) ${c}`);
}

const hasNoChoice = (rows: BatchRow[]) =>
  rows.some((r) => r.choices.some((c) => c.toLowerCase() === 'no'));

export function splitByTime(rows: BatchRow[], maxMinutes: number): BatchRow[][] {
  const groups: BatchRow[][] = [];
  let cur: BatchRow[] = [];
  let t = 0;
  for (const r of rows) {
    const m = rowMinutes(r);
    if (cur.length > 0 && t + m > maxMinutes) {
      groups.push(cur);
      cur = [];
      t = 0;
    }
    cur.push(r);
    t += m;
  }
  if (cur.length > 0) groups.push(cur);
  return groups;
}

export const esc = (s: string) =>
  s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

export const TE_STYLE =
  "font-family:'Noto Sans Telugu','Nirmala UI','Gautami',sans-serif;font-size:1.2em;line-height:1.6";

function htmlText(s: string): string {
  return esc(s).replace(
    /[\u0C00-\u0C7F](?:[\u0C00-\u0C7F]|\u200C|\u200D| (?=[\u0C00-\u0C7F]))*/g,
    (m) => `<span lang="te" style="${TE_STYLE}">${m}</span>`,
  );
}

/** Numbers for the examples. They are above the number of every open row of the batch, so a quoted copy cannot match a row. */
function exampleNumbers(total: number): number[] {
  const base = Math.max(90, total + 1);
  return [base, base + 1, base + 2, base + 3];
}

/** What to write for a row with choices. Only for a part that has such a row. */
function choicesHowTo(rows: BatchRow[], total: number): Item[] {
  if (rows.every((r) => r.choices.length === 0)) return [];
  const [a, b] = exampleNumbers(total) as [number, number, number, number];
  const out: Item[] = [
    {
      kind: 'p',
      text: 'Some questions have numbered choices. Write the words of your choice, not its number. You can copy them from the list.',
    },
    { kind: 'p', text: 'If no choice fits, write a line like this example.' },
    { kind: 'li', text: `${a}: other: I say something else` },
  ];
  if (hasNoChoice(rows))
    out.push(
      { kind: 'p', text: 'If you answer no and give a reason, write a line like this example.' },
      { kind: 'li', text: `${b}: no: we say కొడుకు` },
    );
  return out;
}

function howToAnswer(rows: BatchRow[], total: number): Item[] {
  const [a, b, c, d] = exampleNumbers(total) as [number, number, number, number];
  // A row with the choice "no" takes "no: <reason>" only (rule P5), so the example shows that form.
  const no = hasNoChoice(rows) ? 'no:' : 'no,';
  return [
    { kind: 'h', level: 1, text: 'HOW TO ANSWER' },
    {
      kind: 'p',
      text: 'Press Reply. Write the number of the question, a colon, then your answer. Put one answer on each line. These numbers are only examples:',
    },
    { kind: 'li', text: `${a}: yes` },
    { kind: 'li', text: `${b}: ${no} it is కొడుకు` },
    { kind: 'li', text: `${c}: not sure` },
    { kind: 'li', text: `${d}: skip` },
    {
      kind: 'p',
      text: 'Telugu script is fine. You can answer in English letters too. You can answer the questions in any order. You can leave the old text below your answer.',
    },
  ];
}

// The email has its own how-to. Italic marks are lost in plain text, so the italics note is dropped.
const SKIP_INTRO = /^(?:HOW TO ANSWER|DATE|BATCH):|\bitalics\b/;

function partItems(
  batch: Batch,
  rows: BatchRow[],
  part: { part: number; parts: number; minutes: number; total: number },
) {
  const { parts, minutes, total } = part;
  const first = (rows[0] as BatchRow).number;
  const last = (rows[rows.length - 1] as BatchRow).number;
  const items: Item[] = [
    { kind: 'p', text: 'Hello,' },
    {
      kind: 'p',
      text: `This is part ${part.part} of ${parts}. It has ${rows.length} short questions (numbers ${first} to ${last}). It takes about ${minutes} minutes.`,
    },
  ];
  if (parts > 1)
    items.push({
      kind: 'p',
      text: 'The numbers continue in the other parts. Each part is separate.',
    });
  items.push(...howToAnswer(rows, total), ...choicesHowTo(rows, total));
  const intro = batch.intro.filter((b) => !SKIP_INTRO.test(b.text));
  if (part.part > 1 && intro.some((b) => /\bpart [A-D]\b/i.test(b.text)))
    items.push({
      kind: 'p',
      text: 'The letters A, B, C and D below are the sections of the whole batch, not the parts of the emails. You may have answered some sections in an earlier email.',
    });
  items.push(...intro);
  items.push({ kind: 'rule' });
  const seen = new Set<Block>();
  rows.forEach((r, i) => {
    // The first row of a part gets the active headings and their prose too.
    const blocks = i === 0 ? [...r.chain, ...r.lead] : r.lead;
    for (const b of blocks)
      if (!seen.has(b)) {
        seen.add(b);
        items.push(b);
      }
    items.push({ kind: 'row', n: r.number, lines: rowLines(r), choices: r.choices });
  });
  return items;
}

const CLOSING = 'Thank you. When you finish, press Reply and send your answers.';

function toText(items: Item[]): string {
  const out: string[] = [];
  for (const it of items) {
    if (it.kind === 'rule') out.push('', '-'.repeat(40));
    else if (it.kind === 'h') out.push('', it.level === 1 ? it.text : `== ${it.text} ==`);
    else if (it.kind === 'p') out.push('', it.text);
    else if (it.kind === 'li') out.push(`- ${it.text}`);
    else if (it.kind === 'row') {
      out.push('', `Question ${it.n}`, ...it.lines);
      if (it.choices.length > 0)
        out.push('Choices:', ...choiceLines(it.choices).map((c) => `   ${c}`));
    }
  }
  return out.join('\n');
}

function htmlRow(row: Extract<Item, { kind: 'row' }>): string[] {
  const lines = row.choices.length > 0 ? [...row.lines, 'Choices:'] : row.lines;
  const head = `<p><b>Question ${row.n}</b><br>${lines.map(htmlText).join('<br>')}</p>`;
  if (row.choices.length === 0) return [head];
  // The numbers are in the text, so the list has no markers of its own.
  return [
    head,
    '<ul style="list-style:none;padding-left:1em">',
    ...choiceLines(row.choices).map((c) => `<li>${htmlText(c)}</li>`),
    '</ul>',
  ];
}

function toHtml(items: Item[]): string {
  const out: string[] = [];
  let inList = false;
  for (const it of items) {
    const isLi = it.kind === 'li';
    if (inList && !isLi) {
      out.push('</ul>');
      inList = false;
    }
    if (it.kind === 'rule') out.push('<hr>');
    else if (it.kind === 'h') out.push(`<h2>${htmlText(it.text)}</h2>`);
    else if (it.kind === 'p') out.push(`<p>${htmlText(it.text)}</p>`);
    else if (it.kind === 'li') {
      if (!inList) out.push('<ul>');
      inList = true;
      out.push(`<li>${htmlText(it.text)}</li>`);
    } else if (it.kind === 'row') out.push(...htmlRow(it));
  }
  if (inList) out.push('</ul>');
  return out.join('\n');
}

export function subjectFor(batch: Batch, part: number, parts: number): string {
  const no = batch.batchNo ? `, batch ${batch.batchNo}` : '';
  return `Telugu review${no}, part ${part} of ${parts}`;
}

export function renderEmails(batch: Batch, maxMinutes = 30): Email[] {
  const open = batch.rows.filter((r) => r.open);
  const groups = splitByTime(open, maxMinutes);
  return groups.map((rows, i) => {
    const part = i + 1;
    const parts = groups.length;
    const minutes = Math.max(1, Math.round(rows.reduce((n, r) => n + rowMinutes(r), 0)));
    const subject = subjectFor(batch, part, parts);
    const items = partItems(batch, rows, { part, parts, minutes, total: open.length });
    items.push({ kind: 'rule' }, { kind: 'p', text: CLOSING });
    const html = `<!doctype html>
<html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><title>${esc(subject)}</title></head>
<body style="margin:0;padding:12px;max-width:40em;font:18px/1.5 sans-serif;color:#111;background:#fff;-webkit-text-size-adjust:100%;text-size-adjust:100%">
<h1 style="font-size:20px">${esc(subject)}</h1>
${toHtml(items)}
</body></html>
`;
    return {
      part,
      parts,
      subject,
      minutes,
      text: `Subject: ${subject}\n${toText(items)}\n`.normalize('NFC'),
      html: html.normalize('NFC'),
      first: (rows[0] as BatchRow).number,
      last: (rows[rows.length - 1] as BatchRow).number,
    };
  });
}
