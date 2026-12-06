// Render the open rows of a batch as plain-text emails (and a small HTML copy).
// Plain text comes first: phone mail apps open HTML attachments badly.
import type { Batch, BatchRow } from './batch.ts';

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

const TELUGU = /[\u0C00-\u0C7F]/;

export function rowMinutes(row: BatchRow): number {
  const words = row.cells.reduce((n, c) => n + c.text.split(/\s+/).length, 0);
  return 0.5 + words / 40;
}

function rowLines(row: BatchRow): string[] {
  const out: string[] = [];
  for (const c of row.cells) {
    const label =
      c.kind === 'question' ? '' : c.kind === 'guess' ? 'Our guess (we may be wrong)' : c.header;
    if (!label) out.push(c.text);
    else if (TELUGU.test(c.text)) out.push(`${label}:`, `   ${c.text}`);
    else out.push(`${label}: ${c.text}`);
  }
  return out;
}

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

const esc = (s: string) =>
  s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

function htmlText(s: string): string {
  return esc(s).replace(
    /[\u0C00-\u0C7F](?:[\u0C00-\u0C7F]|\u200C|\u200D| (?=[\u0C00-\u0C7F]))*/g,
    (m) => `<span lang="te">${m}</span>`,
  );
}

export function renderEmails(batch: Batch, maxMinutes = 30): Email[] {
  const open = batch.rows.filter((r) => r.open);
  const groups = splitByTime(open, maxMinutes);
  const title = batch.title || 'Telugu review';
  return groups.map((rows, i) => {
    const part = i + 1;
    const parts = groups.length;
    const minutes = Math.max(1, Math.round(rows.reduce((n, r) => n + rowMinutes(r), 0)));
    const subject = `${title} - part ${part} of ${parts} (about ${minutes} minutes)`;
    const first = (rows[0] as BatchRow).number;
    const last = (rows[rows.length - 1] as BatchRow).number;
    const intro = [
      'Hello,',
      '',
      `This is part ${part} of ${parts}. It has ${rows.length} short questions (numbers ${first} to ${last}). It takes about ${minutes} minutes.`,
      'Everyday spoken Telugu is what we want. If people say it differently from the textbook, tell us what people say.',
      '',
      'HOW TO ANSWER',
      'Press Reply. Write the number, a colon, then your answer. One answer on each line. For example:',
      '   3: yes',
      '   4: no, it is కొడుకు',
      '   5: not sure',
      '   6: skip',
      'Telugu script is fine. You can answer in English letters too. You can answer the questions in any order.',
    ];
    if (parts > 1) intro.push(`The numbers continue in the other parts. Each part is separate.`);
    const textBody: string[] = [...intro, '', '----------------------------------------'];
    const htmlBody: string[] = [
      ...intro.map((l) => (l === '' ? '' : `<p>${htmlText(l)}</p>`)).filter(Boolean),
      '<hr>',
    ];
    let heading: string | undefined;
    for (const r of rows) {
      const lines = rowLines(r);
      if (r.heading !== heading) {
        heading = r.heading;
        if (heading) {
          textBody.push('', `== ${heading} ==`);
          htmlBody.push(`<h2>${htmlText(heading)}</h2>`);
        }
      }
      textBody.push('', `${r.number}. (row ${r.id})`, ...lines);
      htmlBody.push(
        `<p><b>${r.number}.</b> (row ${esc(r.id)})<br>${lines.map(htmlText).join('<br>')}</p>`,
      );
    }
    textBody.push(
      '',
      '----------------------------------------',
      'Thank you. When you finish, press Reply and send your answers.',
      '',
    );
    htmlBody.push('<hr>', '<p>Thank you. When you finish, press Reply and send your answers.</p>');
    const html = `<!doctype html>
<html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><title>${esc(subject)}</title></head>
<body style="margin:0;padding:12px;max-width:40em;font:18px/1.5 sans-serif;color:#111;background:#fff">
<h1 style="font-size:20px">${esc(subject)}</h1>
${htmlBody.join('\n')}
</body></html>
`;
    return {
      part,
      parts,
      subject,
      minutes,
      text: `Subject: ${subject}\n\n${textBody.join('\n')}`,
      html,
      first,
      last,
    };
  });
}
