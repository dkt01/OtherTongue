/** The UI message catalog of the lesson player (ADR-0010 section 3, rule 2). */
import { hasAudioFacet, scoreOf } from '../lesson/engine';
import type { Facet, Outcome, StepState } from '../lesson/types';
import type { Items, ItemView } from './items';
import type { ReadingReason, Session } from './session';

export const READING_HEADING: Record<ReadingReason, string> = {
  'sound-off': 'Reading version: sound is off',
  'no-voice': 'Reading version: no Telugu voice on this device',
};

/**
 * Why the step shows as a reading version. `soundOn` is true after the learner turns sound on.
 * `recheck` is true after the learner takes back the voice check answer "No".
 */
export function readingNote(reading: ReadingReason, soundOn: boolean, recheck = false): string {
  if (reading === 'no-voice') {
    return soundOn && recheck
      ? 'Sound is on again. This step stays a reading version. The next time you press Play, the app checks the voice again.'
      : 'Sound steps show as a reading version when this device cannot play Telugu.';
  }
  return soundOn
    ? 'Sound is on. It applies from the next step.'
    : 'Sound steps show as a reading version while Sound is off.';
}

export const NOUN: Record<Facet, string> = {
  script: 'word',
  gloss: 'meaning',
  romanization: 'romanization',
  audio: 'sound',
};

/** The noun of a facet. A script facet is a "letter" when all of these items are akshara. */
export function nounFor(facet: Facet, items: readonly ItemView[]): string {
  return facet === 'script' && items.every((item) => item.akshara) ? 'letter' : NOUN[facet];
}

/**
 * What the task line of a tracing step calls its target. The meaning of the record tells apart
 * letters that have one romanization ("the letter o" and "the letter long o"). The romanization
 * follows when the meaning does not have it.
 */
function tracingName({ akshara, meaning, romanization }: ItemView): string {
  if (!akshara || !meaning) return `the letter ${romanization}`;
  return meaning.split(/\W+/).includes(romanization) ? meaning : `${meaning}, ${romanization}`;
}

/** The task line, which is the `h1` of the step. */
export function heading(step: StepState, items: Items, reading?: ReadingReason): string {
  if (reading) return READING_HEADING[reading];
  switch (step.kind) {
    case 'present':
      return 'New words';
    case 'note':
      return 'Note';
    case 'choice': {
      const noun = nounFor(step.quiz.answer, step.options.map(items.item));
      return step.quiz.type === 'listening'
        ? `Listen, then choose the ${noun}`
        : `Choose the ${noun}`;
    }
    case 'recall':
      return step.quiz.type === 'typing' ? 'Type the word in Telugu' : 'Type the word';
    case 'matching':
      return 'Match the pairs';
    case 'tracing':
      return `Trace ${tracingName(items.item(step.quiz.target))}`;
  }
}

/** The heading of an earlier step says its state. The prefix is visually hidden. */
export function earlierPrefix(view: number): string {
  return `Step ${view + 1}, earlier, read only: `;
}

/** The exact text of ADR-0012 section 5, rule 1. */
export const DRAFT_LESSON = 'Draft lesson, not yet checked by a native speaker';

export const BACK_COUNTS = 'Back before you answer counts as a hint.';
export const NOW_HINT = 'This step now counts as a hint. You can still answer.';
export function lookedBack(step: number): string {
  return `You looked back before you answered step ${step}. Step ${step} now counts as a hint.`;
}

/** The texts of the retype after a miss (docs/design-standard/words.md, "Retype texts"). */
export const RETYPE = {
  label: 'Now type the right answer',
  noMatch: 'That does not match.',
  compare: 'Compare it with the answer above.',
  otherWord: 'That spelling is another word.',
  empty: 'Type an answer.',
  canContinue: 'You can continue.',
  right: 'That is right.',
  without: 'Continue without typing',
} as const;

export const LETTER_NAMES_FAILED =
  'The letter names did not load. Connect to the internet. Then try again.';

export const AUDIO_FAILED = 'Audio is not available on this device';
/** ADR-0012 section 5, rule 5: the exact text. */
export const DRAFT_AUDIO = 'Draft audio';
export const VOICE_KIND = 'device voice (synthetic)';
/** One step is on screen at a time, so one ID is enough. */
export const DRAFT_AUDIO_ID = 'draft-audio';
/** The labels of pack clips (ADR-0006 D10 rule 6). */
export const SYNTHETIC_VOICE = 'Synthetic voice';
export const RECORDED_VOICE = 'Recorded by a native speaker';
export const SYNTHETIC_VOICE_ID = 'synthetic-clip';
export const RECORDED_VOICE_ID = 'recorded-clip';
/** After the voice check answer "No" (ADR-0006 D9, rule 3: "say why"). */
export const VOICE_REJECTED =
  'The device voice did not speak Telugu, so the play buttons for the device voice are hidden. To check again, turn Sound off. Then turn Sound on.';
export const NO_AUDIO = 'No audio for this word';
/** "Check" on an audio choice that the learner has not listened to. */
export const LISTEN_FIRST = 'Play the answer you chose before you check it.';

/** What "Check" says when the answer uses audio that the learner has not listened to. */
export function listenFirst(step: StepState): string {
  return step.kind === 'matching' ? 'Play each sound you chose before you check.' : LISTEN_FIRST;
}

/** What "Check" says when there is nothing to check. `played` are the sounds that played. */
export function needAnswer(step: StepState, played: readonly string[] = []): string {
  if (step.kind === 'recall') return 'Type an answer.';
  if (step.kind !== 'matching') return 'Choose an answer.';
  const unheard = hasAudioFacet(step.quiz) && step.quiz.pairs.some((ref) => !played.includes(ref));
  return unheard
    ? 'Play each sound, then choose a match in every row.'
    : 'Choose a match in every row.';
}

/** What a screen reader says when a sound played, and so a pick became possible. */
export function unlocked(side: 'left' | 'right', number: number): string {
  return side === 'left'
    ? `You can now choose a match for sound ${number}.`
    : `You can now choose sound ${number}.`;
}

export const OUTCOME_TITLE: Record<Outcome, string> = {
  correct: 'Right',
  wrong: 'Not quite',
  hint: 'Counted as a hint',
  skipped: 'You skipped this step',
};

/**
 * The text of a result, below its heading. The heading has it as its description, so a screen
 * reader says the title and then the answer. One step is on screen at a time, so one ID is enough.
 */
export const RESULT_TEXT_ID = 'result-text';
/** The "Also accepted" line of a result with a retype: the field is between it and the text. */
export const RESULT_ALSO_ID = 'result-also';

const plural = (n: number, one: string) => `${n} ${one}${n === 1 ? '' : 's'}`;

/** The end screen line, for example "3 right, 3 to review, 1 step read, not scored (sound off)." */
export function summary(session: Session): string {
  const { results } = session.engine;
  const score = scoreOf(session.engine);
  // A typing step has no result entry (ADR-0010 section 5, rule 14), so it is counted here: as
  // read when it shows as a reading version, and as typed otherwise. A lesson with no scored step
  // has no score line.
  const typingSteps = session.engine.steps.flatMap((s, i) =>
    s.kind === 'quiz' && s.quiz.type === 'typing' ? [i] : [],
  );
  const typingRead = typingSteps.filter((i) => session.reading[i]);
  const typed = typingSteps.length - typingRead.length;
  const parts =
    results.length === 0 && typingSteps.length > 0
      ? []
      : [`${score.correct} right`, `${score.wrong + score.hint} to review`];
  if (typed > 0) parts.push(`${plural(typed, 'step')} typed, not scored`);
  const skippedSteps = new Set(results.filter((r) => r.outcome === 'skipped').map((r) => r.step));
  const reasons = new Set<ReadingReason>();
  let read = 0;
  let skipped = 0;
  for (const step of new Set([...skippedSteps, ...typingRead])) {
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

/** iPhone, iPad and iPod: Silent Mode can mute the device voice with no error (OtherTongue-m29i). */
export const SILENT_MODE_ID = 'silent-mode-advice';
export const SILENT_MODE_ADVICE =
  "Can't hear it? Turn off Silent Mode. Use Control Center, or the switch or Action button on the side. Then turn up the volume.";
/** The same advice in the dialog, which has its own id so that no id repeats. */
export const SILENT_MODE_DIALOG_ID = 'voice-check-silent-mode';
