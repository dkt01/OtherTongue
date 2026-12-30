/** The logic of the recall quiz item: the typed answer and what the feedback says about it. */
import { aksharas, hasTelugu, normalizeTelugu, type AksharaDiff } from '@othertongue/lang-te/text';
import type { AnswerResult } from '../lesson/types';

export const RECALL_HINT = 'English letters, or your phone’s Telugu keyboard.';

/** The typed text of the draft of a recall step. */
export function typedText(draft: readonly unknown[] | undefined): string {
  return typeof draft?.[0] === 'string' ? draft[0] : '';
}

/** The language of a typed text: Telugu script, or Telugu in English letters. */
export function typedLang(text: string): 'te' | 'te-Latn' {
  return hasTelugu(text) ? 'te' : 'te-Latn';
}

/**
 * True for a key press that must not check the answer: Enter that ends an input method composition,
 * or a held key. Some browsers report the composition only as key code 229.
 */
export function blocksSubmit(
  event: Pick<KeyboardEvent, 'key' | 'isComposing' | 'keyCode' | 'repeat'>,
): boolean {
  return event.key === 'Enter' && (event.isComposing || event.keyCode === 229 || event.repeat);
}

/** What the feedback says about a correct answer that is not the main form. */
export type Accepted =
  /** Another listed spelling of the word (romanization.md section 4.5). */
  | { kind: 'spelling'; main: string; others: string[] }
  /** A short or colloquial form, or another word that the step accepts. */
  | { kind: 'answer'; main: string | null }
  | null;

export function acceptedNote(result: AnswerResult, typed: string): Accepted {
  if (result.kind !== 'variant') return null;
  const [main, ...others] = result.otherForms ?? [];
  if (result.alternate) return { kind: 'answer', main: main ?? null };
  if (main !== undefined) return { kind: 'spelling', main, others };
  // A Telugu answer with an accepted spelling. A match of the main romanization needs no note.
  return hasTelugu(typed) ? { kind: 'answer', main: null } : null;
}

/** The akshara differences of a Telugu answer. Empty for an answer in English letters. */
export function diffOf(result: AnswerResult): AksharaDiff[] {
  if (result.kind !== 'near' && result.kind !== 'wrong') return [];
  // The engine keeps `diff` as it got it from `compareAnswer`.
  return result.diff as AksharaDiff[];
}

export interface Segment {
  text: string;
  mark: 'same' | 'wrong' | 'extra' | 'missing';
}

/**
 * The typed answer by akshara, with each difference marked (keyboard.md 6.3, rule 7). A missing
 * akshara shows the expected one at its place.
 */
export function diffSegments(typed: string, diff: readonly AksharaDiff[]): Segment[] {
  const parts = aksharas(normalizeTelugu(typed));
  const out: Segment[] = [];
  let t = 0; // typed aksharas used
  let e = 0; // expected aksharas used
  let d = 0; // differences used
  while (t < parts.length || d < diff.length) {
    const next = diff[d];
    if (next?.op === 'missing' && next.index === e + 1) {
      out.push({ text: next.expected, mark: 'missing' });
      e += 1;
      d += 1;
    } else if (next?.op === 'extra' && next.index === t + 1) {
      out.push({ text: next.typed, mark: 'extra' });
      t += 1;
      d += 1;
    } else if (next?.op === 'wrong' && next.index === e + 1) {
      out.push({ text: next.typed, mark: 'wrong' });
      t += 1;
      e += 1;
      d += 1;
    } else {
      const text = parts[t];
      if (text === undefined) break;
      out.push({ text, mark: 'same' });
      t += 1;
      e += 1;
    }
  }
  return out;
}
