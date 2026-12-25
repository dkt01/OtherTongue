// The answer-conflict pool (ADR-0010 section 9; the cases of the lessons spec, item 10).
import { describe, expect, it, vi } from 'vitest';

import { ALLOW_ROMANIZED, answerPool, compareRecall, recallCompareCalls } from './answers';
import { createLessonEngine } from './engine';
import { dueReviews, fixtureInput, lesson, records, stubCompare } from '../../test/lesson-fixtures';
import { indexRecords } from './refs';
import type { CompareAnswer, ContentRecord, LexemeRecord, RecallQuiz, Step } from './types';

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

  it('never holds a digit lexeme, so its number word is not ambiguous', () => {
    const word: LexemeRecord = {
      type: 'lexeme',
      id: 'te-rendu',
      part_of_speech: 'numeral',
      script: 'రెండు',
      romanization_iso15919: 'reṁḍu',
      romanization_casual: ['rendu'],
    };
    const digit: LexemeRecord = {
      ...word,
      id: 'te-digit-2',
      script: '౨',
      romanization_casual: ['rendu', 'remdu'],
    };
    const local = indexRecords([...records, word, digit]);
    const steps = [
      quiz(recall('te-rendu')),
      quiz({
        type: 'recognition',
        target: 'te-digit-2',
        prompt: 'script',
        answer: 'gloss',
        choices: ['te-amma'],
      }),
    ];

    expect(answerPool(steps, local).map((entry) => entry.id)).toEqual(['te-rendu']);
    const calls = recallCompareCalls(recall('te-rendu'), steps, local);
    expect(compareRecall(stubCompare, 'rendu', calls).kind).not.toBe('ambiguous');
  });

  it('holds a word but not an akshara with the same script', () => {
    // A placeholder word that is written like the letter.
    const word: ContentRecord = {
      type: 'lexeme',
      id: 'te-same',
      part_of_speech: 'noun',
      script: 'అ',
      romanization_iso15919: 'a',
      romanization_casual: ['a'],
    };
    const steps = [
      quiz({ type: 'listening', target: 'te-akshara-a', answer: 'script', choices: ['te-amma'] }),
      quiz(recall('te-same')),
    ];

    expect(answerPool(steps, indexRecords([...records, word]))).toEqual([
      { id: 'te-same', romanizations: ['a'] },
    ]);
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
    const [args, ...more] = recallCompareCalls(recall('te-anna'), session, index);

    expect(more).toEqual([]);

    expect(ALLOW_ROMANIZED.recall).toBe(true);
    expect(args.expected).toBe('అన్న');
    expect(args.accepted).toEqual([]);
    expect(args.opts).toMatchObject({ allowRomanized: true, iso: 'anna' });
    expect(args.opts.otherAcceptSets?.map((s) => s.id)).toEqual(['te-akka', 'te-amma']);
  });

  it('does not allow a romanized answer for a typing step, and keeps the rest', () => {
    const typing = { type: 'typing' as const, target: 'te-anna', prompt: 'gloss' as const };
    const [args, ...more] = recallCompareCalls(typing, [quiz(typing), ...session], index);

    expect(more).toEqual([]);
    expect(ALLOW_ROMANIZED.typing).toBe(false);
    expect(args.expected).toBe('అన్న');
    expect(args.opts).toMatchObject({ allowRomanized: false, iso: 'anna' });
    // The typing target is in the pool, so it is also a pool entry for the others.
    expect(ids([quiz(typing)])).toEqual(['te-anna']);
  });

  it('adds the accepts refs to the answer and removes them from the other sets', () => {
    const [main, extra] = recallCompareCalls(recall('te-anna', ['te-akka']), session, index);

    expect(main.accepted).toEqual(['అక్క']);
    expect(main.opts.romanizations).toEqual(['anna']);
    expect(main.opts.iso).toBe('anna');
    expect(main.opts.otherAcceptSets?.map((s) => s.id)).toEqual(['te-amma']);
    expect(extra).toMatchObject({ expected: 'అక్క', opts: { romanizations: ['akka'] } });
  });

  it('shows the forms of the target, not of the other word, for an accepts spelling', () => {
    const calls = recallCompareCalls(recall('te-anna', ['te-kaalu']), session, index);
    // Like the real compare: a spelling that is not the main form names the other forms.
    const compare = vi.fn<CompareAnswer>((input, expected, accepted, opts) => {
      const result = stubCompare(input, expected, accepted, opts);
      return result.kind === 'variant' ? { ...result, otherForms: opts.romanizations } : result;
    });

    expect(compareRecall(compare, 'kalu', calls)).toEqual({
      kind: 'variant',
      matched: 'kalu',
      otherForms: ['anna'],
      alternate: true,
    });
    expect(compareRecall(compare, 'కాలు', calls)).toMatchObject({ kind: 'variant' });
    expect(compareRecall(compare, 'anna', calls)).toMatchObject({ otherForms: ['anna'] });
    expect(compareRecall(compare, 'nope', calls)).toMatchObject({
      kind: 'wrong',
      expected: 'అన్న',
    });
  });

  const form = (id: string, kind: string, script: string, spelling: string) => ({
    id,
    kind,
    script,
    romanization_iso15919: `${spelling}-iso`,
    romanization_casual: [spelling],
  });
  // Placeholder spellings: these test which fields count, not Telugu.
  const word: LexemeRecord = {
    type: 'lexeme',
    id: 'te-x',
    part_of_speech: 'noun',
    script: 'head',
    romanization_iso15919: 'head-iso',
    romanization_casual: ['main', 'other'],
    accepted_spellings: ['spelt'],
    forms: [
      form('te-x-short', 'short', 'sh', 'sh-r'),
      form('te-x-col', 'colloquial', 'col', 'shared'),
      form('te-x-pl', 'plural', 'pl', 'pl-r'),
      { ...form('te-x-old', 'short', 'old', 'old-r'), superseded_by: 'te-x-short' },
    ],
  };
  const rival: LexemeRecord = {
    type: 'lexeme',
    id: 'te-y',
    part_of_speech: 'noun',
    script: 'rival',
    romanization_iso15919: 'rival-iso',
    romanization_casual: ['shared'],
  };
  const both = indexRecords([word, rival]);

  it('takes accepted spellings and the short and colloquial forms of a headword', () => {
    const [main, ...more] = recallCompareCalls(recall('te-x'), [], both);

    expect(main.accepted).toEqual(['spelt', 'sh', 'col']);
    expect(main.opts.romanizations).toEqual(['main', 'other']);
    expect(more.map((c) => c.opts.romanizations)).toEqual([['sh-r'], ['shared']]);
  });

  it.each([['te-x'], ['te-x-pl']])(
    'puts the short and colloquial spellings in the pool entry when %s is asked',
    (asked) => {
      const [entry] = answerPool([quiz(recall(asked))], both);

      expect(entry?.romanizations).toEqual(expect.arrayContaining(['main', 'sh-r', 'shared']));
      expect(entry?.romanizations).not.toContain('old-r');
    },
  );

  it.each([
    ['te-x', 'te-y'],
    ['te-y', 'te-x'],
  ])('never scores a shared spelling as correct: target %s, sibling %s', (target, sibling) => {
    const session = [quiz(recall(target)), quiz(recall(sibling))];
    const calls = recallCompareCalls(recall(target), session, both);

    expect(compareRecall(stubCompare, 'shared', calls)).toEqual({
      kind: 'ambiguous',
      siblings: [sibling],
      inTarget: true,
    });
  });

  it('asks only for the form when the target is a form', () => {
    const [args, ...more] = recallCompareCalls(recall('te-kannu-plural'), [], index);

    expect(more).toEqual([]);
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
    // One empty retype check, so that the step can go on.
    state = engine.advance(state, { type: 'answer', value: '' }).state;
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
