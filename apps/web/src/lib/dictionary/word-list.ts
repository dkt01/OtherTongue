/**
 * The order and the letter groups of the word list (spec sections 16.1 and 16.2). Pure: no clock, no
 * database, no settings and no locale.
 */
import { fold } from './fold';
import type { Lexeme } from './search';

/** What the list reads of a lexeme. */
export type Listed = Pick<Lexeme, 'id' | 'script' | 'romanization_casual' | 'part_of_speech'> & {
  forms?: readonly { id: string }[];
};

export interface LetterGroup<T> {
  /** `A` to `Z`, or `Other`. */
  letter: string;
  words: { word: T; learned: boolean }[];
}

export interface WordList<T> {
  /** In the order of the list. A letter with no word has no group. */
  groups: LetterGroup<T>[];
  /** The number of words in the groups. */
  count: number;
  /** A digit entry is learned: the empty state has another message (section 16.4). */
  learnedDigit: boolean;
}

const digitsOnly = /^\p{Nd}+$/u;
const cmp = (a: string, b: string) => (a < b ? -1 : a > b ? 1 : 0);

export function wordList<T extends Listed>(
  words: Iterable<T>,
  learnedIds: ReadonlySet<string>,
  onlyLearned: boolean,
): WordList<T> {
  const rows: { word: T; learned: boolean; text: string }[] = [];
  let learnedDigit = false;
  for (const word of words) {
    if (word.part_of_speech === 'akshara') continue;
    // A card for a form counts for its lexeme (section 8, rule 2). `hasLearnedWord` in data.ts has
    // the same rule. A module that both import goes into the screens chunk, and the dictionary module
    // then counts that chunk against its budget.
    const learned =
      learnedIds.has(word.id) || !!word.forms?.some((form) => learnedIds.has(form.id));
    if (digitsOnly.test(word.script)) {
      learnedDigit ||= learned;
      continue;
    }
    if (onlyLearned && !learned) continue;
    rows.push({ word, learned, text: fold(word.romanization_casual[0] ?? '') });
  }
  // An empty sort text goes last. Then the sort text, then the ID, both in code unit order.
  rows.sort(
    (a, b) => Number(!a.text) - Number(!b.text) || cmp(a.text, b.text) || cmp(a.word.id, b.word.id),
  );
  const groups: LetterGroup<T>[] = [];
  for (const { word, learned, text } of rows) {
    const letter = text ? text.charAt(0).toUpperCase() : 'Other';
    let group = groups.at(-1);
    if (group?.letter !== letter) {
      group = { letter, words: [] };
      groups.push(group);
    }
    group.words.push({ word, learned });
  }
  return { groups, count: rows.length, learnedDigit };
}
