import { describe, expect, it } from 'vitest';

import { createLessonEngine } from '../lesson/engine';
import type { Quiz, Step } from '../lesson/types';
import { fixtureInput, lesson, stubCompare } from '../../test/lesson-fixtures';
import {
  act,
  check,
  leaveStep,
  setDraft,
  show,
  startSession,
  type Session,
  type Sound,
} from './session';
import { hasKeyboard, revealScroll, scrollKeyDelta, showsIn, showsResult } from './task';

const engine = createLessonEngine(stubCompare);
const on: Sound = { on: true, voice: true };
const off: Sound = { on: false, voice: true };

const recognition: Quiz = {
  type: 'recognition',
  target: 'te-amma',
  prompt: 'script',
  answer: 'gloss',
  choices: ['te-akka', 'te-anna'],
};
const listening: Quiz = {
  type: 'listening',
  target: 'te-akka',
  answer: 'script',
  choices: ['te-amma', 'te-anna'],
};
const matching: Quiz = {
  type: 'matching',
  pairs: ['te-amma', 'te-akka'],
  left: 'script',
  right: 'gloss',
};
const recall: Quiz = { type: 'recall', target: 'te-anna', prompt: 'gloss' };
const typing: Quiz = { type: 'typing', target: 'te-anna', prompt: 'gloss' };
const tracing: Quiz = { type: 'tracing', target: 'te-akshara-a' };

function start(quizzes: Quiz[], sound = on) {
  const steps: Step[] = quizzes.map((quiz) => ({ kind: 'quiz', quiz }));
  return startSession(engine, fixtureInput({ lesson: { ...lesson, steps } }), sound).session;
}

const reveal = (session: Session) => act(engine, session, { type: 'reveal' }, on).session;
const answer = (session: Session, value: string) =>
  check(engine, setDraft(session, [value]), on).session;
const next = (session: Session) => leaveStep(engine, session, on).session;

describe('showsResult', () => {
  it('is false for an open quiz step, and true after a right or a wrong answer', () => {
    const open = start([recognition]);
    expect(showsResult(open)).toBe(false);
    expect(showsResult(answer(open, 'te-amma'))).toBe(true);
    expect(showsResult(answer(open, 'te-akka'))).toBe(true);
  });

  it('is true after "Show answer", for a choice, a recall and a matching step', () => {
    for (const quiz of [recognition, recall, matching]) {
      const open = start([quiz]);
      expect(showsResult(open)).toBe(false);
      expect(showsResult(reveal(open))).toBe(true);
    }
  });

  it('is false while a recall step asks again, and true after the second ambiguous answer', () => {
    const unsure = createLessonEngine(() => ({
      kind: 'ambiguous',
      siblings: ['x'],
      inTarget: false,
    }));
    const again = (session: Session) => check(unsure, setDraft(session, ['anna']), on).session;
    const asked = again(start([recall]));
    expect(asked.engine.step).toMatchObject({ attempts: 1, outcome: null });
    expect(showsResult(asked)).toBe(false);
    expect(showsResult(again(asked))).toBe(true);
  });

  it('is false for a "new words" step, a note and a tracing step', () => {
    const session = startSession(engine, fixtureInput(), on).session;
    expect(showsResult(session)).toBe(false);
    expect(showsResult(next(session))).toBe(false);
    expect(showsResult(start([tracing]))).toBe(false);
  });

  it('is false for a reading version, also as an earlier step', () => {
    const reading = start([listening, recognition], off);
    expect(showsResult(reading)).toBe(false);
    const later = next(reading);
    expect(showsResult(show(engine, later, 0, off).session)).toBe(false);
  });

  it('is true for a skipped step and for an answered earlier step', () => {
    const answered = answer(start([recognition, listening, recall]), 'te-amma');
    const onThird = next(next(answered));
    expect(onThird.engine.position).toBe(2);
    expect(showsResult(onThird)).toBe(false);
    expect(showsResult(show(engine, onThird, 1, on).session)).toBe(true);
    expect(showsResult(show(engine, onThird, 0, on).session)).toBe(true);
  });
});

describe('hasKeyboard', () => {
  it('is true only for a typing step that takes an answer or a retype', () => {
    const open = start([typing, recall]);
    expect(hasKeyboard(open)).toBe(true);
    const shown = reveal(open);
    expect(hasKeyboard(shown)).toBe(true);
    // 3 checks with no match close the retype.
    let closed = shown;
    for (let i = 0; i < 3; i += 1) closed = check(engine, closed, on).session;
    expect(hasKeyboard(closed)).toBe(false);
    // A recall step uses the keyboard of the device.
    expect(hasKeyboard(next(closed))).toBe(false);
    expect(hasKeyboard(start([recognition]))).toBe(false);
  });

  it('is false while the learner looks at an earlier step', () => {
    const second = next(reveal(start([recognition, typing])));
    expect(hasKeyboard(second)).toBe(true);
    expect(hasKeyboard(show(engine, second, 0, on).session)).toBe(false);
  });
});

describe('scrollKeyDelta', () => {
  const plain = { shiftKey: false, ctrlKey: false, altKey: false, metaKey: false };
  const box = { page: 300, all: 900, onButton: false };
  const delta = (key: string, more: Partial<typeof plain> = {}, onButton = false) =>
    scrollKeyDelta({ ...plain, ...more, key }, { ...box, onButton });

  it('moves by a line for an arrow key, and by less than a page for a page key', () => {
    expect(delta('ArrowDown')).toBe(40);
    expect(delta('ArrowUp')).toBe(-40);
    expect(delta('PageDown')).toBe(270);
    expect(delta('PageUp')).toBe(-270);
  });

  it('goes to the two ends for Home and End', () => {
    expect(delta('Home')).toBe(-900);
    expect(delta('End')).toBe(900);
  });

  it('pages for Space, but not on a button, where Space is a press', () => {
    expect(delta(' ')).toBe(270);
    expect(delta(' ', { shiftKey: true })).toBe(-270);
    expect(delta(' ', {}, true)).toBeNull();
    expect(delta('ArrowDown', {}, true)).toBe(40);
  });

  it('leaves each other key, and each key with Ctrl, Alt or Meta, to the browser', () => {
    for (const key of ['Enter', 'Tab', 'a', 'ArrowLeft', 'ArrowRight', 'Escape']) {
      expect(delta(key)).toBeNull();
    }
    expect(delta('ArrowDown', { ctrlKey: true })).toBeNull();
    expect(delta('ArrowUp', { altKey: true })).toBeNull();
    expect(delta('End', { metaKey: true })).toBeNull();
  });
});

describe('revealScroll', () => {
  // A window of 600 px with a keyboard panel of 300 px.
  const free = { top: 0, bottom: 300 };

  it('does not scroll a box that is in the free part', () => {
    expect(revealScroll({ top: 0, bottom: 300 }, free)).toBe(0);
    expect(revealScroll({ top: 40, bottom: 200 }, free)).toBe(0);
  });

  it('scrolls a box that fits by the smallest distance that shows all of it', () => {
    // Below the free part, for example under the keyboard panel.
    expect(revealScroll({ top: 150, bottom: 350 }, free)).toBe(50);
    expect(revealScroll({ top: 700, bottom: 900 }, free)).toBe(600);
    // Above the window.
    expect(revealScroll({ top: -120, bottom: 80 }, free)).toBe(-120);
    expect(revealScroll({ top: -500, bottom: -300 }, free)).toBe(-500);
  });

  it('puts the top of a box that is too high at the top of the free part', () => {
    // The field is at the top of the box, so the field stays in view.
    expect(revealScroll({ top: 100, bottom: 500 }, free)).toBe(100);
    expect(revealScroll({ top: -50, bottom: 350 }, free)).toBe(-50);
    expect(revealScroll({ top: 0, bottom: 400 }, free)).toBe(0);
  });

  it('counts from the top of the free part, which can be below the top of the window', () => {
    const below = { top: 60, bottom: 300 };
    expect(revealScroll({ top: 20, bottom: 120 }, below)).toBe(-40);
    expect(revealScroll({ top: 100, bottom: 400 }, below)).toBe(40);
    expect(revealScroll({ top: 60, bottom: 300 }, below)).toBe(0);
  });

  // WebKit drops the part of a px from a scroll distance.
  it('gives a whole number of px that keeps the edge in the free part', () => {
    // The bottom edge: rounded up, so the box does not end under the keyboard panel.
    expect(revealScroll({ top: 150, bottom: 350.92 }, free)).toBe(51);
    expect(revealScroll({ top: 150, bottom: 350.08 }, free)).toBe(51);
    // The top edge: rounded down, so the box does not start above the free part.
    expect(revealScroll({ top: -120.4, bottom: 80 }, free)).toBe(-121);
    expect(revealScroll({ top: 100.6, bottom: 500 }, free)).toBe(100);
    // A box that is in the free part does not move.
    expect(revealScroll({ top: 0.5, bottom: 299.5 }, free)).toBe(0);
  });

  it('keeps the top of a box in view when the box fits by less than 1 px', () => {
    // 299.6 px high in a free part of 300 px: 1 px down would put the top above the edge.
    expect(revealScroll({ top: 0.8, bottom: 300.4 }, free)).toBe(0);
    expect(revealScroll({ top: 1.2, bottom: 300.8 }, free)).toBe(1);
  });
});

describe('showsIn', () => {
  const free = { top: 0, bottom: 360 };

  it('is true for a box that is fully in the free part', () => {
    expect(showsIn({ top: 256, bottom: 280 }, free)).toBe(true);
    expect(showsIn({ top: 0, bottom: 360 }, free)).toBe(true);
  });

  it('is false for a box that is below, above or partly outside the free part', () => {
    expect(showsIn({ top: 722, bottom: 746 }, free)).toBe(false);
    expect(showsIn({ top: -60, bottom: -36 }, free)).toBe(false);
    expect(showsIn({ top: 340, bottom: 388 }, free)).toBe(false);
    expect(showsIn({ top: -8, bottom: 40 }, free)).toBe(false);
  });

  it('does not count less than 1 px outside an edge', () => {
    expect(showsIn({ top: -0.6, bottom: 360.4 }, free)).toBe(true);
    expect(showsIn({ top: 300, bottom: 361 }, free)).toBe(false);
    expect(showsIn({ top: -1, bottom: 40 }, free)).toBe(false);
  });

  it('counts from the edges of the free part, not of the window', () => {
    expect(showsIn({ top: 200, bottom: 240 }, { top: 60, bottom: 220 })).toBe(false);
    expect(showsIn({ top: 40, bottom: 100 }, { top: 60, bottom: 220 })).toBe(false);
    expect(showsIn({ top: 60, bottom: 220 }, { top: 60, bottom: 220 })).toBe(true);
  });
});
