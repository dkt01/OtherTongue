// Read a pasted reply and propose answers for the open rows of a batch.
// Numbers are looked up in the map that review:email wrote. They are never counted again.
import type { Batch } from './batch.ts';
import type { ReviewMap } from './map.ts';

export interface ReplyResult {
  /** Row ID -> proposed answer cell text (her words, only `skip` becomes `skipped`). */
  answers: Map<string, string>;
  /** IDs of mapped rows in the parts she answered that are still open and have no answer. */
  noAnswer: string[];
  /** Numbers or IDs that match no row of the map or the file. */
  unknown: { ref: string; answer: string }[];
  /** IDs of rows that already have an answer in the file. Not changed. */
  alreadyAnswered: string[];
  duplicates: string[];
  unreadable: { line: number; text: string }[];
  /** Answers that a person should read twice. */
  check: { id: string; answer: string; reason: string }[];
  quotedIgnored: number;
  /** Parts of the map that her numbers belong to. */
  parts: number[];
}

const TELUGU_DIGITS = /[\u0C66-\u0C6F]/g;
const asciiDigits = (s: string) =>
  s.replace(TELUGU_DIGITS, (c) => String(c.charCodeAt(0) - 0x0c66));

/** Only `skip` becomes `skipped`. Every other word is copied as she wrote it. */
export function normalizeAnswer(raw: string): string {
  const a = raw.trim();
  return /^skip(?:ped)?[.!\s]*$/i.test(a) ? 'skipped' : a;
}

const UNSURE =
  /\b(?:not sure|unsure|no idea|don['’‘`]?t know|dont know|idk|do not know)\b|\?\s*$|తెలియదు|తెలీదు/i;
const PLAIN_YES = /^(?:yes|yeah|yep|y|ok|okay|correct|right|sure|avunu|sare|అవును|సరే|సరి)[.!\s]*$/i;
const OR_QUESTION = /\b(?:or)\b|\sలేదా\s/i;

const NUM = '[0-9\\u0C66-\\u0C6F]+';
const REF = `[A-Za-z]{1,3}[0-9]*-?[0-9]+[a-z]?|${NUM}(?:\\s*(?:-|to)\\s*${NUM})?`;
// "3: yes", "3) yes", "3. yes", "3 - yes", "#3: yes", "Q3: yes", "B2-01c: yes", "4-6: ok".
// A bare space after the number is not enough ("5 minutes was not enough" is not an answer).
const LINE = new RegExp(
  `^(?:q|#)?\\s*(${REF})\\s*(?:[:\\uFF1A)]|\\.(?=\\s|$)|\\s[-\\u2013]\\s)\\s*(.*)$`,
  'i',
);

const isReplyHeader = (text: string, next: string) =>
  (/^on\b/i.test(text) && /wrote:?\s*$/i.test(`${text} ${next}`)) ||
  /^-{2,}\s*(?:original|forwarded) message/i.test(text) ||
  /^_{5,}$/.test(text) ||
  /^from:\s/i.test(text);

interface Entry {
  line: number;
  ref: string;
  answer: string;
  wrapped: boolean;
}

export function parseReply(batch: Batch, reply: string, map: ReviewMap): ReplyResult {
  const byId = new Map(batch.rows.map((r) => [r.id.toLowerCase(), r]));
  const partOf = (n: number) => map.parts.find((p) => n >= p.first && n <= p.last)?.part;
  const res: ReplyResult = {
    answers: new Map(),
    noAnswer: [],
    unknown: [],
    alreadyAnswered: [],
    duplicates: [],
    unreadable: [],
    check: [],
    quotedIgnored: 0,
    parts: [],
  };
  const lines = reply
    .normalize('NFC')
    .replace(/^\uFEFF/, '')
    .split(/\r?\n/);
  const entries: Entry[] = [];
  let prev: Entry | undefined;
  for (let n = 0; n < lines.length; n++) {
    const original = lines[n] as string;
    const text = original.trim();
    if (/^--\s*$/.test(original) || isReplyHeader(text, (lines[n + 1] ?? '').trim())) break;
    if (/^\s*>/.test(original)) {
      // Quoted text is never an answer. It is the old email or old answers.
      res.quotedIgnored++;
      prev = undefined;
      continue;
    }
    if (text === '') {
      prev = undefined;
      continue;
    }
    const m = LINE.exec(text);
    const answerText = m ? (m[2] as string).trim() : '';
    if (m && answerText !== '') {
      prev = {
        line: n + 1,
        ref: (m[1] as string).replace(/\s+/g, ''),
        answer: answerText,
        wrapped: false,
      };
      entries.push(prev);
    } else if (prev) {
      // A wrapped answer: the next line is part of it.
      prev.answer += ` ${text}`;
      prev.wrapped = true;
    } else {
      res.unreadable.push({ line: n + 1, text });
    }
  }

  const touched = new Set<number>();
  for (const e of entries) {
    const ref = asciiDigits(e.ref);
    const answer = normalizeAnswer(e.answer);
    const range = /^(\d+)(?:-|to)(\d+)$/i.exec(ref);
    let refs = [ref];
    if (range) {
      const a = Number(range[1]);
      const b = Number(range[2]);
      if (b >= a && b - a < 200) refs = Array.from({ length: b - a + 1 }, (_, k) => String(a + k));
    }
    for (const r of refs) {
      let id: string | undefined;
      if (/^\d+$/.test(r)) {
        id = map.rows[String(Number(r))];
        const p = partOf(Number(r));
        if (p !== undefined && id !== undefined) touched.add(p);
      } else id = byId.get(r.toLowerCase())?.id;
      const row = id === undefined ? undefined : byId.get(id.toLowerCase());
      if (!row) {
        res.unknown.push({ ref: r, answer });
        continue;
      }
      if (!row.open) {
        res.alreadyAnswered.push(row.id);
        continue;
      }
      if (res.answers.has(row.id)) res.duplicates.push(row.id);
      res.answers.set(row.id, answer);
      const question = row.cells
        .filter((c) => c.kind === 'question')
        .map((c) => c.text)
        .join(' ');
      if (UNSURE.test(answer)) res.check.push({ id: row.id, answer, reason: 'she may be unsure' });
      else if (PLAIN_YES.test(answer) && OR_QUESTION.test(question))
        res.check.push({
          id: row.id,
          answer,
          reason: 'a plain yes or ok to a question with "or" (which one?)',
        });
      if (e.wrapped)
        res.check.push({ id: row.id, answer, reason: 'the answer spans several lines' });
    }
  }
  res.parts = [...touched].sort((a, b) => a - b);
  const scope = res.parts.length > 0 ? new Set(res.parts) : undefined;
  for (const [num, id] of Object.entries(map.rows)) {
    const row = byId.get(id.toLowerCase());
    const p = partOf(Number(num));
    if (!row || !row.open || res.answers.has(row.id)) continue;
    if (scope && p !== undefined && !scope.has(p)) continue;
    res.noAnswer.push(row.id);
  }
  return res;
}
