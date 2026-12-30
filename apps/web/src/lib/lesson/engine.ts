/**
 * The lesson engine (ADR-0010 section 10): a pure state machine with no UI and no I/O.
 * It has no clock, no network, no storage and no `Math.random`. It never changes a state that it
 * gets. Load it with the lesson route chunk, not with the app shell.
 *
 * An action that does not fit the current step (for example a second tap on "Continue") returns the
 * same state object and no events.
 */
import { compareRecall, recallCompareCalls } from './answers';
import { seededRandom, shuffle } from './random';
import { indexRecords, missingRefs } from './refs';
import type {
  Action,
  AnswerResult,
  CompareAnswer,
  ContentRecord,
  DueReviewStep,
  EngineResult,
  EngineState,
  Facet,
  LessonInput,
  Outcome,
  Quiz,
  Retype,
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
    case 'typing':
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
      return step.outcome !== null;
    case 'recall':
      // With an open retype, the first check with no match gives "Continue without typing".
      return step.outcome !== null && !(step.retype?.status === 'open' && step.retype.misses === 0);
    case 'matching':
      return step.closed;
    case 'tracing':
      return false;
  }
}

/** True for a scored step that can still take an answer. */
export function isOpen(step: StepState | null): boolean {
  if (!step) return false;
  if (step.kind === 'choice' || step.kind === 'recall') return step.outcome === null;
  return step.kind === 'matching' && !step.closed;
}

/** True while the step asks for the right answer (docs/specs/lessons.md, "Retype after a miss"). */
export function isRetyping(step: StepState | null): boolean {
  return step?.kind === 'recall' && step.retype?.status === 'open';
}

/** The checks with no match after which the retype closes. */
export const RETYPE_TRIES = 3;

const newRetype = (): Retype => ({ status: 'open', misses: 0, lastResult: null });

/** The action types that do something on this step now. */
export function availableActions(step: StepState | null): Action['type'][] {
  if (!step) return [];
  const actions: Action['type'][] = [];
  if (canContinue(step)) actions.push('continue');
  if (step.kind === 'tracing') actions.push('done');
  if (isRetyping(step)) actions.push('answer');
  if (isOpen(step)) {
    actions.push('answer', 'reveal');
    if (!('hinted' in step && step.hinted)) actions.push('look-back');
    if ('quiz' in step && hasAudioFacet(step.quiz)) actions.push('skip');
  }
  return actions;
}

export type Score = Record<Outcome, number>;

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

  // 0x9e3779b1 is 2^32 / the golden ratio. It spreads the positions over the seed space.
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
    case 'typing':
      return {
        kind: 'recall',
        quiz,
        attempts: 0,
        ambiguousCount: 0,
        lastResult: null,
        outcome: null,
      };
    case 'matching': {
      const left = shuffle(quiz.pairs, random);
      let right = shuffle(quiz.pairs, random);
      // Two equal columns give the answers away. The size test stops a loop on bad content.
      while (new Set(left).size > 1 && right.every((ref, i) => ref === left[i])) {
        right = shuffle(quiz.pairs, random);
      }
      return {
        kind: 'matching',
        quiz,
        left,
        right,
        matched: [],
        outcomes: {},
        lastAttempt: null,
        closed: false,
      };
    }
    case 'tracing':
      return { kind: 'tracing', quiz };
  }
}

/**
 * The due reviews that resolve, and the missing IDs of the others. The caller uses it before
 * `startLesson`, so that a missing due-review ref does not stop the lesson.
 */
export function resolvableDueReviews(
  dueReviews: readonly DueReviewStep[],
  records: readonly ContentRecord[],
): { dueReviews: DueReviewStep[]; missingRefs: string[] } {
  const index = indexRecords(records);
  const checked = dueReviews.map((step) => ({ step, missing: missingRefs(step, index) }));
  return {
    dueReviews: checked.filter((c) => c.missing.length === 0).map((c) => c.step),
    missingRefs: [...new Set(checked.flatMap((c) => c.missing))],
  };
}

export function startLesson(input: LessonInput): EngineResult {
  const { lesson, records, dueReviews, seed } = input;
  const steps: Step[] = [...dueReviews, ...lesson.steps];
  const index = indexRecords(records);
  // The end screen lists the new items, so they need records also when no step uses them.
  const missing = [
    ...new Set([
      ...steps.flatMap((step) => missingRefs(step, index)),
      ...lesson.new_items.filter((ref) => !index.items.has(ref)),
    ]),
  ];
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

/** The prompt and answer facets of a scored quiz, as the review record keeps them. */
export function quizFacets(quiz: Exclude<Quiz, { type: 'tracing' }>): {
  prompt: Facet;
  answer: Facet;
} {
  switch (quiz.type) {
    case 'recognition':
      return { prompt: quiz.prompt, answer: quiz.answer };
    case 'recall':
    case 'typing':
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
  // A typing step has an outcome, but no result entry and no review record (ADR-0010 section 5,
  // rule 14). So it is not in the score, the end summary or the progress counts.
  const quiz = step.quiz;
  if (quiz.type === 'typing') return { state: { ...state, step }, events: [] };
  const results: StepResult[] = outcomes.map((o) => ({ step: state.position, ...o }));
  const events: ReviewEvent[] = [];
  for (const { item, outcome } of outcomes) {
    if (outcome === 'skipped') continue;
    events.push({
      type: 'review',
      lessonId: state.lessonId,
      item,
      quizType: quiz.type,
      ...quizFacets(quiz),
      outcome,
    });
  }
  return { state: { ...state, step, results: [...state.results, ...results] }, events };
}

/** Ends an open scored step with `hint` (reveal) or `skipped`. */
function giveUp(state: EngineState, step: StepState, outcome: 'hint' | 'skipped'): EngineResult {
  if (step.kind === 'choice' || step.kind === 'recall') {
    if (step.outcome !== null) return unchanged(state);
    // A step that already counts as a hint keeps that outcome and its one record.
    const final = step.hinted ? 'hint' : outcome;
    // An earlier `ambiguous` or `wrong-script` result no longer describes the step.
    // "Show answer" asks for a retype. A skip does not, also on a hinted step.
    const ended =
      step.kind === 'choice'
        ? { ...step, outcome: final }
        : {
            ...step,
            lastResult: null,
            outcome: final,
            ...(outcome === 'hint' && { retype: newRetype() }),
          };
    return settle(state, ended, step.hinted ? [] : [{ item: step.quiz.target, outcome }]);
  }
  if (step.kind === 'matching') {
    if (step.closed) return unchanged(state);
    // A pair that already has an outcome keeps it.
    const open = step.quiz.pairs.filter((ref) => !Object.hasOwn(step.outcomes, ref));
    const outcomes = { ...step.outcomes };
    for (const ref of open) outcomes[ref] = outcome;
    return settle(
      state,
      { ...step, outcomes, lastAttempt: null, closed: true },
      open.map((item) => ({ item, outcome })),
    );
  }
  return unchanged(state);
}

/** Marks an open scored step as `hint`. The step stays open, and nothing is shown. */
function lookBack(state: EngineState, step: StepState): EngineResult {
  if (step.kind === 'choice' || step.kind === 'recall') {
    if (step.outcome !== null || step.hinted) return unchanged(state);
    return settle(state, { ...step, hinted: true }, [{ item: step.quiz.target, outcome: 'hint' }]);
  }
  if (step.kind === 'matching') {
    if (step.closed || step.hinted) return unchanged(state);
    const open = step.quiz.pairs.filter((ref) => !Object.hasOwn(step.outcomes, ref));
    const outcomes = { ...step.outcomes };
    for (const ref of open) outcomes[ref] = 'hint';
    return settle(
      state,
      { ...step, outcomes, hinted: true },
      open.map((item) => ({ item, outcome: 'hint' })),
    );
  }
  return unchanged(state);
}

function unchanged(state: EngineState): EngineResult {
  return { state, events: [] };
}

type AnswerValue = Extract<Action, { type: 'answer' }>['value'];
type Of<K extends StepState['kind']> = Extract<StepState, { kind: K }>;

function answerChoice(state: EngineState, step: Of<'choice'>, value: AnswerValue): EngineResult {
  if (step.outcome !== null || typeof value !== 'string' || !step.options.includes(value)) {
    return unchanged(state);
  }
  const graded: Outcome = value === step.quiz.target ? 'correct' : 'wrong';
  const outcome: Outcome = step.hinted ? 'hint' : graded;
  return settle(
    state,
    { ...step, chosen: value, outcome },
    step.hinted ? [] : [{ item: step.quiz.target, outcome }],
  );
}

/** Nothing but spaces and invisible format characters, for example a zero-width space. */
const isBlank = (text: string) => text.replace(/[\s\p{Cf}]/gu, '') === '';

/** The compare of the first answer and of each retype. */
function compare(
  state: EngineState,
  step: Of<'recall'>,
  value: string,
  compareAnswer: CompareAnswer,
): AnswerResult {
  const calls = recallCompareCalls(step.quiz, state.steps, indexRecords(state.records));
  return compareRecall(compareAnswer, value, calls);
}

/** One "Check" of the retype. It makes no review record, no result entry and no event. */
function answerRetype(
  state: EngineState,
  step: Of<'recall'>,
  value: string,
  compareAnswer: CompareAnswer,
): EngineResult {
  const retype = step.retype;
  if (retype?.status !== 'open') return unchanged(state);
  const result = isBlank(value) ? null : compare(state, step, value, compareAnswer);
  // The right answer is in view, so a spelling that also fits the target is right.
  const right =
    result?.kind === 'exact' ||
    result?.kind === 'variant' ||
    (result?.kind === 'ambiguous' && result.inTarget);
  const misses = right ? retype.misses : retype.misses + 1;
  const status = right ? 'right' : misses >= RETYPE_TRIES ? 'closed' : 'open';
  const next = { ...step, retype: { status, misses, lastResult: result } satisfies Retype };
  return { state: { ...state, step: next }, events: [] };
}

function answerRecall(
  state: EngineState,
  step: Of<'recall'>,
  value: AnswerValue,
  compareAnswer: CompareAnswer,
): EngineResult {
  if (typeof value !== 'string') return unchanged(state);
  if (step.outcome !== null) return answerRetype(state, step, value, compareAnswer);
  if (isBlank(value)) return unchanged(state);
  const result = compare(state, step, value, compareAnswer);
  const attempts = step.attempts + 1;
  const ambiguousCount = step.ambiguousCount + (result.kind === 'ambiguous' ? 1 : 0);
  let outcome: Outcome | null = null;
  if (result.kind === 'exact' || result.kind === 'variant') outcome = 'correct';
  else if (result.kind === 'near' || result.kind === 'wrong') outcome = 'wrong';
  else if (result.kind === 'ambiguous' && ambiguousCount >= 2) outcome = 'hint';
  // `wrong-script`, and the first `ambiguous` answer, ask again with no outcome.
  // The answer decides, not the outcome: a hinted step also ends with `hint` after a right answer.
  const missed =
    result.kind === 'near' ||
    result.kind === 'wrong' ||
    (result.kind === 'ambiguous' && outcome !== null);
  if (outcome && step.hinted) outcome = 'hint';
  return settle(
    state,
    {
      ...step,
      attempts,
      ambiguousCount,
      lastResult: result,
      outcome,
      ...(missed && { retype: newRetype() }),
    },
    outcome && !step.hinted ? [{ item: step.quiz.target, outcome }] : [],
  );
}

function answerMatching(
  state: EngineState,
  step: Of<'matching'>,
  value: AnswerValue,
): EngineResult {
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

function answer(
  state: EngineState,
  step: StepState,
  value: AnswerValue,
  compareAnswer: CompareAnswer,
): EngineResult {
  switch (step.kind) {
    case 'choice':
      return answerChoice(state, step, value);
    case 'recall':
      return answerRecall(state, step, value, compareAnswer);
    case 'matching':
      return answerMatching(state, step, value);
    default:
      return unchanged(state);
  }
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
    case 'look-back':
      return lookBack(state, step);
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
