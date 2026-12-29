// The recognition quiz item: its choice logic, and the rule for audio choices.
import { describe, expect, it } from 'vitest';

import { createLessonEngine } from '../lesson/engine';
import type { Facet } from '../lesson/types';
import { fixtureInput, lesson, records, stubCompare } from '../../test/lesson-fixtures';
import { checksChoice, choiceForKey, choiceMark, facetText } from './choices';
import { createItems } from './items';
import { quizItemFor } from './quiz-items';
import ChoiceItem from './ChoiceItem.svelte';
import { check, markPlayed, needsListen, setDraft, startSession } from './session';

describe('facetText', () => {
  const item = { ...createItems(records).item('te-amma'), meaning: 'mother' };

  it('gives the text of one facet with its language', () => {
    expect(facetText(item, 'script')).toEqual({ text: 'అమ్మ', lang: 'te' });
    expect(facetText(item, 'romanization')).toEqual({ text: 'amma', lang: 'te-Latn' });
    expect(facetText(item, 'gloss')).toEqual({ text: 'mother', lang: undefined });
  });
});

describe('choiceForKey', () => {
  const key = (value: string, more = {}) => ({
    key: value,
    ctrlKey: false,
    altKey: false,
    metaKey: false,
    ...more,
  });

  it('picks the choice with that number', () => {
    expect(choiceForKey(key('1'), 3)).toBe(0);
    expect(choiceForKey(key('3'), 3)).toBe(2);
  });

  it('ignores other keys, numbers with no choice and shortcuts', () => {
    for (const value of ['0', '4', 'a', ' ', 'Enter', '12']) {
      expect(choiceForKey(key(value), 3), value).toBe(-1);
    }
    for (const modifier of ['ctrlKey', 'altKey', 'metaKey']) {
      expect(choiceForKey(key('1', { [modifier]: true }), 3), modifier).toBe(-1);
    }
  });
});

describe('checksChoice', () => {
  const enter = (more = {}) => ({
    key: 'Enter',
    repeat: false,
    ctrlKey: false,
    altKey: false,
    metaKey: false,
    shiftKey: false,
    ...more,
  });

  it('is true for Enter on a choice', () => {
    expect(checksChoice(enter(), true)).toBe(true);
  });

  it('is false on the play button of an audio choice', () => {
    expect(checksChoice(enter(), false)).toBe(false);
  });

  it('is false for another key, a held key and Enter with a modifier key', () => {
    for (const key of [' ', '1', 'ArrowDown', 'Tab']) {
      expect(checksChoice(enter({ key }), true), key).toBe(false);
    }
    expect(checksChoice(enter({ repeat: true }), true)).toBe(false);
    for (const modifier of ['ctrlKey', 'altKey', 'metaKey', 'shiftKey']) {
      expect(checksChoice(enter({ [modifier]: true }), true), modifier).toBe(false);
    }
  });
});

describe('choiceMark', () => {
  it('marks a wrong answer and the right one', () => {
    expect(choiceMark('b', 'a', 'b')).toEqual({ tone: 'bad', labels: ['Your answer'] });
    expect(choiceMark('a', 'a', 'b')).toEqual({ tone: 'ok', labels: ['Correct answer'] });
    expect(choiceMark('c', 'a', 'b')).toEqual({ tone: '', labels: [] });
  });

  it('gives both labels to a right answer', () => {
    expect(choiceMark('a', 'a', 'a')).toEqual({
      tone: 'ok',
      labels: ['Your answer', 'Correct answer'],
    });
  });

  it('marks only the right answer after "Show answer"', () => {
    expect(choiceMark('a', 'a', null).labels).toEqual(['Correct answer']);
    expect(choiceMark('b', 'a', null).labels).toEqual([]);
  });
});

describe('the recognition item', () => {
  const engine = createLessonEngine(stubCompare);
  const sound = { on: true, voice: true };
  const start = (answer: Facet) => {
    const quiz = {
      type: 'recognition' as const,
      target: 'te-amma',
      prompt: answer === 'script' ? ('gloss' as const) : ('script' as const),
      answer,
      choices: ['te-akka', 'te-anna'],
    };
    const input = fixtureInput({ lesson: { ...lesson, steps: [{ kind: 'quiz', quiz }] } });
    return startSession(engine, input, sound).session;
  };

  it('is the component of a recognition step', () => {
    expect(quizItemFor('recognition')).toBe(ChoiceItem);
  });

  it.each([
    ['te-amma', 'correct'],
    ['te-akka', 'wrong'],
  ])('is scored by the engine: %s is %s', (choice, outcome) => {
    const result = check(engine, setDraft(start('gloss'), [choice]), sound);
    expect(result.events).toMatchObject([{ type: 'review', item: 'te-amma', outcome }]);
  });

  it('does not count an audio choice that the learner did not play', () => {
    const picked = setDraft(start('audio'), ['te-akka']);
    expect(needsListen(picked)).toBe(true);
    expect(check(engine, picked, sound)).toEqual({ session: picked, events: [], changed: false });

    // Playing another choice does not help.
    const other = markPlayed(picked, 'te-amma');
    expect(check(engine, other, sound).changed).toBe(false);
  });

  it('counts an audio choice after it played, with the others not played', () => {
    const heard = markPlayed(setDraft(start('audio'), ['te-akka']), 'te-akka');
    expect(needsListen(heard)).toBe(false);
    expect(check(engine, heard, sound).events).toMatchObject([{ outcome: 'wrong' }]);
  });

  it('keeps what the learner played, once for each choice', () => {
    const once = markPlayed(start('audio'), 'te-amma');
    expect(markPlayed(once, 'te-amma')).toBe(once);
    expect(markPlayed(once, 'te-kaalu')).toBe(once);
    expect(needsListen(setDraft(once, ['te-amma']))).toBe(false);
  });

  it('needs no listening for a text choice or with no choice', () => {
    expect(needsListen(setDraft(start('gloss'), ['te-akka']))).toBe(false);
    expect(needsListen(start('audio'))).toBe(false);
  });
});
