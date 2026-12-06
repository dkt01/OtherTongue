// Read a pasted reply and propose answers for the open rows of a batch.
import type { Batch } from './batch.ts';

export interface ReplyResult {
  /** Row ID -> proposed answer cell text. */
  answers: Map<string, string>;
  /** Row ID -> the number or ID she wrote, for the report. */
  noAnswer: string[];
  unknown: { ref: string; answer: string }[];
  alreadyAnswered: string[];
  duplicates: string[];
  unreadable: { line: number; text: string }[];
  quotedIgnored: number;
}

export function normalizeAnswer(raw: string): string {
  const a = raw.trim().replace(/\s+/g, ' ');
  const low = a.toLowerCase().replace(/[.!\s]+$/, '');
  if (/^(ok|okay|yes|yeah|yep|y|correct|right|true|sare|avunu|అవును|సరే|సరి)$/i.test(low)) {
    return /^(yes|yeah|yep|y|avunu|అవును)$/i.test(low) ? 'yes' : 'correct';
  }
  if (/^(no|nope|n)$/i.test(low)) return 'no';
  if (/^(skip|skipped|pass|-)$/i.test(low)) return 'skipped';
  if (/^(not sure|unsure|no idea|don'?t know|dont know|idk|\?+)$/i.test(low)) return 'not sure';
  return a;
}

// "3: yes", "3) yes", "3. yes", "3 - yes", "3 yes", "#3: yes", "Q3: yes", "B2-01b: yes", "4-6: ok"
const LINE =
  /^(?:q|#)?\s*([A-Za-z]{1,3}\d*-?\d+[a-z]?|\d+(?:\s*(?:-|to)\s*\d+)?)\s*(?:[:=)]|\.(?=\s|$)|\s-\s|\s)\s*(.*)$/i;

export function parseReply(batch: Batch, reply: string): ReplyResult {
  const open = batch.rows.filter((r) => r.open);
  const byNumber = new Map(open.map((r) => [String(r.number), r]));
  const byId = new Map(batch.rows.map((r) => [r.id.toLowerCase(), r]));
  const res: ReplyResult = {
    answers: new Map(),
    noAnswer: [],
    unknown: [],
    alreadyAnswered: [],
    duplicates: [],
    unreadable: [],
    quotedIgnored: 0,
  };
  const lines = reply.replace(/^\uFEFF/, '').split(/\r?\n/);
  for (let n = 0; n < lines.length; n++) {
    const original = lines[n] as string;
    if (/^--\s*$/.test(original)) break;
    const quoted = /^\s*>/.test(original);
    const text = original.replace(/^(?:\s*>)+/, '').trim();
    if (text === '') continue;
    if (/\(row [^)]+\)/.test(text)) {
      if (quoted) res.quotedIgnored++;
      else res.unreadable.push({ line: n + 1, text: original.trim() });
      continue;
    }
    if (/^on .+wrote:?$/i.test(text) || /^(from|sent|to|subject|date):/i.test(text)) {
      if (quoted) res.quotedIgnored++;
      continue;
    }
    const m = LINE.exec(text);
    const answerText = m ? (m[2] as string).trim() : '';
    if (!m || answerText === '' || /^\[?row\b/i.test(answerText)) {
      if (quoted) res.quotedIgnored++;
      else res.unreadable.push({ line: n + 1, text: original.trim() });
      continue;
    }
    const ref = (m[1] as string).replace(/\s+/g, '');
    const answer = normalizeAnswer(answerText);
    const range = /^(\d+)(?:-|to)(\d+)$/i.exec(ref);
    let refs = [ref];
    if (range) {
      const a = Number(range[1]);
      const b = Number(range[2]);
      if (b >= a && b - a < 200) refs = Array.from({ length: b - a + 1 }, (_, k) => String(a + k));
    }
    for (const r of refs) {
      const row = /^\d+$/.test(r) ? byNumber.get(r) : byId.get(r.toLowerCase());
      if (!row) {
        // A number of an answered row, or a number out of range, or an ID that is not in the file.
        res.unknown.push({ ref: r, answer });
        continue;
      }
      if (!row.open) {
        res.alreadyAnswered.push(row.id);
        continue;
      }
      if (res.answers.has(row.id)) res.duplicates.push(row.id);
      res.answers.set(row.id, answer);
    }
  }
  res.noAnswer = open.filter((r) => !res.answers.has(r.id)).map((r) => r.id);
  return res;
}
