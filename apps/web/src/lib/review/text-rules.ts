/**
 * The input limits of a free text and a comment (docs/specs/review-portal.md section 7, rules 1
 * to 4 and 6). The client checks them before it makes an answer or a comment (section 8, rule 8),
 * as `apps/api/src/review/text.rs` does after it.
 */

export const MAX_TEXT_CHARS = 1000;

export type TextProblem = 'noAnswer' | 'tooLong' | 'characters';

export type CheckedText = { ok: true; text: string } | { ok: false; problem: TextProblem };

/** The reason to show at the field. */
export const TEXT_PROBLEMS: Record<TextProblem, string> = {
  noAnswer: 'Write your text here. A question mark, a dash or “not sure” alone does not count.',
  tooLong: `Use at most ${MAX_TEXT_CHARS.toLocaleString('en-US')} characters.`,
  characters: 'The text has a hidden character. Delete the text and type it again.',
};

// The characters of rule 3, and half of a surrogate pair (`\p{Cs}`), which is no character.
// ZWNJ (U+200C) and ZWJ (U+200D) are allowed.
const REFUSED =
  // eslint-disable-next-line no-control-regex -- the rule names the control characters
  /[\u0000-\u001f\u007f-\u009f\u00ad\u061c\u200b\u200e\u200f\u2028-\u202e\u2060-\u2064\u2066-\u2069\ufeff\u{e0000}-\u{e007f}\p{Cs}]/u;

const ENDS = /^\p{White_Space}+|\p{White_Space}+$/gu;
const trim = (text: string) => text.replace(ENDS, '');

const NO_ANSWERS = new Set(['', 'not sure', 'unknown', 'skipped', '?', '-']);

/** Rule 4: false for a way to give no answer. ZWNJ and ZWJ do not count. */
function isAnswer(text: string): boolean {
  const spaced = trim(text.replace(/[\u200c\u200d]/g, '')).replace(/\p{White_Space}+/gu, ' ');
  return !NO_ANSWERS.has(trim(spaced.toLowerCase().replace(/\.$/, '')));
}

/** The text as the client sends it, or why it must not be sent. */
export function checkText(typed: string): CheckedText {
  // Rule 6: a line break becomes a space.
  const text = trim(typed.replace(/\r\n|\r|\n/g, ' ').normalize('NFC'));
  if ([...text].length > MAX_TEXT_CHARS) return { ok: false, problem: 'tooLong' };
  if (REFUSED.test(text)) return { ok: false, problem: 'characters' };
  return isAnswer(text) ? { ok: true, text } : { ok: false, problem: 'noAnswer' };
}
