import { describe, expect, it } from 'vitest';

import { createLessonEngine } from '../lesson/engine';
import type { EngineEvent, Quiz, Step } from '../lesson/types';
import { fixtureInput, lesson, stubCompare } from '../../test/lesson-fixtures';
import {
  act,
  backCountsAsHint,
  check,
  leaveStep,
  mainButton,
  playbackFailed,
  playbackWorked,
  setDraft,
  setRetype,
  show,
  showReading,
  showsHint,
  soundChanged,
  startSession,
  stepOnScreen,
  type Session,
  type Sound,
} from './session';

const engine = createLessonEngine(stubCompare);
const on: Sound = { on: true, voice: true };
const off: Sound = { on: false, voice: true };
const noVoice: Sound = { on: true, voice: false };

const recognition: Quiz = {
  type: 'recognition',
  target: 'te-amma',
  prompt: 'script',
  answer: 'gloss',
  choices: ['te-akka', 'te-anna'],
};
const listening: Quiz = {
  type: 'listening',
  target: 'te-akka',
  answer: 'script',
  choices: ['te-amma', 'te-anna'],
};
const recall: Quiz = { type: 'recall', target: 'te-anna', prompt: 'gloss' };
const tracing: Quiz = { type: 'tracing', target: 'te-akshara-a' };

function start(quizzes: Quiz[], sound = on) {
  const steps: Step[] = quizzes.map((quiz) => ({ kind: 'quiz', quiz }));
  return startSession(engine, fixtureInput({ lesson: { ...lesson, steps } }), sound).session;
}

const reveal = (session: Session) => act(engine, session, { type: 'reveal' }, on).session;
const next = (session: Session, sound = on) => leaveStep(engine, session, sound).session;
const grades = (events: EngineEvent[]) =>
  events.flatMap((e) => (e.type === 'review' ? [e.outcome] : []));

describe('check', () => {
  it('sends the drafted answer', () => {
    const result = check(engine, setDraft(start([recognition]), ['te-amma']), on);
    expect(result.changed).toBe(true);
    expect(grades(result.events)).toEqual(['correct']);
    expect(mainButton(result.session)).toBe('continue');
  });

  it.each([[[]], [['   ']]])('changes nothing for the recall draft %j', (draft) => {
    const result = check(engine, setDraft(start([recall]), draft), on);
    expect(result.changed).toBe(false);
    expect(result.events).toEqual([]);
  });
});

describe('Back', () => {
  const atStepTwo = () => next(reveal(start([recognition, recall])));

  it('shows the earlier step as the learner left it, and makes the open step a hint', () => {
    const session = atStepTwo();
    expect(backCountsAsHint(session)).toBe(true);
    const result = show(engine, session, 0, on);
    expect(grades(result.events)).toEqual(['hint']);
    expect(result.session.view).toBe(0);
    expect(stepOnScreen(result.session)).toMatchObject({ kind: 'choice', outcome: 'hint' });
    expect(result.session.engine.step).toMatchObject({ hinted: true, outcome: null });
    expect(mainButton(result.session)).toBe('return');
  });

  it('counts once, and keeps the draft', () => {
    const away = show(engine, setDraft(atStepTwo(), ['ann']), 0, on).session;
    const returned = show(engine, away, 1, on);
    expect(returned.events).toEqual([]);
    expect(returned.session.drafts[1]).toEqual(['ann']);
    expect(backCountsAsHint(returned.session)).toBe(false);
    expect(show(engine, returned.session, 0, on).events).toEqual([]);
  });

  it('says that the step is a hint only while the learner can answer it', () => {
    const away = show(engine, next(reveal(start([recognition, listening]))), 0, on).session;
    const back = show(engine, away, 1, on).session;
    expect(showsHint(back)).toBe(true);
    expect(showsHint(soundChanged(back, off))).toBe(false);
    expect(showsHint(playbackFailed(back))).toBe(false);
    expect(showsHint(reveal(back))).toBe(false);
  });

  it('keeps the hint when the step then becomes a reading version', () => {
    const away = show(engine, next(reveal(start([recognition, listening]))), 0, on);
    expect(grades(away.events)).toEqual(['hint']);
    const reading = soundChanged(show(engine, away.session, 1, on).session, off);
    expect(reading.reading[1]).toBe('sound-off');
    const left = leaveStep(engine, reading, off);
    expect(grades(left.events)).toEqual([]);
    expect(left.session.engine.results.at(-1)).toMatchObject({ step: 1, outcome: 'hint' });
  });

  it('does not count after an answer', () => {
    const session = reveal(atStepTwo());
    expect(backCountsAsHint(session)).toBe(false);
    expect(show(engine, session, 0, on).events).toEqual([]);
  });

  it('does not count on a reading version or after a playback failure', () => {
    const reading = next(reveal(start([recognition, listening], off)), off);
    expect(show(engine, reading, 0, off).events).toEqual([]);
    const failed = playbackFailed(next(reveal(start([recognition, listening]))));
    expect(show(engine, failed, 0, on).events).toEqual([]);
  });

  it('never goes past the current step or before the first', () => {
    const session = atStepTwo();
    expect(show(engine, session, 9, on).session.view).toBe(1);
    expect(show(engine, session, -1, on).session.view).toBe(0);
  });
});

describe('reading version', () => {
  it.each([
    [off, 'sound-off'],
    [noVoice, 'no-voice'],
  ] as const)('shows for a sound step with %o', (sound, reason) => {
    expect(start([listening], sound).reading[0]).toBe(reason);
  });

  it('does not show for a step with no sound', () => {
    expect(start([recognition], off).reading).toEqual({});
  });

  it('sends skip on "Continue": no review record, and the lesson completes', () => {
    const session = start([listening], off);
    expect(mainButton(session)).toBe('continue');
    const result = leaveStep(engine, session, off);
    expect(result.session.engine.results).toMatchObject([{ outcome: 'skipped' }]);
    expect(result.events.map((e) => e.type)).toEqual(['lesson.completed']);
  });

  it('shows at once when sound is turned off on an open sound step', () => {
    expect(soundChanged(start([listening]), off).reading[0]).toBe('sound-off');
  });

  it('stays when sound is turned on, until the next step', () => {
    const session = start([listening, listening], off);
    expect(soundChanged(session, on).reading[0]).toBe('sound-off');
    expect(next(soundChanged(session, on), on).reading[1]).toBeUndefined();
  });

  it('does not replace an answered step: the change applies from the next step', () => {
    const answered = reveal(start([listening, listening]));
    expect(soundChanged(answered, off)).toBe(answered);
    expect(next(answered, off).reading[1]).toBe('sound-off');
  });
});

describe('reading version with pack clips', () => {
  const withClips = (...refs: string[]): Sound => ({
    ...noVoice,
    clip: (ref) => refs.includes(ref),
  });

  it('does not show if the prompt has a clip', () => {
    expect(start([listening], withClips('te-akka')).reading).toEqual({});
  });

  it('shows if the item that sounds has no clip', () => {
    expect(start([listening], withClips('te-amma')).reading[0]).toBe('no-voice');
  });

  it('needs a clip for every audio choice', () => {
    const choices: Quiz = { ...recognition, prompt: 'gloss', answer: 'audio' };
    expect(start([choices], withClips('te-amma', 'te-akka')).reading[0]).toBe('no-voice');
    expect(start([choices], withClips('te-amma', 'te-akka', 'te-anna')).reading).toEqual({});
  });

  it('still shows with sound off', () => {
    const sound: Sound = { ...withClips('te-akka'), on: false };
    expect(start([listening], sound).reading[0]).toBe('sound-off');
  });
});

describe('playback failure', () => {
  it('offers the skip, and the reading version', () => {
    const failed = playbackFailed(start([listening]));
    expect(mainButton(failed)).toBe('skip');
    expect(showReading(failed).reading[0]).toBe('no-voice');
    expect(leaveStep(engine, failed, on).session.engine.results).toMatchObject([
      { outcome: 'skipped' },
    ]);
  });
});

describe('leaveStep', () => {
  it('ends a tracing step with "Done" and no record', () => {
    const session = start([tracing]);
    expect(mainButton(session)).toBe('done');
    const result = leaveStep(engine, session, on);
    expect(result.session.engine.step).toBeNull();
    expect(grades(result.events)).toEqual([]);
    expect(result.session.engine.results).toEqual([]);
  });
});

describe('playbackWorked', () => {
  it('lets the learner answer again after a failure', () => {
    const failed = playbackFailed(start([listening]));
    expect(mainButton(failed)).toBe('skip');
    const worked = playbackWorked(failed);
    expect(mainButton(worked)).toBe('check');
    expect(backCountsAsHint({ ...worked, view: 0 })).toBe(true);
  });

  it('changes nothing with no failure', () => {
    const session = start([listening]);
    expect(playbackWorked(session)).toBe(session);
  });
});

describe('retype after a miss', () => {
  const missed = () => check(engine, setDraft(start([recall, tracing]), ['no']), on).session;
  const retype = (session: Session, text: string) =>
    check(engine, setRetype(session, text), on).session;

  it('keeps the text apart from the first answer, and sends no event', () => {
    const session = setRetype(missed(), 'anna');
    expect(session.drafts[0]).toEqual(['no']);
    const result = check(engine, session, on);
    expect(result).toMatchObject({ changed: true, events: [] });
    expect(result.session.engine.step).toMatchObject({ retype: { status: 'right' } });
    expect(mainButton(result.session)).toBe('continue');
  });

  it('has "Check" as the main button while the retype is open, and counts an empty field', () => {
    const fresh = missed();
    expect(mainButton(fresh)).toBe('check');
    const once = retype(fresh, '');
    expect(once.engine.step).toMatchObject({ retype: { misses: 1 } });
    expect(mainButton(once)).toBe('check');
    // "Continue without typing" goes to the next step. The miss stays.
    const gone = next(once);
    expect(gone.engine.position).toBe(1);
    expect(gone.engine.results).toMatchObject([{ outcome: 'wrong' }]);
  });

  it('keeps the open retype over "Back" and return, and makes no hint', () => {
    const steps = [recognition, recall];
    const first = next(reveal(start(steps)));
    const open = setRetype(retype(check(engine, setDraft(first, ['no']), on).session, 'x'), 'an');
    expect(backCountsAsHint(open)).toBe(false);
    const earlier = show(engine, open, 0, on);
    expect(earlier.events).toEqual([]);
    expect(mainButton(earlier.session)).toBe('return');
    const back = show(engine, earlier.session, 1, on).session;
    expect(back.retypes[1]).toBe('an');
    expect(back.engine.step).toMatchObject({ retype: { status: 'open', misses: 1 } });
    expect(mainButton(back)).toBe('check');
  });

  it('does not change with the "Sound" switch', () => {
    const heard: Quiz = { ...recall, prompt: 'audio' };
    const session = check(engine, setDraft(start([heard]), ['no']), on).session;
    expect(session.engine.step).toMatchObject({ retype: { status: 'open' } });
    expect(soundChanged(session, off)).toBe(session);
  });
});
