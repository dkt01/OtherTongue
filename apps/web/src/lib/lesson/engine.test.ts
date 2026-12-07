import { afterEach, describe, expect, it, vi } from 'vitest';

import {
  LessonInputError,
  canContinue,
  createLessonEngine,
  hasAudioFacet,
  scoreOf,
} from './engine';
import { dueReviews, fixtureInput, lesson, records, stubCompare } from './fixtures';
import type {
  Action,
  AnswerResult,
  CompareAnswer,
  EngineEvent,
  EngineState,
  LessonInput,
  Quiz,
  Step,
} from './types';

const engine = createLessonEngine(stubCompare);

const next: Action = { type: 'continue' };
const reveal: Action = { type: 'reveal' };
const skip: Action = { type: 'skip' };
const done: Action = { type: 'done' };
const say = (value: string): Action => ({ type: 'answer', value });
const pair = (left: string, right: string): Action => ({
  type: 'answer',
  value: { left, right },
});

function run(input: LessonInput, actions: Action[], using = engine) {
  const started = using.startLesson(input);
  let state = started.state;
  const events: EngineEvent[] = [...started.events];
  for (const action of actions) {
    const result = using.advance(state, action);
    state = result.state;
    events.push(...result.events);
  }
  return { state, events };
}

/** A lesson of quiz steps only. */
function quizzes(...list: Quiz[]): LessonInput {
  const steps: Step[] = list.map((quiz) => ({ kind: 'quiz', quiz }));
  return fixtureInput({ lesson: { ...lesson, steps } });
}

const recognition: Quiz = {
  type: 'recognition',
  target: 'te-amma',
  prompt: 'script',
  answer: 'gloss',
  choices: ['te-akka', 'te-anna'],
};
const matching: Quiz = {
  type: 'matching',
  pairs: ['te-amma', 'te-akka', 'te-anna'],
  left: 'script',
  right: 'audio',
};
const recall: Quiz = { type: 'recall', target: 'te-anna', prompt: 'gloss' };

const fullRun: Action[] = [
  next, // present
  next, // note
  say('te-amma'),
  next,
  say('te-amma'), // listening, wrong
  next,
  pair('te-amma', 'te-amma'),
  pair('te-akka', 'te-anna'), // wrong first try
  pair('te-akka', 'te-akka'),
  pair('te-anna', 'te-anna'),
  next,
  say('anna'),
  next,
  done, // tracing
];

afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

describe('a fixture lesson', () => {
  it('runs from start to end and reports each outcome and the completion', () => {
    const { state, events } = run(fixtureInput(), fullRun);

    expect(state.step).toBeNull();
    expect(state.position).toBe(lesson.steps.length);
    expect(scoreOf(state)).toEqual({ correct: 4, wrong: 2, hint: 0, skipped: 0 });
    expect(events[0]).toEqual({ type: 'lesson.started', lessonId: 'te-lesson-fixture' });
    expect(events.at(-1)).toEqual({ type: 'lesson.completed', lessonId: 'te-lesson-fixture' });
    expect(
      events.flatMap((e) =>
        e.type === 'review' ? [[e.quizType, e.item, e.prompt, e.answer, e.outcome]] : [],
      ),
    ).toEqual([
      ['recognition', 'te-amma', 'script', 'gloss', 'correct'],
      ['listening', 'te-akka', 'audio', 'script', 'wrong'],
      ['matching', 'te-amma', 'script', 'gloss', 'correct'],
      ['matching', 'te-akka', 'script', 'gloss', 'wrong'],
      ['matching', 'te-anna', 'script', 'gloss', 'correct'],
      ['recall', 'te-anna', 'gloss', 'script', 'correct'],
    ]);
  });

  it('puts the due reviews first', () => {
    const { state } = engine.startLesson(fixtureInput({ dueReviews }));

    expect(state.steps).toEqual([...dueReviews, ...lesson.steps]);
    expect(state.step).toMatchObject({ kind: 'recall', quiz: { target: 'te-kaalu' } });
  });

  it('passes the romanization field of a present step to the player', () => {
    expect(engine.startLesson(fixtureInput()).state.step).toMatchObject({
      romanization: 'show',
      sayAloud: true,
      fonts: [],
    });
    const faded = fixtureInput({
      lesson: {
        ...lesson,
        steps: [{ kind: 'present', items: ['te-amma'], say_aloud: false, romanization: 'fade' }],
      },
    });
    expect(engine.startLesson(faded).state.step).toMatchObject({ romanization: 'fade' });
  });

  it('keeps a state that survives JSON and never changes an earlier state', () => {
    let state = engine.startLesson(fixtureInput()).state;
    for (const action of fullRun) {
      const before = JSON.stringify(state);
      const fromCopy = engine.advance(JSON.parse(before) as EngineState, action);
      const result = engine.advance(state, action);

      expect(JSON.stringify(state)).toBe(before);
      expect(fromCopy).toEqual(result);
      state = result.state;
    }
    expect(state.step).toBeNull();
  });

  it('needs no network, clock or Math.random', () => {
    const forbidden = () => {
      throw new Error('the engine must be pure');
    };
    vi.stubGlobal('fetch', forbidden);
    vi.spyOn(Math, 'random').mockImplementation(forbidden);
    vi.spyOn(Date, 'now').mockImplementation(forbidden);

    expect(run(fixtureInput(), fullRun).state.step).toBeNull();
  });

  it('ignores every action after the end', () => {
    const { state } = run(fixtureInput(), fullRun);

    for (const action of [next, done, skip, reveal, say('amma')]) {
      expect(engine.advance(state, action)).toEqual({ state, events: [] });
    }
  });
});

describe('start', () => {
  it('refuses a lesson with missing refs and lists each ID once', () => {
    const input = fixtureInput({
      records: records.filter((r) => r.id !== 'te-akka' && r.id !== 'te-note-family'),
    });

    expect(() => engine.startLesson(input)).toThrow(LessonInputError);
    try {
      engine.startLesson(input);
    } catch (error) {
      expect((error as LessonInputError).missingRefs).toEqual(['te-akka', 'te-note-family']);
    }
  });

  it('refuses a lesson with no steps', () => {
    expect(() => engine.startLesson(quizzes())).toThrow('has no steps');
  });
});

describe('choice order', () => {
  const orders = (seed: number) => engine.startLesson({ ...quizzes(recognition), seed }).state.step;

  it('holds the target and the choices, in an order that the seed fixes', () => {
    const step = orders(1);

    expect(step).toEqual(orders(1));
    expect(step?.kind === 'choice' && [...step.options].sort()).toEqual([
      'te-akka',
      'te-amma',
      'te-anna',
    ]);
  });

  it('differs between seeds', () => {
    const seen = new Set(
      Array.from({ length: 30 }, (_, seed) => {
        const step = orders(seed);
        return step?.kind === 'choice' ? step.options.join() : '';
      }),
    );

    expect(seen.size).toBeGreaterThan(1);
  });
});

describe('actions that do not fit', () => {
  it.each<[string, Quiz, Action]>([
    ['continue on an open choice', recognition, next],
    ['continue on open matching', matching, next],
    ['continue on open recall', recall, next],
    ['a choice that the step does not offer', recognition, say('te-kaalu')],
    ['a matching attempt on a choice step', recognition, pair('te-amma', 'te-amma')],
    ['a text answer on a matching step', matching, say('te-amma')],
    ['a matching attempt with an unknown ref', matching, pair('te-amma', 'te-kaalu')],
    ['an empty recall answer', recall, say('  ')],
    ['skip with no audio facet', recognition, skip],
    ['done on a scored step', recognition, done],
    ['continue on tracing', { type: 'tracing', target: 'te-akshara-a' }, next],
    ['reveal on tracing', { type: 'tracing', target: 'te-akshara-a' }, reveal],
    ['skip on tracing', { type: 'tracing', target: 'te-akshara-a' }, skip],
    ['an answer on tracing', { type: 'tracing', target: 'te-akshara-a' }, say('a')],
  ])('keeps the state: %s', (_, quiz, action) => {
    const { state } = engine.startLesson(quizzes(quiz));
    const result = engine.advance(state, action);

    expect(result.state).toBe(state);
    expect(result.events).toEqual([]);
  });

  it('keeps the first outcome of a step', () => {
    const first = run(quizzes(recognition, recall), [say('te-akka')]);

    for (const action of [say('te-amma'), reveal]) {
      expect(engine.advance(first.state, action).state).toBe(first.state);
    }
  });
});

describe('skip and reveal', () => {
  const listening: Quiz = {
    type: 'listening',
    target: 'te-akka',
    answer: 'script',
    choices: ['te-amma'],
  };

  it('knows which quizzes have an audio facet', () => {
    expect(hasAudioFacet(listening)).toBe(true);
    expect(hasAudioFacet(matching)).toBe(true);
    expect(hasAudioFacet(recognition)).toBe(false);
    expect(hasAudioFacet({ ...recognition, prompt: 'audio' })).toBe(true);
    expect(hasAudioFacet(recall)).toBe(false);
    expect(hasAudioFacet({ type: 'recall', target: 'te-anna', prompt: 'audio' })).toBe(true);
  });

  it('skips with no review record', () => {
    const { state, events } = run(quizzes(listening), [skip, next]);

    expect(scoreOf(state)).toEqual({ correct: 0, wrong: 0, hint: 0, skipped: 1 });
    expect(events.map((e) => e.type)).toEqual(['lesson.started', 'lesson.completed']);
  });

  it('counts a reveal as a hint', () => {
    const { state, events } = run(quizzes(recall), [reveal]);

    expect(state.results).toEqual([{ step: 0, item: 'te-anna', outcome: 'hint' }]);
    expect(events.at(-1)).toMatchObject({ type: 'review', outcome: 'hint' });
    expect(state.step && canContinue(state.step)).toBe(true);
  });

  it('keeps the outcomes that matching pairs already have', () => {
    const wrongFirst = pair('te-amma', 'te-akka');
    for (const [action, rest] of [
      [reveal, 'hint'],
      [skip, 'skipped'],
    ] as const) {
      const { state, events } = run(quizzes(matching), [wrongFirst, action]);

      expect(state.step).toMatchObject({
        closed: true,
        outcomes: { 'te-amma': 'wrong', 'te-akka': rest, 'te-anna': rest },
      });
      expect(state.results).toHaveLength(3);
      expect(events.filter((e) => e.type === 'review')).toHaveLength(action === skip ? 1 : 3);
      expect(engine.advance(state, action).state).toBe(state);
      expect(engine.advance(state, wrongFirst).state).toBe(state);
    }
  });
});

describe('recall outcomes', () => {
  const withResults = (...results: AnswerResult[]) => {
    const compare = vi.fn<CompareAnswer>();
    for (const result of results) compare.mockReturnValueOnce(result);
    return run(
      quizzes(recall),
      results.map(() => say('typed')),
      createLessonEngine(compare),
    );
  };
  const ambiguous: AnswerResult = { kind: 'ambiguous', siblings: ['x'], inTarget: false };

  it.each<[AnswerResult, string]>([
    [{ kind: 'exact' }, 'correct'],
    [{ kind: 'variant', matched: 'anna' }, 'correct'],
    [{ kind: 'near', expected: 'అన్న', diff: [] }, 'wrong'],
    [{ kind: 'wrong', expected: 'అన్న', diff: [] }, 'wrong'],
  ])('maps $kind to an outcome', (result, outcome) => {
    expect(withResults(result).state.step).toMatchObject({ outcome, lastResult: result });
  });

  it('asks again after one ambiguous answer, with no outcome', () => {
    const { state, events } = withResults(ambiguous);

    expect(state.step).toMatchObject({ outcome: null, ambiguousCount: 1, lastResult: ambiguous });
    expect(state.results).toEqual([]);
    expect(events).toHaveLength(1);
  });

  it('gives a hint after two ambiguous answers', () => {
    expect(withResults(ambiguous, ambiguous).state.step).toMatchObject({ outcome: 'hint' });
    expect(withResults(ambiguous, { kind: 'exact' }).state.step).toMatchObject({
      outcome: 'correct',
    });
  });

  it('asks again after a wrong-script answer, each time', () => {
    const wrongScript: AnswerResult = { kind: 'wrong-script' };

    expect(withResults(wrongScript, wrongScript, wrongScript).state.step).toMatchObject({
      outcome: null,
      ambiguousCount: 0,
    });
  });
});

// A seeded loop instead of a property-testing library.
describe('properties', () => {
  const refs = ['te-amma', 'te-akka', 'te-anna'];
  const actions: Action[] = [
    next,
    done,
    skip,
    reveal,
    ...refs.map(say),
    ...['అన్న', 'anna', 'kalu', 'kaalu', 'nope', ''].map(say),
    ...refs.flatMap((left) => refs.map((right) => pair(left, right))),
  ];

  function randomRun(seed: number): Action[] {
    let x = seed + 1;
    return Array.from({ length: 400 }, () => {
      x = (x * 48271) % 2147483647;
      return actions[x % actions.length] as Action;
    });
  }

  it('gives the same state, events and score for the same input and answers', () => {
    for (let seed = 0; seed < 200; seed++) {
      const input = fixtureInput({ seed, dueReviews });
      const taken = randomRun(seed);
      const a = run(input, taken);
      const b = run(structuredClone(input), structuredClone(taken));

      expect(b).toEqual(a);
      expect(scoreOf(b.state)).toEqual(scoreOf(a.state));
    }
  });

  it('keeps one result for each scored item, one record for each result that is not a skip, and one completion at the end', () => {
    let completed = 0;
    for (let seed = 0; seed < 200; seed++) {
      const { state, events } = run(fixtureInput({ seed, dueReviews }), randomRun(seed));
      const keys = state.results.map((r) => `${r.step} ${r.item}`);

      expect(new Set(keys).size).toBe(keys.length);
      expect(events.filter((e) => e.type === 'review')).toHaveLength(
        state.results.filter((r) => r.outcome !== 'skipped').length,
      );
      const ends = events.filter((e) => e.type === 'lesson.completed');
      expect(ends).toHaveLength(state.step ? 0 : 1);
      if (!state.step) {
        completed += 1;
        expect(events.at(-1)).toEqual(ends[0]);
        // Due recall, recognition, listening, three pairs and recall.
        expect(state.results).toHaveLength(7);
      }
    }
    // The random runs must reach the end often enough to test it.
    expect(completed).toBeGreaterThan(100);
  });
});
