import { describe, expect, it } from 'vitest';

import { createLessonEngine, scoreOf } from '../lesson/engine';
import type { EngineEvent, Facet, MatchingQuiz } from '../lesson/types';
import { fixtureInput, lesson, records, stubCompare } from '../../test/lesson-fixtures';
import { createItems } from './items';
import {
  allPicked,
  answerSentence,
  inSendOrder,
  instruction,
  isSkipped,
  pick,
  pickedFor,
  usesUnheardTile,
  type MatchingState,
} from './matching';
import MatchingItem from './MatchingItem.svelte';
import { quizItemFor } from './quiz-items';
import {
  check,
  mainButton,
  markPlayed,
  needsListen,
  reveal,
  setDraft,
  show,
  startSession,
  type Session,
} from './session';

const engine = createLessonEngine(stubCompare);
const sound = { on: true, voice: true };
const items = createItems(records.map((r) => ({ ...r, gloss_en: [`meaning of ${r.id}`] })));

const [A, B, C] = ['te-amma', 'te-akka', 'te-anna'] as const;

const quiz = (left: Facet = 'script', right: Facet = 'gloss'): MatchingQuiz => ({
  type: 'matching',
  pairs: [A, B, C],
  left,
  right,
});

function start(matching = quiz()) {
  const steps = [{ kind: 'quiz' as const, quiz: matching }];
  return startSession(engine, fixtureInput({ lesson: { ...lesson, steps } }), sound).session;
}

const state = (session: Session) => session.engine.step as MatchingState;
const picks = (...pairs: [string, string][]) => pairs.map(([left, right]) => ({ left, right }));
const allRight = picks([A, A], [B, B], [C, C]);
const graded = (events: EngineEvent[]) =>
  events.flatMap((e) => (e.type === 'review' ? [`${e.item} ${e.outcome}`] : [])).sort();

describe('the matching item', () => {
  it('is the component of a matching step', () => {
    expect(quizItemFor('matching')).toBe(MatchingItem);
  });

  it('scores right pairs, one record for each', () => {
    const result = check(engine, setDraft(start(), allRight), sound);
    expect(graded(result.events)).toEqual([`${B} correct`, `${A} correct`, `${C} correct`]);
    expect(state(result.session).closed).toBe(true);
    expect(mainButton(result.session)).toBe('continue');
  });

  it('ends the step after one check, also with wrong pairs', () => {
    const draft = picks([A, B], [B, A], [C, C]);
    const result = check(engine, setDraft(start(), draft), sound);
    expect(graded(result.events)).toEqual([`${B} wrong`, `${A} wrong`, `${C} correct`]);
    expect(state(result.session).closed).toBe(true);
    expect(scoreOf(result.session.engine)).toMatchObject({ correct: 1, wrong: 2, hint: 0 });
    // The picks stay for the result.
    expect(result.session.drafts[0]).toEqual(draft);
  });

  it.each([
    picks([A, B], [B, B], [C, C]),
    picks([A, A], [B, A], [C, C]),
    picks([A, C], [B, C], [C, C]),
  ])('scores a pick that two rows share: %j', (...draft) => {
    const result = check(engine, setDraft(start(), draft), sound);
    expect(graded(result.events)).toEqual(
      draft.map((p) => `${p.left} ${p.left === p.right ? 'correct' : 'wrong'}`).sort(),
    );
  });

  it.each([[[]], [picks([A, A], [B, B])]])('asks for every row first: %j', (draft) => {
    const session = setDraft(start(), draft);
    expect(check(engine, session, sound)).toEqual({ session, events: [], changed: false });
  });

  it('keeps the hint after "Back", and adds no second record', () => {
    const steps = [
      { kind: 'note' as const, note: 'te-note-family' },
      { kind: 'quiz' as const, quiz: quiz() },
    ];
    const first = startSession(engine, fixtureInput({ lesson: { ...lesson, steps } }), sound);
    const second = check(engine, first.session, sound).session;
    const atQuiz = {
      ...second,
      engine: engine.advance(second.engine, { type: 'continue' }).state,
      past: [second.engine],
      view: 1,
    };
    const back = show(engine, atQuiz, 0, sound);
    expect(graded(back.events)).toHaveLength(3);
    const returned = show(engine, back.session, 1, sound).session;
    const result = check(engine, setDraft(returned, picks([A, B], [B, A], [C, C])), sound);
    expect(result.events).toEqual([]);
    expect(state(result.session).closed).toBe(true);
    expect(scoreOf(result.session.engine)).toMatchObject({ hint: 3, correct: 0, wrong: 0 });
  });

  it('drops unchecked picks on "Show answer"', () => {
    const result = reveal(engine, setDraft(start(), picks([A, B])), sound);
    expect(result.session.drafts[0]).toEqual([]);
    expect(graded(result.events)).toEqual([`${B} hint`, `${A} hint`, `${C} hint`]);
  });
});

describe('listen before a pick (ADR-0010 section 5, rule 12)', () => {
  it.each([
    ['script', 'audio'],
    ['audio', 'script'],
  ] as const)('does not take an unheard audio tile (%s to %s)', (left, right) => {
    const picked = setDraft(start(quiz(left, right)), allRight);
    expect(needsListen(picked)).toBe(true);
    expect(check(engine, picked, sound)).toEqual({ session: picked, events: [], changed: false });

    const two = markPlayed(markPlayed(picked, A), B);
    expect(check(engine, two, sound).changed).toBe(false);
    const all = markPlayed(two, C);
    expect(needsListen(all)).toBe(false);
    expect(check(engine, all, sound).events).toHaveLength(3);
  });

  it('needs only the audio tiles that the learner picks', () => {
    const matching = quiz('script', 'audio');
    // All rows pick sound A, so only that one must play.
    const draft = picks([A, A], [B, A], [C, A]);
    expect(usesUnheardTile(matching, draft, [])).toBe(true);
    expect(usesUnheardTile(matching, draft, [A])).toBe(false);
  });

  it('needs no listening for written tiles', () => {
    expect(needsListen(setDraft(start(), allRight))).toBe(false);
  });

  it('keeps no ref that is not in the step', () => {
    const session = start(quiz('script', 'audio'));
    expect(markPlayed(session, 'te-kaalu')).toBe(session);
  });
});

describe('picks', () => {
  it('keeps one pick for each row, in the order of the rows', () => {
    const rows = [A, B, C];
    const one = pick(rows, [], B, C);
    const two = pick(rows, one, A, A);
    expect(two).toEqual(picks([A, A], [B, C]));
    expect(pick(rows, two, B, B)).toEqual(picks([A, A], [B, B]));
    expect(pick(rows, two, A, '')).toEqual(picks([B, C]));
    expect(pickedFor(two, B)).toBe(C);
    expect(pickedFor(two, C)).toBeUndefined();
  });

  it('knows when every row has a pick', () => {
    const step = state(start());
    expect(allPicked(step, picks([A, A], [B, B]))).toBe(false);
    expect(allPicked(step, allRight)).toBe(true);
  });

  it('sends the wrong attempts first', () => {
    expect(inSendOrder(picks([A, A], [B, A], [C, C]))).toEqual(picks([B, A], [A, A], [C, C]));
  });

  it('knows a skipped step', () => {
    const skipped = engine.advance(start(quiz('script', 'audio')).engine, { type: 'skip' });
    expect(isSkipped(skipped.state.step!)).toBe(true);
    expect(isSkipped(state(start()))).toBe(false);
    expect(isSkipped(state(reveal(engine, start(), sound).session))).toBe(false);
  });
});

describe('matching text', () => {
  const words = [A, B].map(items.item);

  it.each([
    [quiz('script', 'gloss'), words, 'Choose the meaning for each word.'],
    [quiz('audio', 'script'), words, 'Choose the word for each sound.'],
    [quiz('script', 'audio'), [items.item('te-akshara-a')], 'Choose the sound for each letter.'],
  ])('says what to choose', (matching, shown, text) => {
    expect(instruction(matching, shown)).toBe(text);
  });

  it.each([
    [quiz('script', 'gloss'), `అక్క (akka) is “meaning of ${B}”.`],
    [quiz('script', 'audio'), 'Sound 2 is అక్క (akka).'],
    [quiz('script', 'romanization'), 'అక్క is akka.'],
  ])('gives the right pair as a sentence', (matching, text) => {
    const parts = answerSentence(matching, items.item(B), 2);
    expect(parts.map((p) => p.text).join('')).toBe(text);
    // Telugu is marked.
    expect(parts.find((p) => p.text === 'అక్క')?.lang).toBe('te');
  });
});
