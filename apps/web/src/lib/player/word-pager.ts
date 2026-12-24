/**
 * The words of a "New words" step, one on each screen (docs/design-standard, chapter 7, "Word
 * card" and "Step dots"). The engine has one step for all the words. Only the step screen knows
 * which word shows, so the browser history and the saved events do not change. Pure, as session.ts
 * is.
 */
import type { RomanizationDisplay } from '../lesson/types';
import type { ItemView } from './items';

/**
 * The word that shows when the screen comes to a step: the first word. After a move back from a
 * later step, it is the last word, so that "Back" goes through the screens in their order.
 * `from` is the step that the screen showed before, or `null` for none.
 */
export function entryWord(from: number | null, to: number, count: number): number {
  return from !== null && to < from ? Math.max(0, count - 1) : 0;
}

/** A button goes to another word of the step, or to another step. */
export type Move = 'word' | 'step';

export interface WordMoves {
  /** "Back": to the word before, or to the step before. `null`: the screen has no "Back". */
  back: Move | null;
  /** On an earlier step, the button before the main button: "Next word" or "Next step". */
  next: Move | null;
  /** The main button: "Next word", or what it does on each other step. */
  main: Move;
}

/**
 * What the buttons of the action bar do on a "New words" step. `word` is the word on the screen,
 * of `count`. The step is step `view`, and the lesson reached step `position`.
 *
 * On the current step, the main button is "Next word" until the last word. Then it leaves the
 * step. On an earlier step, the main button always returns to the current step, so "Next word" is
 * the button before it.
 */
export function wordMoves({
  word,
  count,
  view,
  position,
}: {
  word: number;
  count: number;
  view: number;
  position: number;
}): WordMoves {
  const last = word >= count - 1;
  const back = word > 0 ? 'word' : view > 0 ? 'step' : null;
  if (view < position) {
    return { back, next: !last ? 'word' : view + 1 < position ? 'step' : null, main: 'step' };
  }
  return { back, next: null, main: last ? 'step' : 'word' };
}

/** The words beside the step dots, for example "Word 2 of 3". */
export function wordPlace(word: number, count: number): string {
  return `Word ${word + 1} of ${count}`;
}

export type DotState = 'done' | 'now' | 'todo';

/** One dot for each word of the step. */
export function dotStates(word: number, count: number): DotState[] {
  return Array.from({ length: count }, (_, i) => (i < word ? 'done' : i === word ? 'now' : 'todo'));
}

/** True if a word card shows the romanization with no press on "Show romanization". */
export function showsRomanization(display: RomanizationDisplay, helper: boolean): boolean {
  return helper && display === 'show';
}

/** "English" hides the meaning of a word, not the name of a letter ("long a"). */
export function showsMeaning(item: Pick<ItemView, 'akshara'>, helper: boolean): boolean {
  return helper || item.akshara;
}

/** One part of the status line. `lang` is the language of the text, if it is not English. */
export interface Said {
  text: string;
  lang?: string;
}

export interface WordStatus {
  /** "Word 2 of 3". */
  place: string;
  /** The word, then the helpers that the card shows. A comma is between the parts. */
  parts: Said[];
}

/**
 * What the status line says after "Next word" or "Back", for example "Word 2 of 3: అవును, avunu,
 * yes". The line has the romanization and the meaning only when the new card shows them. `names`
 * are the letter names of the word, when that setting is on.
 */
export function wordStatus(
  word: number,
  count: number,
  item: Pick<ItemView, 'script' | 'romanization' | 'meaning' | 'akshara'>,
  shown: { names?: string | null; romanization: boolean; meaning: boolean },
): WordStatus {
  const parts: Said[] = [{ text: item.script, lang: 'te' }];
  if (shown.names) parts.push({ text: shown.names });
  if (shown.romanization) parts.push({ text: item.romanization, lang: 'te-Latn' });
  if (shown.meaning && item.meaning) parts.push({ text: item.meaning });
  return { place: wordPlace(word, count), parts };
}

/** The button that the learner pressed to change the word. */
export type WordButton = 'back' | 'next' | 'main';

/**
 * Where the focus is after the word changed:
 * - `stay`: on the button that the learner pressed.
 * - `first`: on the first button of the action bar. The learner pressed "Back", and the new word
 *   is the first word of the first step. That screen has no "Back".
 * - `main`: on the main button. "Next word" went away on the last word of an earlier step.
 * - `word`: on the new word.
 *
 * While the bars are pinned, the word and the buttons are in view together, so the focus stays in
 * the action bar. When no bar is pinned, the action bar is after the content. A large word card
 * and the bar then do not fit in one screen, so the focus moves to the new word, and the browser
 * brings the word into view. `now` is the result of `wordMoves` for the new word: it says which
 * buttons the screen has after the change.
 */
export function focusAfterMove(
  pinned: boolean,
  pressed: WordButton,
  now: WordMoves,
): 'stay' | 'first' | 'main' | 'word' {
  if (!pinned) return 'word';
  if (pressed === 'back' && !now.back) return 'first';
  if (pressed === 'next' && !now.next) return 'main';
  return 'stay';
}

/**
 * After a word move with pinned bars, the step screen watches the pinned layout for this number
 * of animation frames. layout/pinned.ts measures the new buttons one frame after the browser
 * lays them out, so the press can end the pinned layout in the second frame. The other frames
 * are a margin. A later end of the pinned layout has another cause, for example a turn of the
 * phone, and must not move the focus.
 */
export const UNPIN_WATCH_FRAMES = 4;
