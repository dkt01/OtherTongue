/**
 * The logic of the matching quiz item (design option C, screens 11 and 12). A "tile" is one side of
 * one pair on the screen. The learner picks a right tile for each left tile, then checks them all.
 * The draft holds one `{ left, right }` attempt for each left tile that has a pick.
 */
import type { MatchingAttempt, MatchingQuiz, StepState } from '../lesson/types';
import { facetText } from './choices';
import type { ItemView } from './items';
import { NOUN } from './messages';
import type { AnswerValue } from './session';

export type MatchingState = Extract<StepState, { kind: 'matching' }>;

function attempts(draft: readonly AnswerValue[]): MatchingAttempt[] {
  return draft.filter((value) => typeof value !== 'string');
}

/** The right ref that the learner picked for this left ref. */
export function pickedFor(draft: readonly AnswerValue[], left: string): string | undefined {
  return attempts(draft).find((attempt) => attempt.left === left)?.right;
}

/** A new draft with this pick, in the order of the rows. An empty `right` takes the pick away. */
export function pick(
  rows: readonly string[],
  draft: readonly AnswerValue[],
  left: string,
  right: string,
): MatchingAttempt[] {
  return rows.flatMap((row) => {
    const chosen = row === left ? right : pickedFor(draft, row);
    return chosen ? [{ left: row, right: chosen }] : [];
  });
}

export function allPicked(step: MatchingState, draft: readonly AnswerValue[]): boolean {
  return step.left.every((ref) => pickedFor(draft, ref) !== undefined);
}

/**
 * The attempts in the order for the engine: the wrong ones first. The engine takes no attempt on a
 * right tile that is already matched. Two rows can have the same pick, so the other order would
 * lose a wrong answer.
 */
export function inSendOrder(draft: readonly AnswerValue[]): MatchingAttempt[] {
  const all = attempts(draft);
  return [...all.filter((a) => a.left !== a.right), ...all.filter((a) => a.left === a.right)];
}

/**
 * True if the draft uses an audio tile that the learner has not listened to. An audio-only tile
 * cannot be picked before that. A written tile needs no listening (ADR-0010 section 5, rule 12).
 */
export function usesUnheardTile(
  quiz: MatchingQuiz,
  draft: readonly AnswerValue[],
  played: readonly string[],
): boolean {
  const side = quiz.left === 'audio' ? 'left' : quiz.right === 'audio' ? 'right' : null;
  return !!side && attempts(draft).some((attempt) => !played.includes(attempt[side]));
}

/** The words for the two sides, for example "meaning" and "word", or "sound" and "letter". */
export function sideNouns(quiz: MatchingQuiz, items: readonly ItemView[]) {
  const letters = items.every((item) => item.akshara);
  const noun = (facet: MatchingQuiz['left']) =>
    facet === 'script' && letters ? 'letter' : NOUN[facet];
  return { left: noun(quiz.left), right: noun(quiz.right) };
}

/** The task text under the heading, for example "Choose the meaning for each word." */
export function instruction(quiz: MatchingQuiz, items: readonly ItemView[]): string {
  const { left, right } = sideNouns(quiz, items);
  return `Choose the ${right} for each ${left}.`;
}

/** A piece of a sentence, with its language if it is Telugu. */
export interface Part {
  text: string;
  lang?: string;
}

/**
 * The sentence that gives one right pair after the result, for example "అక్క (akka) is “older
 * sister”." `sound` is the number of the audio tile of this pair, if the step has audio. `names`
 * are the letter names of the word. They go inside the parentheses of the romanization, or after the script when there is no
 * other word target.
 */
export function answerSentence(
  quiz: MatchingQuiz,
  item: ItemView,
  sound?: number,
  names: string | null = null,
): Part[] {
  const script: Part = { text: item.script, lang: 'te' };
  const romanization: Part = { text: item.romanization, lang: 'te-Latn' };
  // The names go inside the parentheses of the romanization: "(akka, letters: a, k, k, a)".
  const spelled: Part[] = names ? [{ text: ', letters: ' }, { text: names, lang: 'en' }] : [];
  const word = [script, { text: ' (' }, romanization, ...spelled, { text: ')' }];
  const sides = [quiz.left, quiz.right];
  const meaning = sides.includes('gloss') ? `“${facetText(item, 'gloss').text}”` : '';
  if (sides.includes('audio')) {
    return [{ text: `Sound ${sound} is ` }, ...word, { text: meaning ? `, ${meaning}.` : '.' }];
  }
  if (meaning) return [...word, { text: ` is ${meaning}.` }];
  // Script and romanization: the names follow the script, "అక్క (letters: a, k, k, a) is akka."
  const named: Part[] = names
    ? [{ text: ' (letters: ' }, { text: names, lang: 'en' }, { text: ')' }]
    : [];
  return [script, ...named, { text: ' is ' }, romanization, { text: '.' }];
}
