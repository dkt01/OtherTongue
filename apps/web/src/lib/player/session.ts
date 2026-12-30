/**
 * The state of the lesson player around the engine: earlier steps for "Back", the reading version,
 * a playback failure and the answer that the learner has not checked yet. Pure: every function
 * returns a new session and the engine events to save.
 */
import {
  canContinue,
  hasAudioFacet,
  isOpen,
  isRetyping,
  type LessonEngine,
} from '../lesson/engine';
import type { Action, EngineEvent, EngineState, LessonInput, StepState } from '../lesson/types';
import { soundedRefs } from '../srs/due';
import { allPicked, inSendOrder, usesUnheardTile } from './matching';

export type AnswerValue = Extract<Action, { type: 'answer' }>['value'];

/** Why a sound step shows as a reading version (ADR-0012 section 6, rule 7). */
export type ReadingReason = 'sound-off' | 'no-voice';

export interface Sound {
  /** The saved "Sound steps" setting. */
  on: boolean;
  /** The device has a Telugu voice, and the voice check did not say "No". */
  voice: boolean;
  /** The pack ships a clip of this item. No value: no item has one. */
  clip?: (ref: string) => boolean;
}

export interface Session {
  readonly engine: EngineState;
  /** `past[i]` is the engine state in which the learner left step `i`. */
  readonly past: readonly EngineState[];
  /** The step on screen. Less than `engine.position` for an earlier step. */
  readonly view: number;
  /** Steps that show as a reading version, by position. */
  readonly reading: Readonly<Record<number, ReadingReason>>;
  /** Steps whose audio did not play. */
  readonly failed: Readonly<Record<number, boolean>>;
  /** Answers that the learner has not checked yet, by position. */
  readonly drafts: Readonly<Record<number, AnswerValue[]>>;
  /** The text of the retype, by position. It is apart from the first answer in `drafts`. */
  readonly retypes: Readonly<Record<number, string>>;
  /** Audio choices and audio tiles that the learner listened to, by position. */
  readonly played: Readonly<Record<number, readonly string[]>>;
}

export interface Change {
  session: Session;
  events: EngineEvent[];
}

export function needsSound(step: StepState | null): boolean {
  return !!step && 'quiz' in step && hasAudioFacet(step.quiz);
}

/** True for a step that the learner skipped: it has no answer to show. */
export function isSkipped(step: StepState): boolean {
  if (step.kind === 'matching') {
    return step.closed && Object.values(step.outcomes).every((o) => o === 'skipped');
  }
  return 'outcome' in step && step.outcome === 'skipped';
}

function isHinted(step: StepState | null): boolean {
  return !!step && 'hinted' in step && step.hinted === true;
}

/** True if the step can sound an item with no clip, so that a play would use the device voice. */
export function usesVoice(step: StepState, sound: Sound): boolean {
  let refs: readonly string[] = [];
  if (step.kind === 'present') refs = step.items;
  else if ('quiz' in step && needsSound(step)) refs = soundedRefs(step.quiz);
  return refs.some((ref) => !sound.clip?.(ref));
}

export function readingReason(step: StepState | null, sound: Sound): ReadingReason | undefined {
  if (!step || !needsSound(step)) return undefined;
  if (!sound.on) return 'sound-off';
  // ADR-0012 section 6, rule 7, case 2: an item with no clip, and no voice for it.
  return sound.voice || !usesVoice(step, sound) ? undefined : 'no-voice';
}

/** Decides how the current step shows. It happens once, when the learner arrives. */
function enter(session: Session, sound: Sound): Session {
  const reason = readingReason(session.engine.step, sound);
  if (!reason) return session;
  return { ...session, reading: { ...session.reading, [session.engine.position]: reason } };
}

export function startSession(engine: LessonEngine, input: LessonInput, sound: Sound): Change {
  const { state, events } = engine.startLesson(input);
  const session: Session = {
    engine: state,
    past: [],
    view: 0,
    reading: {},
    failed: {},
    drafts: {},
    retypes: {},
    played: {},
  };
  return { session: enter(session, sound), events };
}

/** Sends one action to the engine. An action that does not fit returns the same session. */
export function act(engine: LessonEngine, session: Session, action: Action, sound: Sound): Change {
  const before = session.engine;
  const { state, events } = engine.advance(before, action);
  if (state === before) return { session, events };
  if (state.position === before.position) {
    return { session: { ...session, engine: state }, events };
  }
  const past = [...session.past];
  past[before.position] = before;
  return {
    session: enter({ ...session, engine: state, past, view: state.position }, sound),
    events,
  };
}

/**
 * True if the draft uses audio that the learner has not listened to: the drafted choice, or an
 * audio tile of a matching step. It is not their answer yet. The other choices need no listening
 * (ADR-0010 section 5, rule 12).
 */
export function needsListen(session: Session): boolean {
  const { position, step } = session.engine;
  const draft = session.drafts[position] ?? [];
  const played = session.played[position] ?? [];
  if (step?.kind === 'matching') return usesUnheardTile(step.quiz, draft, played);
  if (step?.kind !== 'choice' || step.quiz.type !== 'recognition') return false;
  if (step.quiz.answer !== 'audio') return false;
  const choice = draft[0];
  return typeof choice === 'string' && !played.includes(choice);
}

/** The learner listened to one choice or one audio tile of the current step. */
export function markPlayed(session: Session, ref: string): Session {
  const { position, step } = session.engine;
  const refs =
    step?.kind === 'choice' ? step.options : step?.kind === 'matching' ? step.quiz.pairs : [];
  if (!refs.includes(ref)) return session;
  const before = session.played[position] ?? [];
  if (before.includes(ref)) return session;
  return { ...session, played: { ...session.played, [position]: [...before, ref] } };
}

/**
 * "Check": sends each drafted answer. `changed` is false for no answer, a blank one, a matching step
 * with a row that has no pick, or audio that the learner has not listened to, so the player can ask
 * for it.
 */
export function check(
  engine: LessonEngine,
  session: Session,
  sound: Sound,
): Change & { changed: boolean } {
  let current = session;
  const events: EngineEvent[] = [];
  const unchanged = { session, events, changed: false };
  const { position, step } = session.engine;
  let values = session.drafts[position] ?? [];
  // A retype sends its text, also an empty one: an empty check is one of the tries.
  if (isRetyping(step)) {
    const value = session.retypes[position] ?? '';
    const result = act(engine, session, { type: 'answer', value }, sound);
    return { ...result, changed: result.session !== session };
  }
  if (needsListen(session)) return unchanged;
  if (step?.kind === 'matching') {
    if (!allPicked(step, values)) return unchanged;
    values = inSendOrder(values);
  }
  const send = (action: Action) => {
    const result = act(engine, current, action, sound);
    current = result.session;
    events.push(...result.events);
  };
  for (const value of values) send({ type: 'answer', value });
  // One "Check" ends a matching step (design screen 12). The engine keeps a step with a wrong pair
  // open, so `reveal` closes it. Only if every pair has its outcome: then `reveal` adds no record.
  const after = current.engine.step;
  if (
    after?.kind === 'matching' &&
    !after.closed &&
    after.left.every((ref) => after.outcomes[ref])
  ) {
    send({ type: 'reveal' });
  }
  return { session: current, events, changed: current !== session };
}

/**
 * Drops the picks of an open matching step. "Show answer" and a skip do this, so that the result
 * does not mark a pick that the learner did not check.
 */
function dropUncheckedPicks(session: Session): Session {
  const { step } = session.engine;
  return step?.kind === 'matching' && !step.closed ? setDraft(session, []) : session;
}

/** "Show answer". */
export function reveal(engine: LessonEngine, session: Session, sound: Sound): Change {
  return act(engine, dropUncheckedPicks(session), { type: 'reveal' }, sound);
}

/**
 * Leaves the current step: "Continue", "Done" or "Skip this step". A reading version and a skip
 * send `skip` first (ADR-0012 section 6, rule 8).
 */
export function leaveStep(engine: LessonEngine, session: Session, sound: Sound): Change {
  const step = session.engine.step;
  if (!step) return { session, events: [] };
  if (step.kind === 'tracing') return act(engine, session, { type: 'done' }, sound);
  if (canContinue(step)) return act(engine, session, { type: 'continue' }, sound);
  const skipped = act(engine, dropUncheckedPicks(session), { type: 'skip' }, sound);
  const moved = act(engine, skipped.session, { type: 'continue' }, sound);
  return { session: moved.session, events: [...skipped.events, ...moved.events] };
}

/**
 * True if "Back" now makes the current step a hint (design option C, "Looking back counts as a
 * hint"). Not for a reading version, and not when the audio failed: the learner cannot answer.
 */
export function backCountsAsHint(session: Session): boolean {
  const { position, step } = session.engine;
  return (
    session.view === position &&
    isOpen(step) &&
    !isHinted(step) &&
    !session.reading[position] &&
    !session.failed[position]
  );
}

/**
 * True while the current step is a hint that the learner can still answer. A reading version has
 * nothing to answer, so it says nothing about the hint.
 */
export function showsHint(session: Session): boolean {
  const { position, step } = session.engine;
  return isHinted(step) && isOpen(step) && !session.reading[position] && !session.failed[position];
}

/** Shows an earlier step, or a later one up to the current step. */
export function show(engine: LessonEngine, session: Session, view: number, sound: Sound): Change {
  const target = Math.max(0, Math.min(view, session.engine.position));
  let current = session;
  let events: EngineEvent[] = [];
  if (target < session.view && backCountsAsHint(session)) {
    ({ session: current, events } = act(engine, session, { type: 'look-back' }, sound));
  }
  return { session: { ...current, view: target }, events };
}

/** The step that the screen shows. Null after the last step. */
export function stepOnScreen(session: Session): StepState | null {
  return session.view < session.engine.position
    ? (session.past[session.view]?.step ?? null)
    : session.engine.step;
}

export function setDraft(session: Session, draft: AnswerValue[]): Session {
  return { ...session, drafts: { ...session.drafts, [session.engine.position]: draft } };
}

export function setRetype(session: Session, text: string): Session {
  return { ...session, retypes: { ...session.retypes, [session.engine.position]: text } };
}

/**
 * A change of the "Sound" switch. Turning sound off changes an open sound step at once (spec
 * lessons.md, case 14). A reading version and an answered step stay as they are, so the change
 * applies from the next step.
 */
export function soundChanged(session: Session, sound: Sound): Session {
  const { position, step } = session.engine;
  if (sound.on || !isOpen(step) || !needsSound(step) || session.reading[position]) return session;
  return { ...session, reading: { ...session.reading, [position]: 'sound-off' } };
}

export function playbackFailed(session: Session): Session {
  const { position } = session.engine;
  return { ...session, failed: { ...session.failed, [position]: true } };
}

/** Audio played after a failure, so the learner can answer again. */
export function playbackWorked(session: Session): Session {
  const { position } = session.engine;
  if (!session.failed[position]) return session;
  return { ...session, failed: { ...session.failed, [position]: false } };
}

/** The learner takes the reading version: after a playback failure, or for a rejected voice. */
export function showReading(session: Session): Session {
  const { position, step } = session.engine;
  if (!isOpen(step) || !needsSound(step)) return session;
  return { ...session, reading: { ...session.reading, [position]: 'no-voice' } };
}

export type MainButton = 'check' | 'continue' | 'done' | 'skip' | 'return';

/** What the one main button does now. */
export function mainButton(session: Session): MainButton {
  const { position, step } = session.engine;
  if (session.view < position) return 'return';
  if (!step) return 'continue';
  if (step.kind === 'tracing') return 'done';
  // While the retype is open, the main button is "Check", also when the learner can go on.
  if (isRetyping(step)) return 'check';
  if (session.reading[position] || canContinue(step)) return 'continue';
  return session.failed[position] && needsSound(step) ? 'skip' : 'check';
}
