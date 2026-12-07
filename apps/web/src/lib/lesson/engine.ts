/**
 * The lesson engine (ADR-0010 section 10): a pure state machine with no UI and no I/O.
 * It has no clock, no network, no storage and no `Math.random`. It never changes a state that it
 * gets. Load it with the lesson route chunk, not with the app shell.
 *
 * An action that does not fit the current step (for example a second tap on "Continue") returns the
 * same state object and no events.
 */
import { recallCompareArgs } from './answers';
import { seededRandom, shuffle } from './random';
import { indexRecords, missingRefs } from './refs';
import type {
  Action,
  CompareAnswer,
  EngineResult,
  EngineState,
  Facet,
  LessonInput,
  Outcome,
  Quiz,
  ReviewEvent,
  Step,
  StepResult,
  StepState,
} from './types';

/** The lesson cannot start. `missingRefs` lists the IDs to log; it is empty for a lesson with no steps. */
export class LessonInputError extends Error {
  readonly missingRefs: string[];

  constructor(message: string, missing: string[] = []) {
    super(message);
    this.name = 'LessonInputError';
    this.missingRefs = missing;
  }
}

/** True if the step has an audio facet. Such a step offers a skip (section 5, rule 8). */
export function hasAudioFacet(quiz: Quiz): boolean {
  switch (quiz.type) {
    case 'recognition':
      return quiz.prompt === 'audio' || quiz.answer === 'audio';
    case 'recall':
      return quiz.prompt === 'audio';
    case 'listening':
      return true;
    case 'matching':
      return quiz.left === 'audio' || quiz.right === 'audio';
    case 'tracing':
      return false;
  }
}

/** True when `continue` moves to the next step. A tracing step ends with `done` instead. */
export function canContinue(step: StepState): boolean {
  switch (step.kind) {
    case 'present':
    case 'note':
      return true;
    case 'choice':
    case 'recall':
      return step.outcome !== null;
    case 'matching':
      return step.closed;
    case 'tracing':
      return false;
  }
}

export interface Score {
  correct: number;
  wrong: number;
  hint: number;
  skipped: number;
}

/** The count of each outcome so far. v1 has no pass mark. */
export function scoreOf(state: EngineState): Score {
  const score: Score = { correct: 0, wrong: 0, hint: 0, skipped: 0 };
  for (const result of state.results) score[result.outcome] += 1;
  return score;
}

/** The state of a step when the learner arrives. The order depends only on the seed and position. */
function enterStep(step: Step, seed: number, position: number): StepState {
  if (step.kind === 'present') {
    return {
      kind: 'present',
      items: step.items,
      sayAloud: step.say_aloud,
      romanization: step.romanization ?? 'show',
      fonts: step.fonts ?? [],
    };
  }
  if (step.kind === 'note') return { kind: 'note', note: step.note };

  const random = seededRandom((seed ^ Math.imul(position + 1, 0x9e3779b1)) >>> 0);
  const quiz = step.quiz;
  switch (quiz.type) {
    case 'recognition':
    case 'listening':
      return {
        kind: 'choice',
        quiz,
        options: shuffle([quiz.target, ...quiz.choices], random),
        chosen: null,
        outcome: null,
      };
    case 'recall':
      return { kind: 'recall', quiz, ambiguousCount: 0, lastResult: null, outcome: null };
    case 'matching':
      return {
        kind: 'matching',
        quiz,
        left: shuffle(quiz.pairs, random),
        right: shuffle(quiz.pairs, random),
        matched: [],
        outcomes: {},
        lastAttempt: null,
        closed: false,
      };
    case 'tracing':
      return { kind: 'tracing', quiz };
  }
}

export function startLesson(input: LessonInput): EngineResult {
  const { lesson, records, dueReviews, seed } = input;
  const steps: Step[] = [...dueReviews, ...lesson.steps];
  const index = indexRecords(records);
  const missing = [...new Set(steps.flatMap((step) => missingRefs(step, index)))];
  if (missing.length > 0) {
    throw new LessonInputError(`Lesson ${lesson.id} has missing refs`, missing);
  }
  const first = steps[0];
  if (!first) throw new LessonInputError(`Lesson ${lesson.id} has no steps`);

  return {
    state: {
      lessonId: lesson.id,
      records,
      steps,
      seed,
      position: 0,
      step: enterStep(first, seed, 0),
      results: [],
    },
    events: [{ type: 'lesson.started', lessonId: lesson.id }],
  };
}

function nextStep(state: EngineState): EngineResult {
  const position = state.position + 1;
  const next = state.steps[position];
  return {
    state: { ...state, position, step: next ? enterStep(next, state.seed, position) : null },
    events: next ? [] : [{ type: 'lesson.completed', lessonId: state.lessonId }],
  };
}

function facets(quiz: Exclude<Quiz, { type: 'tracing' }>): { prompt: Facet; answer: Facet } {
  switch (quiz.type) {
    case 'recognition':
      return { prompt: quiz.prompt, answer: quiz.answer };
    case 'recall':
      // The typed form (section 10, rule 7).
      return { prompt: quiz.prompt, answer: 'script' };
    case 'listening':
      return { prompt: 'audio', answer: quiz.answer };
    case 'matching':
      return { prompt: quiz.left, answer: quiz.right };
  }
}

/** Sets the new step state, and records each new outcome. A skip gives no review record. */
function settle(
  state: EngineState,
  step: Extract<StepState, { kind: 'choice' | 'recall' | 'matching' }>,
  outcomes: { item: string; outcome: Outcome }[],
): EngineResult {
  const results: StepResult[] = outcomes.map((o) => ({ step: state.position, ...o }));
  const events: ReviewEvent[] = [];
  for (const { item, outcome } of outcomes) {
    if (outcome === 'skipped') continue;
    events.push({
      type: 'review',
      lessonId: state.lessonId,
      item,
      quizType: step.quiz.type,
      ...facets(step.quiz),
      outcome,
    });
  }
  return { state: { ...state, step, results: [...state.results, ...results] }, events };
}

/** Ends an open scored step with `hint` (reveal) or `skipped`. */
function giveUp(state: EngineState, step: StepState, outcome: 'hint' | 'skipped'): EngineResult {
  if (step.kind === 'choice' || step.kind === 'recall') {
    if (step.outcome !== null) return unchanged(state);
    return settle(state, { ...step, outcome }, [{ item: step.quiz.target, outcome }]);
  }
  if (step.kind === 'matching') {
    if (step.closed) return unchanged(state);
    // A pair that already has an outcome keeps it.
    const open = step.quiz.pairs.filter((ref) => !Object.hasOwn(step.outcomes, ref));
    const outcomes = { ...step.outcomes };
    for (const ref of open) outcomes[ref] = outcome;
    return settle(
      state,
      { ...step, outcomes, closed: true },
      open.map((item) => ({ item, outcome })),
    );
  }
  return unchanged(state);
}

function unchanged(state: EngineState): EngineResult {
  return { state, events: [] };
}

function answer(
  state: EngineState,
  step: StepState,
  value: Extract<Action, { type: 'answer' }>['value'],
  compareAnswer: CompareAnswer,
): EngineResult {
  if (step.kind === 'choice') {
    if (step.outcome !== null || typeof value !== 'string' || !step.options.includes(value)) {
      return unchanged(state);
    }
    const outcome: Outcome = value === step.quiz.target ? 'correct' : 'wrong';
    return settle(state, { ...step, chosen: value, outcome }, [
      { item: step.quiz.target, outcome },
    ]);
  }

  if (step.kind === 'recall') {
    if (step.outcome !== null || typeof value !== 'string' || value.trim() === '') {
      return unchanged(state);
    }
    const args = recallCompareArgs(step.quiz, state.steps, indexRecords(state.records));
    const result = compareAnswer(value, args.expected, args.accepted, args.opts);
    const ambiguousCount = step.ambiguousCount + (result.kind === 'ambiguous' ? 1 : 0);
    let outcome: Outcome | null = null;
    if (result.kind === 'exact' || result.kind === 'variant') outcome = 'correct';
    else if (result.kind === 'near' || result.kind === 'wrong') outcome = 'wrong';
    else if (result.kind === 'ambiguous' && ambiguousCount >= 2) outcome = 'hint';
    // `wrong-script`, and the first `ambiguous` answer, ask again with no outcome.
    return settle(
      state,
      { ...step, ambiguousCount, lastResult: result, outcome },
      outcome ? [{ item: step.quiz.target, outcome }] : [],
    );
  }

  if (step.kind === 'matching') {
    if (step.closed || typeof value === 'string') return unchanged(state);
    const { left, right } = value;
    const open = (ref: string) => step.quiz.pairs.includes(ref) && !step.matched.includes(ref);
    if (!open(left) || !open(right)) return unchanged(state);

    const correct = left === right;
    const matched = correct ? [...step.matched, left] : step.matched;
    // Only the first try from a left side gives its outcome.
    const first = !Object.hasOwn(step.outcomes, left);
    const outcome: Outcome = correct ? 'correct' : 'wrong';
    return settle(
      state,
      {
        ...step,
        matched,
        outcomes: first ? { ...step.outcomes, [left]: outcome } : step.outcomes,
        lastAttempt: { left, right, correct },
        closed: matched.length === step.quiz.pairs.length,
      },
      first ? [{ item: left, outcome }] : [],
    );
  }

  return unchanged(state);
}

function advanceWith(
  compareAnswer: CompareAnswer,
  state: EngineState,
  action: Action,
): EngineResult {
  const step = state.step;
  if (!step) return unchanged(state);
  switch (action.type) {
    case 'continue':
      return canContinue(step) ? nextStep(state) : unchanged(state);
    case 'done':
      return step.kind === 'tracing' ? nextStep(state) : unchanged(state);
    case 'answer':
      return answer(state, step, action.value, compareAnswer);
    case 'reveal':
      return giveUp(state, step, 'hint');
    case 'skip':
      return 'quiz' in step && hasAudioFacet(step.quiz)
        ? giveUp(state, step, 'skipped')
        : unchanged(state);
  }
}

export interface LessonEngine {
  startLesson(input: LessonInput): EngineResult;
  advance(state: EngineState, action: Action): EngineResult;
}

/**
 * The caller injects `compareAnswer` here, so the engine does not import `lang-te` and the state
 * stays plain JSON.
 */
export function createLessonEngine(compareAnswer: CompareAnswer): LessonEngine {
  return {
    startLesson,
    advance: (state, action) => advanceWith(compareAnswer, state, action),
  };
}
