// @vitest-environment happy-dom
// The listening quiz item: the choice component, scored by the engine, and its names.
import { flushSync, mount, unmount } from 'svelte';
import { describe, expect, it } from 'vitest';

import { createLessonEngine } from '../lesson/engine';
import type { Facet, StepState } from '../lesson/types';
import { fixtureInput, lesson, records, stubCompare } from '../../test/lesson-fixtures';
import ChoiceItem from './ChoiceItem.svelte';
import { createItems, type Items } from './items';
import { letterNamingContext } from './letter-names';
import { heading } from './messages';
import { quizItemFor } from './quiz-items';
import { check, needsListen, setDraft, startSession } from './session';

describe('the listening item', () => {
  const engine = createLessonEngine(stubCompare);
  const sound = { on: true, voice: true };
  // Step 4 of the fixture: hear "akka", pick the word.
  const start = () => {
    const input = fixtureInput({ lesson: { ...lesson, steps: [lesson.steps[3]!] } });
    return startSession(engine, input, sound).session;
  };

  it('is the component of a listening step', () => {
    expect(quizItemFor('listening')).toBe(ChoiceItem);
  });

  it.each([
    ['te-akka', 'correct'],
    ['te-amma', 'wrong'],
  ])('is scored by the engine: %s is %s', (choice, outcome) => {
    const result = check(engine, setDraft(start(), [choice]), sound);
    expect(result.events).toMatchObject([
      { type: 'review', item: 'te-akka', quizType: 'listening', prompt: 'audio', outcome },
    ]);
  });

  it('needs no play of the question before "Check"', () => {
    expect(needsListen(setDraft(start(), ['te-amma']))).toBe(false);
  });
});

describe('the names of a choice step', () => {
  const items = createItems(records);
  const letters: Items = { ...items, item: (ref) => ({ ...items.item(ref), akshara: true }) };
  const options = ['te-akka', 'te-amma'];
  const choice = (type: 'listening' | 'recognition', answer: Facet): StepState => ({
    kind: 'choice',
    quiz:
      type === 'listening'
        ? { type, target: 'te-amma', answer, choices: ['te-akka'] }
        : { type, target: 'te-amma', prompt: 'gloss', answer, choices: ['te-akka'] },
    options,
    chosen: null,
    outcome: null,
  });

  function legend(step: StepState, of: Items) {
    const target = document.createElement('main');
    const app = mount(ChoiceItem, {
      target,
      context: letterNamingContext(() => null),
      props: {
        step: step as Extract<StepState, { kind: 'choice' }>,
        items: of,
        readOnly: false,
        earlier: false,
        draft: [],
        ondraft: () => {},
        onsubmit: () => {},
        focusMain: () => {},
        number: 4,
        played: [],
        onplayed: () => {},
        onfail: () => {},
      },
    });
    flushSync();
    const text = target.querySelector('legend')!.textContent!.replace(/\s+/g, ' ').trim();
    void unmount(app);
    return text;
  }

  it.each([
    ['script', 'The word that you hear', 'The letter that you hear'],
    ['gloss', 'The meaning of the word that you hear', 'The meaning of the letter that you hear'],
    [
      'romanization',
      'The romanization of the word that you hear',
      'The romanization of the letter that you hear',
    ],
  ] as const)('names a listening group with %s answers', (answer, words, akshara) => {
    expect(legend(choice('listening', answer), items)).toBe(`${words}, item 4`);
    expect(legend(choice('listening', answer), letters)).toBe(`${akshara}, item 4`);
  });

  it('calls akshara choices letters in a recognition group', () => {
    expect(legend(choice('recognition', 'script'), items)).toMatch(/^Word for/);
    expect(legend(choice('recognition', 'script'), letters)).toMatch(/^Letter for/);
  });

  it.each([
    ['listening', 'Listen, then choose the'],
    ['recognition', 'Choose the'],
  ] as const)('calls akshara choices letters in a %s heading', (type, start) => {
    expect(heading(choice(type, 'script'), items)).toBe(`${start} word`);
    expect(heading(choice(type, 'script'), letters)).toBe(`${start} letter`);
    expect(heading(choice(type, 'gloss'), letters)).toBe(`${start} meaning`);
  });
});
