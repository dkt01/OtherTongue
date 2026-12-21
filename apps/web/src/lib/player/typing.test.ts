// The typing item: its text, and the typed answers as the player scores them (ADR-0010 section 5, rule 14).
import { compareAnswer } from '@othertongue/lang-te/text';
import { describe, expect, it } from 'vitest';

import { lesson, records } from '../../test/lesson-fixtures';
import { createLessonEngine } from '../lesson/engine';
import type { Quiz } from '../lesson/types';
import { createItems } from './items';
import { heading, summary } from './messages';
import { check, setDraft, startSession } from './session';
import { typingLang } from './typing';

const engine = createLessonEngine(compareAnswer);
const sound = { on: true, voice: true };
const typing: Quiz = { type: 'typing', target: 'te-anna', prompt: 'gloss' };
const input = (quiz: Quiz) => ({
  lesson: { ...lesson, strand: 'script' as const, steps: [{ kind: 'quiz' as const, quiz }] },
  records,
  dueReviews: [],
  seed: 1,
});

describe('typingLang', () => {
  it('is Telugu for an empty field and for Telugu script, and English letters otherwise', () => {
    expect(typingLang('')).toBe('te');
    expect(typingLang('అన్న')).toBe('te');
    expect(typingLang('anna')).toBe('te-Latn');
  });
});

describe('heading', () => {
  it('says Telugu for typing and keeps the recall heading', () => {
    const items = createItems(records);
    const step = (quiz: Quiz) => startSession(engine, input(quiz), sound).session.engine.step!;
    expect(heading(step(typing), items)).toBe('Type the word in Telugu');
    expect(heading(step({ ...typing, type: 'recall' }), items)).toBe('Type the word');
  });
});

describe('a typed answer in a session', () => {
  function answer(text: string) {
    const started = startSession(engine, input(typing), sound);
    const drafted = setDraft(started.session, [text]);
    return check(engine, drafted, sound);
  }

  it('scores a Telugu answer and makes no review record', () => {
    const right = answer('అన్న');
    expect(right.session.engine.step).toMatchObject({ outcome: 'correct' });
    expect(right.events).toEqual([]);
    expect(answer('అమ్మ').session.engine.step).toMatchObject({ outcome: 'wrong' });
  });

  it('asks again for English letters, with no outcome', () => {
    const { session, events } = answer('anna');
    expect(session.engine.step).toMatchObject({
      outcome: null,
      lastResult: { kind: 'wrong-script' },
    });
    expect(events).toEqual([]);
  });

  it('reads and counts an audio typing step with the sound off', () => {
    const audio = { ...typing, prompt: 'audio' as const };
    const off = { on: false, voice: true };
    const started = startSession(engine, input(audio), off);
    expect(started.session.reading[0]).toBe('sound-off');
    expect(summary(started.session)).toBe('1 step read, not scored (sound off).');
  });

  it('omits the score line when no step is scored, and counts the typed steps', () => {
    const answered = answer('అన్న');
    expect(summary(answered.session)).toBe('1 step typed, not scored.');
  });
});
