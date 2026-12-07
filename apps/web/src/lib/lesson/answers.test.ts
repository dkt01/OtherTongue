// The answer-conflict pool (ADR-0010 section 9; the cases of the lessons spec, item 10).
import { describe, expect, it } from 'vitest';

import { ALLOW_ROMANIZED, answerPool, recallCompareArgs } from './answers';
import { createLessonEngine } from './engine';
import { dueReviews, fixtureInput, lesson, records, stubCompare } from './fixtures';
import { indexRecords } from './refs';
import type { ContentRecord, RecallQuiz, Step } from './types';

const index = indexRecords(records);
const quiz = (q: Extract<Step, { kind: 'quiz' }>['quiz']): Step => ({ kind: 'quiz', quiz: q });
const recall = (target: string, accepts?: string[]): RecallQuiz => ({
  type: 'recall',
  target,
  prompt: 'gloss',
  ...(accepts && { accepts }),
});
const ids = (steps: Step[]) => answerPool(steps, index).map((entry) => entry.id);

describe('answer pool', () => {
  it('holds targets and pairs, not choices, and includes the due reviews', () => {
    const steps: Step[] = [
      ...dueReviews,
      quiz({
        type: 'recognition',
        target: 'te-amma',
        prompt: 'script',
        answer: 'gloss',
        choices: ['te-kannu'],
      }),
      quiz({ type: 'matching', pairs: ['te-akka', 'te-anna'], left: 'script', right: 'gloss' }),
    ];

    expect(ids(steps)).toEqual(['te-kaalu', 'te-amma', 'te-akka', 'te-anna']);
  });

  it('holds one entry for the forms of one lexeme', () => {
    const [entry, ...rest] = answerPool([quiz(recall('te-kannu-plural'))], index);

    expect(rest).toEqual([]);
    expect(entry).toEqual({ id: 'te-kannu', romanizations: ['kannu', 'kallu', 'kaḷḷu'] });
    expect(answerPool([quiz(recall('te-kannu'))], index)).toEqual([
      { id: 'te-kannu', romanizations: ['kannu'] },
    ]);
  });

  it('never holds an akshara', () => {
    expect(ids([quiz({ type: 'tracing', target: 'te-akshara-a' })])).toEqual([]);
  });

  it('counts an example as itself', () => {
    const example: ContentRecord = {
      type: 'example',
      id: 'te-ex-1',
      script: 'అమ్మ',
      romanization_iso15919: 'amma',
      romanization_casual: ['amma'],
    };
    const steps = [
      quiz({ type: 'listening', target: 'te-ex-1', answer: 'script', choices: ['te-akka'] }),
    ];

    expect(answerPool(steps, indexRecords([...records, example]))).toEqual([
      { id: 'te-ex-1', romanizations: ['amma'] },
    ]);
  });
});

describe('recall compare arguments', () => {
  const session = [quiz(recall('te-anna')), quiz(recall('te-akka')), quiz(recall('te-amma'))];

  it('allows a romanized answer and leaves the target out of the other sets', () => {
    const args = recallCompareArgs(recall('te-anna'), session, index);

    expect(ALLOW_ROMANIZED.recall).toBe(true);
    expect(args.expected).toBe('అన్న');
    expect(args.accepted).toEqual([]);
    expect(args.opts).toMatchObject({ allowRomanized: true, iso: 'anna' });
    expect(args.opts.otherAcceptSets?.map((s) => s.id)).toEqual(['te-akka', 'te-amma']);
  });

  it('adds the accepts refs to the answer and removes them from the other sets', () => {
    const args = recallCompareArgs(recall('te-anna', ['te-akka']), session, index);

    expect(args.accepted).toEqual(['అక్క']);
    expect(args.opts.romanizations).toEqual(['anna', 'akka']);
    expect(args.opts.otherAcceptSets?.map((s) => s.id)).toEqual(['te-amma']);
  });

  it('takes accepted spellings and the short and colloquial forms of a headword', () => {
    const form = (id: string, kind: string, script: string, spelling: string) => ({
      id,
      kind,
      script,
      romanization_iso15919: spelling,
      romanization_casual: [spelling],
    });
    // Placeholder spellings: this tests which fields count, not Telugu.
    const word: ContentRecord = {
      type: 'lexeme',
      id: 'te-x',
      part_of_speech: 'noun',
      script: 'head',
      romanization_iso15919: 'head-iso',
      romanization_casual: ['main', 'other'],
      accepted_spellings: ['spelt'],
      forms: [
        form('te-x-short', 'short', 'sh', 'sh-r'),
        form('te-x-col', 'colloquial', 'col', 'col-r'),
        form('te-x-pl', 'plural', 'pl', 'pl-r'),
        { ...form('te-x-old', 'short', 'old', 'old-r'), superseded_by: 'te-x-short' },
      ],
    };
    const args = recallCompareArgs(recall('te-x'), [], indexRecords([word]));

    expect(args.accepted).toEqual(['spelt', 'sh', 'col']);
    expect(args.opts.romanizations).toEqual(['main', 'other', 'sh-r', 'col-r']);
  });

  it('asks only for the form when the target is a form', () => {
    const args = recallCompareArgs(recall('te-kannu-plural'), [], index);

    expect(args.expected).toBe('కళ్ళు');
    expect(args.accepted).toEqual([]);
    expect(args.opts).toMatchObject({ romanizations: ['kallu'], iso: 'kaḷḷu' });
  });
});

describe('the pool in a session', () => {
  // `kalu` is a listed spelling of కాలు. Here it is typed for another word.
  const kalu = { type: 'answer', value: 'kalu' } as const;

  it('gives ambiguous for a spelling of a due-review item', () => {
    const engine = createLessonEngine(stubCompare);
    const steps = [quiz(recall('te-amma'))];
    const input = fixtureInput({ lesson: { ...lesson, steps }, dueReviews });
    let { state } = engine.startLesson(input);
    state = engine.advance(state, { type: 'reveal' }).state;
    state = engine.advance(state, { type: 'continue' }).state;
    state = engine.advance(state, kalu).state;

    expect(state.step).toMatchObject({
      outcome: null,
      lastResult: { kind: 'ambiguous', siblings: ['te-kaalu'], inTarget: false },
    });
  });

  it('is only the current session: a refresher has its own pool', () => {
    const engine = createLessonEngine(stubCompare);
    const refresher = { ...lesson, new_items: [], steps: [quiz(recall('te-amma'))] };
    const { state } = engine.startLesson(fixtureInput({ lesson: refresher }));

    expect(engine.advance(state, kalu).state.step).toMatchObject({ outcome: 'wrong' });
  });
});
