import { afterEach, describe, expect, it, vi } from 'vitest';

import {
  LessonInputError,
  availableActions,
  canContinue,
  createLessonEngine,
  hasAudioFacet,
  isOpen,
  quizFacets,
  resolvableDueReviews,
  scoreOf,
} from './engine';
import { dueReviews, fixtureInput, lesson, records, stubCompare } from '../../test/lesson-fixtures';
import type {
  Action,
  AnswerResult,
  CompareAnswer,
  DueReviewStep,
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
    expect(() => engine.startLesson(input)).toThrow(
      expect.objectContaining({ missingRefs: ['te-akka', 'te-note-family'] }),
    );
  });

  it('refuses a lesson with a new item that has no record, also when no step uses it', () => {
    const input = fixtureInput({ lesson: { ...lesson, new_items: ['te-amma', 'te-gone'] } });

    expect(() => engine.startLesson(input)).toThrow(
      expect.objectContaining({ name: 'LessonInputError', missingRefs: ['te-gone'] }),
    );
  });

  it('lets the caller drop a due review that does not resolve', () => {
    const lost: DueReviewStep = {
      kind: 'quiz',
      quiz: { type: 'recall', target: 'te-gone', prompt: 'gloss' },
    };
    const result = resolvableDueReviews([lost, ...dueReviews, lost], records);

    expect(result).toEqual({ dueReviews, missingRefs: ['te-gone'] });
    expect(() => engine.startLesson(fixtureInput({ dueReviews: result.dueReviews }))).not.toThrow();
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

  it.each([[['te-amma', 'te-akka']], [['te-amma', 'te-akka', 'te-anna']]])(
    'never shows the two matching columns in the same order: %s',
    (pairs) => {
      const input = quizzes({ type: 'matching', pairs, left: 'script', right: 'gloss' });
      for (let seed = 0; seed < 100; seed++) {
        const { step } = engine.startLesson({ ...input, seed }).state;

        expect(step?.kind === 'matching' && step.left.join() !== step.right.join()).toBe(true);
      }
    },
  );
});

describe('available actions', () => {
  it('lists what does something on each step', () => {
    const of = (quiz: Quiz, ...taken: Action[]) =>
      availableActions(run(quizzes(quiz), taken).state.step);

    expect(availableActions(engine.startLesson(fixtureInput()).state.step)).toEqual(['continue']);
    expect(of(recognition)).toEqual(['answer', 'reveal', 'look-back']);
    // A retype after a miss: see the tests of the retype.
    expect(of(recall, reveal)).toEqual(['answer']);
    expect(of(recall, reveal, say(''))).toEqual(['continue', 'answer']);
    expect(of(matching)).toEqual(['answer', 'reveal', 'look-back', 'skip']);
    expect(of(matching, skip)).toEqual(['continue']);
    expect(of({ type: 'tracing', target: 'te-akshara-a' })).toEqual(['done']);
    expect(of(recall, reveal, say(''), next)).toEqual([]);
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
    ['a recall answer of invisible characters', recall, say('\u200b\u200c \ufeff')],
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
    expect(state.step).toMatchObject({ retype: { status: 'open' } });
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

  it.each([reveal, skip])('drops the earlier result on $type', (action) => {
    const compare = vi.fn<CompareAnswer>().mockReturnValue(ambiguous);
    const heard: Quiz = { type: 'recall', target: 'te-anna', prompt: 'audio' };
    const { state } = run(quizzes(heard), [say('typed'), action], createLessonEngine(compare));

    expect(state.step).toMatchObject({ lastResult: null });
  });

  it('asks again after a wrong-script answer, each time', () => {
    const wrongScript: AnswerResult = { kind: 'wrong-script' };

    expect(withResults(wrongScript, wrongScript, wrongScript).state.step).toMatchObject({
      outcome: null,
      attempts: 3,
      ambiguousCount: 0,
    });
  });
});

describe('look-back', () => {
  const lookBack: Action = { type: 'look-back' };
  const reviews = (events: EngineEvent[]) =>
    events.flatMap((e) => (e.type === 'review' ? [`${e.item} ${e.outcome}`] : []));

  it('counts an open choice step as a hint, keeps it open and shows nothing', () => {
    const { state, events } = run(quizzes(recognition), [lookBack]);
    expect(state.step).toMatchObject({ hinted: true, outcome: null, chosen: null });
    expect(reviews(events)).toEqual(['te-amma hint']);
    expect(availableActions(state.step)).toEqual(['answer', 'reveal']);
  });

  it.each([say('te-amma'), say('te-akka'), reveal])(
    'keeps the outcome hint and makes no second record after %o',
    (action) => {
      const { state, events } = run(quizzes(recognition), [lookBack, action]);
      expect(state.step).toMatchObject({ outcome: 'hint' });
      expect(reviews(events)).toEqual(['te-amma hint']);
      expect(state.results).toHaveLength(1);
    },
  );

  it('records one hint for two look-backs', () => {
    expect(reviews(run(quizzes(recognition), [lookBack, lookBack]).events)).toHaveLength(1);
  });

  it('keeps hint for a recall answer, and still asks again for the wrong script', () => {
    const wrongScript = createLessonEngine((input) =>
      input === 'x' ? { kind: 'wrong-script' } : { kind: 'exact' },
    );
    const asked = run(quizzes(recall), [lookBack, say('x')], wrongScript);
    expect(asked.state.step).toMatchObject({ outcome: null, attempts: 1 });
    const answered = run(quizzes(recall), [lookBack, say('x'), say('y')], wrongScript);
    expect(answered.state.step).toMatchObject({ outcome: 'hint' });
    expect(reviews(answered.events)).toEqual(['te-anna hint']);
  });

  it('gives each open pair of a matching step a hint, and the step can still be finished', () => {
    const { state, events } = run(quizzes(matching), [
      pair('te-amma', 'te-amma'),
      lookBack,
      pair('te-akka', 'te-akka'),
      pair('te-anna', 'te-anna'),
    ]);
    expect(reviews(events)).toEqual(['te-amma correct', 'te-akka hint', 'te-anna hint']);
    expect(state.step).toMatchObject({ closed: true, hinted: true });
  });

  it('does not turn a hinted audio step into a skip', () => {
    const { state, events } = run(quizzes(matching), [lookBack, skip]);
    expect(state.step).toMatchObject({ closed: true });
    expect(state.results.map((r) => r.outcome)).toEqual(['hint', 'hint', 'hint']);
    expect(reviews(events)).toHaveLength(3);
  });

  it('does nothing on a step that is answered or not scored', () => {
    const answered = run(quizzes(recognition), [reveal]).state;
    expect(engine.advance(answered, lookBack).state).toBe(answered);
    const words = engine.startLesson(fixtureInput()).state;
    expect(engine.advance(words, lookBack).state).toBe(words);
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
    { type: 'look-back' },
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

  /** The state and events after the start and after each action. */
  function trace(input: LessonInput, taken: Action[]) {
    const results = [engine.startLesson(input)];
    for (const action of taken) {
      results.push(engine.advance(results[results.length - 1]!.state, action));
    }
    return results;
  }

  // 100 seeds with deep clones and deep comparisons are slow on a loaded machine (bead mt3 tracks this).
  it('gives the same states and events for the same input and answers', () => {
    for (let seed = 0; seed < 100; seed++) {
      const input = fixtureInput({ seed, dueReviews });
      const taken = randomRun(seed);

      expect(trace(structuredClone(input), structuredClone(taken))).toEqual(trace(input, taken));
    }
  }, 60_000);

  it('gives the same score and review events when only the seed differs', () => {
    // The seed changes the order on the screen, and nothing that counts.
    const counted = ({ state, events }: ReturnType<typeof engine.startLesson>) => ({
      position: state.position,
      score: scoreOf(state),
      results: state.results,
      events,
    });
    for (let seed = 0; seed < 100; seed++) {
      const taken = randomRun(seed);
      const a = trace(fixtureInput({ seed, dueReviews }), taken);
      const b = trace(fixtureInput({ seed: seed + 1000, dueReviews }), taken);

      expect(b.map(counted)).toEqual(a.map(counted));
    }
  }, 60_000);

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

describe('typing outcomes', () => {
  const typing: Quiz = { type: 'typing', target: 'te-anna', prompt: 'gloss' };
  const lookBack: Action = { type: 'look-back' };
  const withResults = (...results: AnswerResult[]) => {
    const compare = vi.fn<CompareAnswer>();
    for (const result of results) compare.mockReturnValueOnce(result);
    return {
      compare,
      ...run(
        quizzes(typing),
        results.map(() => say('typed')),
        createLessonEngine(compare),
      ),
    };
  };

  it('has the state of a recall step, and compares script only', () => {
    const { compare, state } = withResults({ kind: 'exact' });

    expect(state.step).toMatchObject({ kind: 'recall', quiz: typing, outcome: 'correct' });
    expect(compare.mock.calls[0]![3]).toMatchObject({ allowRomanized: false });
  });

  it.each<[AnswerResult, string]>([
    [{ kind: 'exact' }, 'correct'],
    [{ kind: 'variant', matched: 'అన్న' }, 'correct'],
    [{ kind: 'near', expected: 'అన్న', diff: [] }, 'wrong'],
    [{ kind: 'wrong', expected: 'అన్న', diff: [] }, 'wrong'],
  ])('maps %j to an outcome and makes no review record and no result', (result, outcome) => {
    const { state, events } = withResults(result);

    expect(state.step).toMatchObject({ outcome });
    expect(state.results).toEqual([]);
    expect(events.map((e) => e.type)).toEqual(['lesson.started']);
    expect(scoreOf(state)).toEqual({ correct: 0, wrong: 0, hint: 0, skipped: 0 });
  });

  it('asks again for a wrong-script answer, each time', () => {
    const { state } = withResults({ kind: 'wrong-script' }, { kind: 'wrong-script' });

    expect(state.step).toMatchObject({ outcome: null, attempts: 2 });
  });

  it('counts a reveal as a hint, still with no record', () => {
    const { state, events } = run(quizzes(typing), [reveal]);

    expect(state.step).toMatchObject({ outcome: 'hint' });
    expect(state.results).toEqual([]);
    expect(events).toHaveLength(1);
  });

  it('keeps hint after a look-back, and makes no record', () => {
    const { state, events } = run(quizzes(typing), [lookBack, say('అన్న')]);

    expect(state.step).toMatchObject({ outcome: 'hint', hinted: true });
    expect(events).toHaveLength(1);
  });

  it('skips a step with an audio prompt, and has no skip for a gloss prompt', () => {
    const heard: Quiz = { ...typing, prompt: 'audio' };

    expect(hasAudioFacet(heard)).toBe(true);
    expect(run(quizzes(heard), [skip]).state.step).toMatchObject({ outcome: 'skipped' });
    expect(run(quizzes(typing), [skip]).state.step).toMatchObject({ outcome: null });
  });

  it('takes the typed form as the answer facet', () => {
    expect(quizFacets(typing)).toEqual({ prompt: 'gloss', answer: 'script' });
  });

  it('is in the answer pool, so a recall of a sibling spelling is still ambiguous', () => {
    const steps = quizzes({ type: 'recall', target: 'te-amma', prompt: 'gloss' }, typing);
    const { state } = run(steps, [say('anna')]);

    expect(state.step).toMatchObject({ lastResult: { kind: 'ambiguous' } });
  });
});

describe('retype after a miss', () => {
  const typing: Quiz = { type: 'typing', target: 'te-anna', prompt: 'gloss' };
  const exact: AnswerResult = { kind: 'exact' };
  const variant: AnswerResult = { kind: 'variant', matched: 'anna' };
  const near: AnswerResult = { kind: 'near', expected: 'అన్న', diff: [] };
  const wrong: AnswerResult = { kind: 'wrong', expected: 'అన్న', diff: [] };
  const wrongScript: AnswerResult = { kind: 'wrong-script' };
  const fits: AnswerResult = { kind: 'ambiguous', siblings: ['x'], inTarget: true };
  const other: AnswerResult = { kind: 'ambiguous', siblings: ['x'], inTarget: false };

  /** A compare that gives each result in turn. */
  function scripted(...results: AnswerResult[]) {
    const compare = vi.fn<CompareAnswer>();
    for (const result of results) compare.mockReturnValueOnce(result);
    return { compare, using: createLessonEngine(compare) };
  }
  const miss = (quiz: Quiz = recall, ...retypes: AnswerResult[]) => {
    const { using } = scripted(wrong, ...retypes);
    return {
      using,
      ...run(quizzes(quiz), [say('typed'), ...retypes.map(() => say('again'))], using),
    };
  };
  const retypeOf = (state: EngineState) =>
    state.step?.kind === 'recall' ? state.step.retype : undefined;

  it.each([
    ['near', [near]],
    ['wrong', [wrong]],
    ['a second ambiguous answer', [other, other]],
  ] as const)('asks for a retype after %s', (_, results) => {
    for (const quiz of [recall, typing]) {
      const { using } = scripted(...results);
      const { state } = run(
        quizzes(quiz),
        results.map(() => say('typed')),
        using,
      );
      expect(retypeOf(state)).toEqual({ status: 'open', misses: 0, lastResult: null });
    }
  });

  it('asks for a retype after "Show answer", and not after a skip', () => {
    const heard: Quiz = { type: 'recall', target: 'te-anna', prompt: 'audio' };
    expect(retypeOf(run(quizzes(heard), [reveal]).state)).toMatchObject({ status: 'open' });
    expect(retypeOf(run(quizzes(heard), [skip]).state)).toBeUndefined();
    expect(retypeOf(run(quizzes(heard), [{ type: 'look-back' }, skip]).state)).toBeUndefined();
  });

  it.each([exact, variant])('asks for none after $kind, also on a hinted step', (result) => {
    for (const before of [[], [{ type: 'look-back' } as const]]) {
      const { using } = scripted(result);
      const { state } = run(quizzes(recall), [...before, say('typed')], using);
      expect(retypeOf(state)).toBeUndefined();
      expect(canContinue(state.step!)).toBe(true);
    }
  });

  it('asks for a retype after a miss on a hinted step', () => {
    const { using } = scripted(wrong);
    const { state } = run(quizzes(recall), [{ type: 'look-back' }, say('typed')], using);
    expect(state.step).toMatchObject({ outcome: 'hint', retype: { status: 'open' } });
  });

  it.each([other, wrongScript])('asks for none while the first $kind answer asks again', (r) => {
    const { using } = scripted(r);
    expect(retypeOf(run(quizzes(recall), [say('typed')], using).state)).toBeUndefined();
  });

  it('gives exactly one review event for a miss and a right retype, and the same score', () => {
    const without = miss();
    const after = miss(recall, exact);
    expect(after.events.filter((e) => e.type === 'review')).toMatchObject([{ outcome: 'wrong' }]);
    expect(after.events).toEqual(without.events);
    expect(after.state.results).toEqual(without.state.results);
    expect(scoreOf(after.state)).toEqual({ correct: 0, wrong: 1, hint: 0, skipped: 0 });
    // The first answer stays.
    expect(after.state.step).toMatchObject({ outcome: 'wrong', lastResult: wrong, attempts: 1 });
  });

  it('gives no review event on a typing step', () => {
    const { events, state } = miss(typing, wrong, exact);
    expect(events.filter((e) => e.type === 'review')).toEqual([]);
    expect(state.results).toEqual([]);
  });

  it.each([exact, variant, fits])('takes $kind as right', (result) => {
    const { state } = miss(recall, result);
    expect(retypeOf(state)).toEqual({ status: 'right', misses: 0, lastResult: result });
  });

  it.each([near, wrong, other, wrongScript])('counts $kind as a check with no match', (result) => {
    const { state } = miss(recall, result);
    expect(retypeOf(state)).toEqual({ status: 'open', misses: 1, lastResult: result });
  });

  it('counts an empty field, and does not compare it', () => {
    const { compare, using } = scripted(wrong);
    const { state } = run(quizzes(recall), [say('typed'), say(' \u200b ')], using);
    expect(retypeOf(state)).toEqual({ status: 'open', misses: 1, lastResult: null });
    expect(compare).toHaveBeenCalledTimes(1);
  });

  it('compares the retype as the first answer', () => {
    const { compare, using } = scripted(wrong, exact);
    run(quizzes(typing), [say('typed'), say('typed')], using);
    expect(compare.mock.calls[1]).toEqual(compare.mock.calls[0]);
  });

  it('goes on after one check with no match, and after a right retype', () => {
    const fresh = miss();
    expect(canContinue(fresh.state.step!)).toBe(false);
    expect(availableActions(fresh.state.step)).toEqual(['answer']);
    expect(fresh.using.advance(fresh.state, next).state).toBe(fresh.state);
    expect(isOpen(fresh.state.step)).toBe(false);

    const once = miss(recall, wrong);
    expect(availableActions(once.state.step)).toEqual(['continue', 'answer']);
    expect(once.using.advance(once.state, next).state.position).toBe(1);

    const right = miss(recall, exact);
    expect(availableActions(right.state.step)).toEqual(['continue']);
    expect(right.using.advance(right.state, say('x')).state).toBe(right.state);
  });

  it('closes after 3 checks with no match', () => {
    const { state, using } = miss(recall, wrong, wrong, wrong);
    expect(retypeOf(state)).toMatchObject({ status: 'closed', misses: 3 });
    expect(availableActions(state.step)).toEqual(['continue']);
    expect(using.advance(state, say('x')).state).toBe(state);
  });

  it.each<Action>([skip, reveal, { type: 'look-back' }])('ignores $type', (action) => {
    const { state, using } = miss({ type: 'recall', target: 'te-anna', prompt: 'audio' });
    expect(using.advance(state, action).state).toBe(state);
  });
});
