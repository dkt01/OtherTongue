// "Quiz letters as names" (ADR-0010 section 5, rule 13): the names, the scope, and no Telugu text
// for assistive technology before the result.
import { letterName } from '@othertongue/lang-te/keyboard';
import { flushSync, mount, unmount, type Component } from 'svelte';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { createLessonEngine } from '../lesson/engine';
import type { Quiz, StepState } from '../lesson/types';
import { fixtureInput, records, stubCompare } from '../../test/lesson-fixtures';
import ChoiceItem from './ChoiceItem.svelte';
import { createItems } from './items';
import {
  hasResult,
  isScriptQuiz,
  letterNamingContext,
  loadSpeller,
  presentedItems,
  showsScript,
  spell,
} from './letter-names';
import MatchingItem from './MatchingItem.svelte';
import QuizPrompt from './QuizPrompt.svelte';

vi.mock('./device-voice.svelte', () => ({
  getDeviceVoice: () => ({ available: false, hasVoice: false }),
}));

const speller = (script: string) => spell(script, letterName);
const TELUGU = /[ఀ-౿]/;

describe('spell', () => {
  it('gives one name for each code point, in order', () => {
    expect(speller('ఆకు')).toBe('long aa, ka, vowel sign u');
    expect(speller('అ ఆ')).toBe('short a, space, long aa');
  });

  it('loads the names on demand', async () => {
    expect((await loadSpeller())('ా')).toBe('vowel sign long aa');
  });
});

const matching = (left: 'script' | 'gloss', right: 'gloss' | 'romanization'): Quiz => ({
  type: 'matching',
  pairs: ['te-amma', 'te-akka'],
  left,
  right,
});

describe('scope', () => {
  const recognition: Quiz = {
    type: 'recognition',
    target: 'te-amma',
    prompt: 'script',
    answer: 'gloss',
    choices: [],
  };

  it.each<[Quiz, boolean]>([
    [recognition, true],
    [{ ...recognition, prompt: 'gloss', answer: 'script' }, true],
    [{ ...recognition, prompt: 'audio', answer: 'gloss' }, false],
    [{ type: 'listening', target: 'te-amma', answer: 'script', choices: [] }, true],
    [{ type: 'listening', target: 'te-amma', answer: 'gloss', choices: [] }, false],
    [matching('script', 'gloss'), true],
    [matching('gloss', 'romanization'), false],
    [{ type: 'recall', target: 'te-amma', prompt: 'gloss' }, false],
    [{ type: 'tracing', target: 'te-amma' }, false],
  ])('%o', (quiz, expected) => expect(isScriptQuiz(quiz)).toBe(expected));

  it('counts a present step for the notice, and lists what was presented', () => {
    const { state } = createLessonEngine(stubCompare).startLesson(fixtureInput());
    expect(showsScript(state.step)).toBe(true);
    expect(showsScript({ kind: 'note', note: 'n' })).toBe(false);
    expect(presentedItems(state)).toEqual([]);
    expect(presentedItems({ ...state, position: 3 })).toEqual(['te-amma', 'te-akka', 'te-anna']);
  });

  it('has a result only after an answer, not after a skip', () => {
    const choice = { kind: 'choice', outcome: null } as StepState;
    expect(hasResult(choice)).toBe(false);
    expect(hasResult({ ...choice, outcome: 'skipped' } as StepState)).toBe(false);
    expect(hasResult({ ...choice, outcome: 'hint' } as StepState)).toBe(true);
  });
});

// --- Components -------------------------------------------------------------------------------

/** The text that assistive technology can get: nothing under `aria-hidden`. */
function exposed(root: Element): string {
  const copy = root.cloneNode(true) as Element;
  copy.querySelectorAll('[aria-hidden="true"]').forEach((hidden) => hidden.remove());
  return copy.textContent ?? '';
}

let cleanup = () => {};
afterEach(() => cleanup());

function render<Props extends Record<string, unknown>>(
  component: Component<Props>,
  props: Props,
  on = true,
) {
  const target = document.body.appendChild(document.createElement('main'));
  const context = letterNamingContext((script) => (on ? speller(script) : null));
  const app = mount(component, { target, props, context });
  flushSync();
  cleanup = () => {
    void unmount(app);
    target.remove();
  };
  return target;
}

const items = createItems(records);
const base = {
  items,
  readOnly: false,
  earlier: false,
  draft: [],
  ondraft: () => {},
  onsubmit: () => {},
  focusMain: () => {},
  number: 1,
  played: [],
  onplayed: () => {},
  onfail: () => {},
};
const options = ['te-akka', 'te-amma', 'te-anna'];
const listening = {
  kind: 'choice' as const,
  quiz: {
    type: 'listening' as const,
    target: 'te-amma',
    answer: 'script' as const,
    choices: ['te-akka', 'te-anna'],
  },
  options,
  chosen: null,
  outcome: null,
};
const pairs: Extract<StepState, { kind: 'matching' }> = {
  kind: 'matching',
  quiz: matching('script', 'gloss') as Extract<Quiz, { type: 'matching' }>,
  left: ['te-amma', 'te-akka'],
  right: ['te-akka', 'te-amma'],
  matched: [],
  outcomes: {},
  lastAttempt: null,
  closed: false,
};

describe('before the result, with names on', () => {
  it('has no Telugu text in a listening step with script answers', () => {
    const page = render(ChoiceItem, { ...base, step: listening });
    expect(exposed(page)).not.toMatch(TELUGU);
    expect(exposed(page)).toContain('short a, ma, virama, ma');
    // The glyph stays on the screen.
    expect(page.textContent).toContain('అమ్మ');
  });

  it('has no Telugu text in the legend of a script prompt', () => {
    const step = {
      ...listening,
      quiz: {
        ...listening.quiz,
        type: 'recognition' as const,
        prompt: 'script' as const,
        answer: 'gloss' as const,
      },
    };
    const page = render(ChoiceItem, { ...base, step });
    expect(exposed(page.querySelector('legend')!)).toContain('short a, ma, virama, ma');
    expect(exposed(page)).not.toMatch(TELUGU);
  });

  it('has no Telugu text in the prompt', () => {
    const step = {
      ...listening,
      quiz: {
        ...listening.quiz,
        type: 'recognition' as const,
        prompt: 'script' as const,
        answer: 'gloss' as const,
      },
    };
    const page = render(QuizPrompt, {
      step,
      items,
      number: 1,
      onplayed: () => {},
      onfail: () => {},
    });
    expect(exposed(page)).not.toMatch(TELUGU);
    expect(exposed(page)).toContain('The letters, in order: short a, ma, virama, ma');
  });

  it('has no Telugu text in a matching tile or a select option', () => {
    const left = render(MatchingItem, { ...base, step: pairs });
    expect(exposed(left)).not.toMatch(TELUGU);
    cleanup();
    const right = render(MatchingItem, {
      ...base,
      step: { ...pairs, quiz: { ...pairs.quiz, left: 'gloss' as const, right: 'script' as const } },
    });
    expect(exposed(right)).not.toMatch(TELUGU);
    expect(right.querySelector('option[value="te-amma"]')!.textContent).toBe(
      'short a, ma, virama, ma',
    );
  });
});

describe('after the result, or with names off', () => {
  it('gives the glyph and the names', () => {
    const step = { ...listening, chosen: 'te-akka', outcome: 'wrong' as const };
    const page = render(ChoiceItem, { ...base, step, readOnly: true });
    expect(exposed(page)).toContain('అమ్మ');
    expect(exposed(page)).toContain('short a, ma, virama, ma');
  });

  it('shows the glyph and the names beside a right pair of a matching step', () => {
    const step = {
      ...pairs,
      quiz: { ...pairs.quiz, left: 'gloss' as const, right: 'script' as const },
      closed: true,
      outcomes: { 'te-amma': 'correct' as const, 'te-akka': 'correct' as const },
    };
    const page = render(MatchingItem, { ...base, step, readOnly: true });
    const rows = [...page.querySelectorAll('.pick > span:not(.res)')].map(exposed);
    expect(rows[0]).toContain('అమ్మ');
    expect(rows[0]).toContain('short a, ma, virama, ma');
  });

  it('keeps the Telugu text with names off', () => {
    const page = render(ChoiceItem, { ...base, step: listening }, false);
    expect(exposed(page)).toContain('అమ్మ');
    expect(page.querySelector('.names')).toBeNull();
  });
});
