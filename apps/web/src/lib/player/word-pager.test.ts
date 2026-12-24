// The words of a "New words" step, one on each screen: which word shows, what the buttons do, what
// the status line says and where the focus goes.
import { describe, expect, it } from 'vitest';

import {
  dotStates,
  entryWord,
  focusAfterMove,
  showsMeaning,
  showsRomanization,
  wordMoves,
  wordPlace,
  wordStatus,
} from './word-pager';

const word = { script: 'అక్క', romanization: 'akka', meaning: 'older sister', akshara: false };
const letter = { script: 'ఆ', romanization: 'aa', meaning: 'long a', akshara: true };

describe('entryWord', () => {
  it('starts at the first word on a new screen and after a move forward', () => {
    expect(entryWord(null, 0, 3)).toBe(0);
    expect(entryWord(0, 1, 3)).toBe(0);
    expect(entryWord(2, 2, 3)).toBe(0);
  });

  it('shows the last word after a move back from a later step', () => {
    expect(entryWord(1, 0, 3)).toBe(2);
    expect(entryWord(4, 1, 5)).toBe(4);
  });

  it('gives 0 for a step with one word or with no word', () => {
    expect(entryWord(1, 0, 1)).toBe(0);
    expect(entryWord(1, 0, 0)).toBe(0);
  });
});

describe('wordMoves on the current step', () => {
  const at = (word: number, view = 0) => wordMoves({ word, count: 3, view, position: view });

  it('has "Next word" as its main button until the last word', () => {
    expect(at(0).main).toBe('word');
    expect(at(1).main).toBe('word');
    expect(at(2).main).toBe('step');
  });

  it('has no "Back" on the first word of the first step', () => {
    expect(at(0).back).toBeNull();
  });

  it('goes back to the word before, and from the first word to the step before', () => {
    expect(at(1).back).toBe('word');
    expect(at(2).back).toBe('word');
    expect(at(0, 4).back).toBe('step');
  });

  it('has no second "Next" button', () => {
    expect([at(0).next, at(1).next, at(2).next]).toEqual([null, null, null]);
  });

  it('leaves a step of one word with the first press', () => {
    expect(wordMoves({ word: 0, count: 1, view: 0, position: 0 })).toEqual({
      back: null,
      next: null,
      main: 'step',
    });
  });
});

describe('wordMoves on an earlier step', () => {
  const at = (word: number, view: number, position: number) =>
    wordMoves({ word, count: 3, view, position });

  it('keeps the main button for the return to the current step', () => {
    expect([at(0, 0, 3).main, at(2, 0, 3).main]).toEqual(['step', 'step']);
  });

  it('has "Next word" before the main button until the last word', () => {
    expect(at(0, 0, 3).next).toBe('word');
    expect(at(1, 0, 3).next).toBe('word');
  });

  it('has "Next step" on the last word, if the next step is also an earlier step', () => {
    expect(at(2, 0, 3).next).toBe('step');
    expect(at(2, 0, 1).next).toBeNull();
  });

  it('goes back as on the current step', () => {
    expect(at(0, 0, 3).back).toBeNull();
    expect(at(1, 0, 3).back).toBe('word');
    expect(at(0, 2, 3).back).toBe('step');
  });
});

describe('the step dots', () => {
  it('says the place in words', () => {
    expect(wordPlace(1, 3)).toBe('Word 2 of 3');
  });

  it('marks the words before as done and one word as the current word', () => {
    expect(dotStates(0, 3)).toEqual(['now', 'todo', 'todo']);
    expect(dotStates(1, 3)).toEqual(['done', 'now', 'todo']);
    expect(dotStates(2, 3)).toEqual(['done', 'done', 'now']);
  });
});

describe('the helpers of a word card', () => {
  it('shows the romanization only with the switch on and a step that shows it', () => {
    expect(showsRomanization('show', true)).toBe(true);
    expect(showsRomanization('show', false)).toBe(false);
    expect(showsRomanization('fade', true)).toBe(false);
    expect(showsRomanization('hide', true)).toBe(false);
  });

  it('shows the meaning of a word with "English" on, and the name of a letter always', () => {
    expect(showsMeaning(word, true)).toBe(true);
    expect(showsMeaning(word, false)).toBe(false);
    expect(showsMeaning(letter, false)).toBe(true);
  });
});

describe('wordStatus', () => {
  const text = (status: ReturnType<typeof wordStatus>) =>
    `${status.place}: ${status.parts.map((part) => part.text).join(', ')}`;

  it('says the place, the word and the helpers that are on', () => {
    const status = wordStatus(1, 3, word, { romanization: true, meaning: true });
    expect(text(status)).toBe('Word 2 of 3: అక్క, akka, older sister');
  });

  it('marks the language of the word and of the romanization', () => {
    const { parts } = wordStatus(1, 3, word, { romanization: true, meaning: true });
    expect(parts.map((part) => part.lang)).toEqual(['te', 'te-Latn', undefined]);
  });

  it.each([
    [{ romanization: false, meaning: true }, 'Word 2 of 3: అక్క, older sister'],
    [{ romanization: true, meaning: false }, 'Word 2 of 3: అక్క, akka'],
    [{ romanization: false, meaning: false }, 'Word 2 of 3: అక్క'],
  ])('leaves out a helper that is off', (shown, expected) => {
    expect(text(wordStatus(1, 3, word, shown))).toBe(expected);
  });

  it('says the letter names after the word, when that setting is on', () => {
    const status = wordStatus(0, 2, word, {
      names: 'the letter a, the letter ka',
      romanization: true,
      meaning: false,
    });
    expect(text(status)).toBe('Word 1 of 2: అక్క, the letter a, the letter ka, akka');
  });

  it('adds no empty part for a record with no meaning', () => {
    const status = wordStatus(
      0,
      2,
      { ...word, meaning: '' },
      { romanization: false, meaning: true },
    );
    expect(status.parts).toEqual([{ text: 'అక్క', lang: 'te' }]);
  });
});

describe('focusAfterMove', () => {
  const moves = { back: 'word', next: null, main: 'word' } as const;

  it('keeps the focus on the pressed button while the bars are pinned', () => {
    expect(focusAfterMove(true, 'main', moves)).toBe('stay');
    expect(focusAfterMove(true, 'back', moves)).toBe('stay');
    expect(focusAfterMove(true, 'next', { ...moves, next: 'step' })).toBe('stay');
  });

  it('moves the focus to the new word when no bar is pinned', () => {
    expect(focusAfterMove(false, 'main', moves)).toBe('word');
    expect(focusAfterMove(false, 'back', { ...moves, back: null })).toBe('word');
  });

  it('moves the focus to the first button when "Back" goes away', () => {
    expect(focusAfterMove(true, 'back', { ...moves, back: null })).toBe('first');
  });

  it('moves the focus to the main button when "Next word" goes away', () => {
    expect(focusAfterMove(true, 'next', { back: 'word', next: null, main: 'step' })).toBe('main');
  });
});
