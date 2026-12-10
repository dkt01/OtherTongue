// The recall item: the feedback logic, and the typed answers as the engine scores them.
import { aksharaDiff, compareAnswer, normalizeTelugu } from '@othertongue/lang-te/text';
import { describe, expect, it } from 'vitest';

import { lesson, records } from '../../test/lesson-fixtures';
import { createLessonEngine } from '../lesson/engine';
import type { AnswerResult } from '../lesson/types';
import { createItems } from './items';
import { acceptedNote, blocksSubmit, diffOf, diffSegments, typedLang, typedText } from './recall';
import { check, setDraft, startSession } from './session';

describe('items', () => {
  it('shows the other romanizations of an item', () => {
    expect(createItems(records).item('te-kaalu').otherRomanizations).toEqual(['kalu']);
  });
});

describe('typedText', () => {
  it('reads a typed draft, and nothing else', () => {
    expect(typedText(['anna'])).toBe('anna');
    expect(typedText([])).toBe('');
    expect(typedText(undefined)).toBe('');
  });
});

describe('typedLang', () => {
  it('tells Telugu script from English letters', () => {
    expect(typedLang('అన్న')).toBe('te');
    expect(typedLang('anna')).toBe('te-Latn');
    expect(typedLang('')).toBe('te-Latn');
  });
});

describe('blocksSubmit', () => {
  const key = { key: 'Enter', isComposing: false, keyCode: 13, repeat: false };

  it('lets a plain Enter and other keys through', () => {
    expect(blocksSubmit(key)).toBe(false);
    expect(blocksSubmit({ ...key, key: 'a', isComposing: true })).toBe(false);
  });

  it.each([{ isComposing: true }, { keyCode: 229 }, { repeat: true }])(
    'stops Enter with %o',
    (more) => expect(blocksSubmit({ ...key, ...more })).toBe(true),
  );
});

describe('acceptedNote', () => {
  it('says nothing for the exact word or its main romanization', () => {
    expect(acceptedNote({ kind: 'exact' }, 'కాలు')).toBeNull();
    expect(acceptedNote({ kind: 'variant', matched: 'kaalu' }, 'Kaalu')).toBeNull();
  });

  it('names the main spelling and the others for another listed spelling', () => {
    const result: AnswerResult = { kind: 'variant', matched: 'b', otherForms: ['a', 'c'] };
    expect(acceptedNote(result, 'b')).toEqual({ kind: 'spelling', main: 'a', others: ['c'] });
  });

  it('names the main spelling of the word for an accepted form or word', () => {
    const result: AnswerResult = {
      kind: 'variant',
      matched: 'akka',
      otherForms: ['anna'],
      alternate: true,
    };
    expect(acceptedNote(result, 'akka')).toEqual({ kind: 'answer', main: 'anna' });
  });

  it('notes an accepted Telugu spelling', () => {
    const result: AnswerResult = { kind: 'variant', matched: 'అన్టే' };
    expect(acceptedNote(result, 'అన్టే')).toEqual({ kind: 'answer', main: null });
  });
});

describe('diffSegments', () => {
  const segments = (typed: string, expected: string) =>
    diffSegments(typed, aksharaDiff(normalizeTelugu(typed), expected)).map(
      (s) => `${s.mark} ${s.text}`,
    );

  it('marks a wrong akshara as a whole', () => {
    expect(segments('తమ్మడు', 'తమ్ముడు')).toEqual(['same త', 'wrong మ్మ', 'same డు']);
  });

  it('shows a missing akshara at its place, also at the end', () => {
    expect(segments('తడు', 'తమ్ముడు')).toEqual(['same త', 'missing మ్ము', 'same డు']);
    expect(segments('తమ్ము', 'తమ్ముడు')).toEqual(['same త', 'same మ్ము', 'missing డు']);
  });

  it('marks an extra akshara', () => {
    expect(segments('కాలులు', 'కాలు').filter((s) => s.startsWith('extra'))).toEqual(['extra లు']);
  });

  it('ignores the invisible characters that the compare ignores', () => {
    expect(segments('కాలా​', 'కాలు')).toEqual(['same కా', 'wrong లా']);
  });
});

describe('typed answers in a lesson', () => {
  const engine = createLessonEngine(compareAnswer);
  const sound = { on: true, voice: true };
  // The recall step of the fixture: "older brother".
  const steps = [lesson.steps[5]!];

  function answer(text: string) {
    const input = { lesson: { ...lesson, steps }, records, dueReviews: [], seed: 1 };
    const session = setDraft(startSession(engine, input, sound).session, [text]);
    return check(engine, session, sound);
  }

  it.each([
    ['anna', 'correct'],
    [' ANNA ', 'correct'],
    ['అన్న', 'correct'],
    ['akka', 'wrong'],
    ['అక్క', 'wrong'],
  ])('scores %j as %s', (text, outcome) => {
    const { events } = answer(text);
    expect(events).toEqual([
      expect.objectContaining({ type: 'review', quizType: 'recall', item: 'te-anna', outcome }),
    ]);
  });

  it('does not take a blank answer', () => {
    expect(answer('   ').changed).toBe(false);
  });

  it('gives a diff for a wrong Telugu answer only', () => {
    const resultOf = (text: string) => {
      const step = answer(text).session.engine.step;
      return step?.kind === 'recall' ? step.lastResult! : null!;
    };
    expect(diffOf(resultOf('అక్క'))).not.toEqual([]);
    expect(diffOf(resultOf('akka'))).toEqual([]);
    expect(diffOf(resultOf('anna'))).toEqual([]);
  });
});
