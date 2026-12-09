/** The UI message catalog of the lesson player (ADR-0010 section 3, rule 2). */
import type { Facet, Outcome, StepState } from '../lesson/types';
import type { ReadingReason, Session } from './session';

export const READING_HEADING: Record<ReadingReason, string> = {
  'sound-off': 'Reading version: sound is off',
  'no-voice': 'Reading version: no Telugu voice on this device',
};

const NOUN: Record<Facet, string> = {
  script: 'word',
  gloss: 'meaning',
  romanization: 'romanization',
  audio: 'sound',
};

/** The task line, which is the `h1` of the step. */
export function heading(step: StepState, reading?: ReadingReason): string {
  if (reading) return READING_HEADING[reading];
  switch (step.kind) {
    case 'present':
      return 'New words';
    case 'note':
      return 'Note';
    case 'choice':
      return step.quiz.type === 'listening'
        ? `Listen, then choose the ${NOUN[step.quiz.answer]}`
        : `Choose the ${NOUN[step.quiz.answer]}`;
    case 'recall':
      return 'Type the word';
    case 'matching':
      return 'Match the pairs';
    case 'tracing':
      return 'Trace the letter';
  }
}

/** The heading of an earlier step says its state. The prefix is visually hidden. */
export function earlierPrefix(view: number): string {
  return `Step ${view + 1}, earlier, read only: `;
}

export const BACK_COUNTS = 'Back before you answer counts as a hint.';
export const NOW_HINT = 'This step now counts as a hint. You can still answer.';
export function lookedBack(step: number): string {
  return `You looked back before you answered step ${step}. Step ${step} now counts as a hint.`;
}

export const AUDIO_FAILED = 'Audio is not available on this device';
export const NO_AUDIO = 'No audio for this word';

/** What "Check" says when there is nothing to check. */
export function needAnswer(step: StepState): string {
  if (step.kind === 'recall') return 'Type an answer.';
  if (step.kind === 'matching') return 'Match the words first.';
  return 'Choose an answer.';
}

export const OUTCOME_TITLE: Record<Outcome, string> = {
  correct: 'Right',
  wrong: 'Not quite',
  hint: 'Counted as a hint',
  skipped: 'You skipped this step',
};

const plural = (n: number, one: string) => `${n} ${one}${n === 1 ? '' : 's'}`;

/** The end screen line, for example "3 right, 3 to review, 1 step read, not scored (sound off)." */
export function summary(session: Session): string {
  const { results } = session.engine;
  const right = results.filter((r) => r.outcome === 'correct').length;
  const parts = [`${right} right`, `${results.length - right - skippedItems(session)} to review`];
  const skippedSteps = new Set(results.filter((r) => r.outcome === 'skipped').map((r) => r.step));
  const reasons = new Set<ReadingReason>();
  let read = 0;
  let skipped = 0;
  for (const step of skippedSteps) {
    const reason = session.reading[step];
    if (reason) {
      read += 1;
      reasons.add(reason);
    } else skipped += 1;
  }
  if (read > 0) {
    const why = [...reasons].map((r) => (r === 'sound-off' ? 'sound off' : 'no Telugu voice'));
    parts.push(`${plural(read, 'step')} read, not scored (${why.sort().join(', ')})`);
  }
  if (skipped > 0) parts.push(`${plural(skipped, 'step')} skipped`);
  return `${parts.join(', ')}.`;
}

function skippedItems(session: Session): number {
  return session.engine.results.filter((r) => r.outcome === 'skipped').length;
}
