/**
 * Types of the lesson engine (ADR-0010 sections 3, 5, 9 and 10).
 *
 * The record types list only the fields that the engine reads. A full content record has more
 * fields and is still assignable. The lesson and step types follow ADR-0010 sections 3 and 5. All
 * data types are plain JSON. `CompareAnswer` is a function and never goes into the state.
 */

// --- Content: lesson, steps and quizzes -------------------------------------------------------

export type Facet = 'script' | 'audio' | 'gloss' | 'romanization';

export interface RecognitionQuiz {
  type: 'recognition';
  target: string;
  prompt: Facet;
  answer: Facet;
  choices: string[];
}

export interface RecallQuiz {
  type: 'recall';
  target: string;
  prompt: 'gloss' | 'audio';
  accepts?: string[];
}

/** The prompt of a listening step is always audio (section 5, rule 2). */
export interface ListeningQuiz {
  type: 'listening';
  target: string;
  answer: Facet;
  choices: string[];
}

/**
 * Typing: the learner types the word in Telugu script (ADR-0010 section 5, rule 14). It has the
 * fields of recall, but it is script only and it makes no review record.
 */
export interface TypingQuiz {
  type: 'typing';
  target: string;
  prompt: 'gloss' | 'audio';
  accepts?: string[];
}

export interface MatchingQuiz {
  type: 'matching';
  pairs: string[];
  left: Facet;
  right: Facet;
}

export interface TracingQuiz {
  type: 'tracing';
  target: string;
}

export type Quiz =
  RecognitionQuiz | RecallQuiz | TypingQuiz | ListeningQuiz | MatchingQuiz | TracingQuiz;
export type QuizType = Quiz['type'];

export type RomanizationDisplay = 'show' | 'fade' | 'hide';

export interface PresentStep {
  kind: 'present';
  items: string[];
  say_aloud: boolean;
  romanization?: RomanizationDisplay;
  fonts?: string[];
}

export interface NoteStep {
  kind: 'note';
  note: string;
}

export interface QuizStep {
  kind: 'quiz';
  quiz: Quiz;
}

export type Step = PresentStep | NoteStep | QuizStep;

/** A due review is never a matching, tracing or typing step (section 7, rule 2). */
export interface DueReviewStep {
  kind: 'quiz';
  quiz: RecognitionQuiz | RecallQuiz | ListeningQuiz;
}

export interface Lesson {
  type: 'lesson';
  id: string;
  language: string;
  strand: 'speech' | 'script';
  title_en: string;
  new_items: string[];
  steps: Step[];
}

// --- Content: resolved records ----------------------------------------------------------------

export interface Spellings {
  id: string;
  script: string;
  romanization_iso15919: string;
  /** The first item is the main form. Search-only spellings are in another field. */
  romanization_casual: string[];
  accepted_spellings?: string[];
}

export interface FormRecord extends Spellings {
  kind: string;
  superseded_by?: string;
}

export interface LexemeRecord extends Spellings {
  type: 'lexeme';
  part_of_speech: string;
  forms?: FormRecord[];
}

export interface ExampleRecord extends Spellings {
  type: 'example';
}

export interface NoteRecord {
  type: 'note';
  id: string;
  items: string[];
}

export type ContentRecord = LexemeRecord | ExampleRecord | NoteRecord;

// --- Injected answer compare (keyboard.md 6.3 and 6.4) ----------------------------------------

export type AnswerResult =
  | { kind: 'exact' }
  // `alternate`: a romanized answer matched a short or colloquial form, or a word in `accepts`.
  // A Telugu answer never sets it, because the target takes every accepted script spelling.
  | { kind: 'variant'; matched: string; otherForms?: string[]; alternate?: true }
  | { kind: 'ambiguous'; siblings: string[]; inTarget: boolean }
  // The engine does not read `diff`. It keeps it for the player.
  | { kind: 'near'; expected: string; diff: unknown[] }
  | { kind: 'wrong'; expected: string; diff: unknown[] }
  | { kind: 'wrong-script' };

export interface AcceptSet {
  id: string;
  romanizations: string[];
}

export interface CompareOptions {
  allowRomanized: boolean;
  romanizations: string[];
  iso?: string;
  otherAcceptSets?: AcceptSet[];
}

/** The shape of `compareAnswer`. The result must be plain JSON, because the state keeps it. */
export type CompareAnswer = (
  input: string,
  expected: string,
  accepted: string[],
  opts: CompareOptions,
) => AnswerResult;

// --- Engine -----------------------------------------------------------------------------------

/** The caller reads the records in one transaction through the active-pack pointer. */
export interface LessonInput {
  lesson: Lesson;
  /**
   * Every lexeme, example and note that a step refers to, and every item that those notes list. A
   * form comes inside its lexeme.
   */
  records: ContentRecord[];
  /** The engine puts these before the steps of the lesson. */
  dueReviews: DueReviewStep[];
  seed: number;
}

export type Outcome = 'correct' | 'wrong' | 'hint' | 'skipped';

export interface MatchingAttempt {
  left: string;
  right: string;
}

export type Action =
  | { type: 'continue' }
  /** A choice ref, a typed recall answer, or one matching attempt. */
  | { type: 'answer'; value: string | MatchingAttempt }
  | { type: 'skip' }
  | { type: 'reveal' }
  /**
   * The learner opens an earlier step while this scored step has no answer. The step counts as a
   * hint and stays open. Nothing is shown (ADR-0010 section 10, rule 5).
   */
  | { type: 'look-back' }
  | { type: 'done' };

/**
 * The retype after a miss (docs/specs/lessons.md section 9): the learner types the right answer
 * of a `recall` or `typing` step that ended with none. It is practice. It changes no outcome.
 */
export interface Retype {
  /** `right` after a right retype, `closed` after `RETYPE_TRIES` checks with no match. */
  status: 'open' | 'right' | 'closed';
  /** The number of checks with no match. */
  misses: number;
  /** The compare result of the last retype. Null before the first one, and after an empty field. */
  lastResult: AnswerResult | null;
}

/** What the player shows for the current step. `outcome` is null while the step is open. */
export type StepState =
  | {
      kind: 'present';
      items: string[];
      sayAloud: boolean;
      romanization: RomanizationDisplay;
      fonts: string[];
    }
  | { kind: 'note'; note: string }
  | {
      kind: 'choice';
      quiz: RecognitionQuiz | ListeningQuiz;
      /** The target and the choices, in seeded order. */
      options: string[];
      chosen: string | null;
      outcome: Outcome | null;
      /** Set by `look-back`. The record is made, and a later answer gives the outcome `hint`. */
      hinted?: true;
    }
  | {
      // A `typing` step has the same state as a `recall` step (ADR-0010 section 5, rule 14).
      kind: 'recall';
      quiz: RecallQuiz | TypingQuiz;
      /** Counts every compared answer, so the player can announce a repeated result again. */
      attempts: number;
      ambiguousCount: number;
      /** The last compare result, for the feedback and for the ask-again hint. */
      lastResult: AnswerResult | null;
      outcome: Outcome | null;
      hinted?: true;
      /** Set when the step ends and asks for a retype. The fields above keep the first answer. */
      retype?: Retype;
    }
  | {
      kind: 'matching';
      quiz: MatchingQuiz;
      /** The pair refs in seeded order, one order for each side. */
      left: string[];
      right: string[];
      matched: string[];
      /** One outcome for each pair that has one, keyed by ref. */
      outcomes: Record<string, Outcome>;
      lastAttempt: (MatchingAttempt & { correct: boolean }) | null;
      closed: boolean;
      hinted?: true;
    }
  | { kind: 'tracing'; quiz: TracingQuiz };

export interface StepResult {
  /** Index in `EngineState.steps`. */
  step: number;
  item: string;
  outcome: Outcome;
}

export interface EngineState {
  lessonId: string;
  records: ContentRecord[];
  /** The due reviews, then the steps of the lesson. */
  steps: Step[];
  seed: number;
  position: number;
  /** Null when the lesson is complete. */
  step: StepState | null;
  results: StepResult[];
}

export interface ReviewEvent {
  type: 'review';
  lessonId: string;
  item: string;
  quizType: Exclude<QuizType, 'tracing' | 'typing'>;
  prompt: Facet;
  answer: Facet;
  outcome: Exclude<Outcome, 'skipped'>;
}

/**
 * Event intents. The caller stamps `occurredAt` and appends them. They are not the stored shapes:
 * `toEventInput` in `../player/record.ts` maps each intent to its stored event
 * (docs/specs/progress.md section 2, and docs/specs/spaced-repetition.md section 5).
 */
export type EngineEvent =
  | { type: 'lesson.started'; lessonId: string }
  | ReviewEvent
  | { type: 'lesson.completed'; lessonId: string };

export interface EngineResult {
  state: EngineState;
  events: EngineEvent[];
}
