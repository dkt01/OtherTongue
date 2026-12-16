/**
 * The "Quiz letters as names" setting in the player (ADR-0010 section 5, rule 13). Assistive
 * technology gets one English name for each code point in place of the Telugu text of a script
 * facet, until the step has its result.
 */
import { getContext, setContext } from 'svelte';
import type { EngineState, Quiz, StepState } from '../lesson/types';

/** The names of the code points of a text, as one line. */
export type Speller = (script: string) => string;

type LetterName = (ch: string) => { text: string } | undefined;

/** A space is "space". A content test makes sure that each code point of a quiz item has a name. */
export function spell(script: string, letterName: LetterName): string {
  return Array.from(script, (ch) =>
    ch === ' ' ? 'space' : (letterName(ch)?.text ?? 'unknown letter'),
  ).join(', ');
}

/** The names table loads on demand, so it is not in the app shell (keyboard spec section 8.2). */
export async function loadSpeller(): Promise<Speller> {
  const { letterName } = await import('@othertongue/lang-te/keyboard');
  return (script) => spell(script, letterName);
}

/** True for a scored step with a `script` facet: the scope of the setting. */
export function isScriptQuiz(quiz: Quiz): boolean {
  switch (quiz.type) {
    case 'recognition':
      return quiz.prompt === 'script' || quiz.answer === 'script';
    case 'listening':
      return quiz.answer === 'script';
    case 'matching':
      return quiz.left === 'script' || quiz.right === 'script';
    default:
      return false;
  }
}

/** True once the step shows its result. A skipped step has none. */
export function hasResult(step: StepState): boolean {
  if (step.kind === 'matching') {
    return step.closed && Object.values(step.outcomes).some((o) => o !== 'skipped');
  }
  return 'outcome' in step && step.outcome !== null && step.outcome !== 'skipped';
}

/** The notice comes before the first such step. A `present` step counts. */
export function showsScript(step: StepState | null): boolean {
  if (!step) return false;
  return step.kind === 'present' || ('quiz' in step && isScriptQuiz(step.quiz));
}

/** The items that the lesson has presented before the current step, each one time. */
export function presentedItems({ steps, position }: EngineState): string[] {
  const refs = steps.slice(0, position).flatMap((s) => (s.kind === 'present' ? s.items : []));
  return [...new Set(refs)];
}

const KEY = Symbol('letter-names');

/** The names of a text while the setting is on, else null. The getter keeps it reactive. */
type Naming = (script: string) => string | null;

export const setLetterNaming = (naming: Naming) => setContext(KEY, naming);

export function getLetterNaming(): Naming {
  return getContext<Naming | undefined>(KEY) ?? (() => null);
}

/** For a test that mounts one component of the player. */
export const letterNamingContext = (naming: Naming) => new Map([[KEY, naming]]);
