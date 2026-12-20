// The listening quiz item: the choice component, scored by the engine.
import { describe, expect, it } from 'vitest';

import { createLessonEngine } from '../lesson/engine';
import { fixtureInput, lesson, stubCompare } from '../../test/lesson-fixtures';
import ChoiceItem from './ChoiceItem.svelte';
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
