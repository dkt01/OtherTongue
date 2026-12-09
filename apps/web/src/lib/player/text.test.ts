// The player's text modules: items, messages, the press guard and the lesson source.
import { describe, expect, it } from 'vitest';

import { createLessonEngine } from '../lesson/engine';
import { fixtureInput, lesson, records, stubCompare } from '../../test/lesson-fixtures';
import { createItems } from './items';
import { heading, needAnswer, summary } from './messages';
import { createPressGuard, DOUBLE_PRESS_MS } from './press';
import { act, check, leaveStep, setDraft, startSession, type Session } from './session';
import { LessonUnavailableError, loadLesson } from './source';
import type { PlayerRecord } from './types';

describe('createItems', () => {
  const items = createItems([
    ...records.map((r) => (r.id === 'te-kannu' ? { ...r, gloss_en: ['eye'] } : r)),
    { type: 'note', id: 'te-note-x', items: ['te-amma'], text_en: 'Text.' },
  ] as PlayerRecord[]);

  it('gives the spellings and the meaning of a ref', () => {
    expect(items.item('te-kannu')).toMatchObject({
      script: 'కన్ను',
      romanization: 'kannu',
      meaning: 'eye',
      akshara: false,
    });
  });

  it('takes the meaning of the lexeme for a form with none', () => {
    expect(items.item('te-kannu-plural')).toMatchObject({ romanization: 'kallu', meaning: 'eye' });
  });

  it('marks an akshara and reads a note', () => {
    expect(items.item('te-akshara-a').akshara).toBe(true);
    expect(items.note('te-note-x')).toEqual({ text: 'Text.', items: ['te-amma'] });
  });

  it('throws for an unknown ref', () => {
    expect(() => items.item('te-none')).toThrow();
    expect(() => items.note('te-none')).toThrow();
  });
});

describe('messages', () => {
  const engine = createLessonEngine(stubCompare);
  const sound = { on: false, voice: true };

  it('names the task of each step, or the reason of a reading version', () => {
    const { session } = startSession(engine, fixtureInput(), sound);
    let current: Session = session;
    const seen: string[] = [];
    while (current.engine.step) {
      const { step, position } = current.engine;
      seen.push(heading(step, current.reading[position]));
      if (step.kind === 'choice' || step.kind === 'recall' || step.kind === 'matching') {
        if (!current.reading[position]) {
          current = {
            ...current,
            engine: engine.advance(current.engine, { type: 'reveal' }).state,
          };
        }
      }
      current = leaveStep(engine, current, sound).session;
    }
    expect(seen).toEqual([
      'New words',
      'Note',
      'Choose the meaning',
      'Reading version: sound is off',
      'Match the pairs',
      'Type the word',
      'Trace the letter',
    ]);
    expect(summary(current)).toBe('0 right, 5 to review, 1 step read, not scored (sound off).');
  });

  it('counts right answers, answers to review and skipped steps apart', () => {
    const on = { on: true, voice: true };
    const recognition = lesson.steps[2]!;
    const listening = lesson.steps[3]!;
    const steps = [recognition, recognition, listening];
    let current = startSession(engine, fixtureInput({ lesson: { ...lesson, steps } }), on).session;
    for (const answer of ['te-amma', 'te-akka']) {
      current = check(engine, setDraft(current, [answer]), on).session;
      current = leaveStep(engine, current, on).session;
    }
    current = act(engine, current, { type: 'skip' }, on).session;
    current = leaveStep(engine, current, on).session;
    expect(summary(current)).toBe('1 right, 1 to review, 1 step skipped.');
  });

  it('asks for the kind of answer that the step needs', () => {
    const steps = [lesson.steps[2]!, lesson.steps[5]!];
    const texts = steps.map((step) => {
      const input = fixtureInput({ lesson: { ...lesson, steps: [step] } });
      return needAnswer(engine.startLesson(input).state.step!);
    });
    expect(texts).toEqual(['Choose an answer.', 'Type an answer.']);
  });
});

describe('press guard', () => {
  it('ignores a double press of one control, not of two controls', () => {
    let now = 1000;
    const accept = createPressGuard(() => now);
    expect(accept('main')).toBe(true);
    expect(accept('main')).toBe(false);
    expect(accept('back')).toBe(true);
    now += DOUBLE_PRESS_MS;
    expect(accept('main')).toBe(true);
    now += DOUBLE_PRESS_MS;
    expect(accept('main', 2)).toBe(false);
  });
});

describe('loadLesson', () => {
  it('has no lesson outside an e2e build', async () => {
    await expect(loadLesson('te-lesson-fixture')).rejects.toThrow(LessonUnavailableError);
  });
});
