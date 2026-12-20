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
  namesForQuiz,
  requireNames,
  tryLoadSpeller,
  presentedItems,
  showsScript,
  spell,
} from './letter-names';
import LateNames from './LateNames.svelte';
import MatchingItem from './MatchingItem.svelte';
import QuizPrompt from './QuizPrompt.svelte';

const voice = vi.hoisted(() => ({ available: false }));
vi.mock('./device-voice.svelte', () => ({
  getDeviceVoice: () => ({
    ...voice,
    hasVoice: voice.available,
    canPlay: () => voice.available,
    slow: false,
  }),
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

  it('gives null when the table does not load', async () => {
    expect(await tryLoadSpeller(() => Promise.reject(new Error('offline')))).toBeNull();
    expect(await tryLoadSpeller(() => Promise.resolve(speller))).toBe(speller);
  });

  it('fails a lesson for a missing table only when the setting is on', () => {
    expect(requireNames(null, false)).toBeNull();
    expect(requireNames(speller, true)).toBe(speller);
    expect(() => requireNames(null, true)).toThrow();
  });

  it('gives names for a script quiz only', () => {
    const recognition: Quiz = {
      type: 'recognition',
      target: 'te-amma',
      prompt: 'script',
      answer: 'gloss',
      choices: ['te-akka'],
    };
    const recall: Quiz = { type: 'recall', target: 'te-amma', prompt: 'gloss' };
    expect(namesForQuiz(speller, recognition, 'అ')).toBe('short a');
    expect(namesForQuiz(speller, recall, 'అ')).toBeNull();
    expect(namesForQuiz(() => null, recognition, 'అ')).toBeNull();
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
afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
  voice.available = false;
});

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
    expect(rows[0]).toBe('అమ్మ');
    // The names are in the select. They are not repeated beside it.
    expect(page.querySelectorAll('.pick .names')).toHaveLength(0);
  });

  it('hides the glyph beside a skipped matching row from assistive technology', () => {
    const step = {
      ...pairs,
      quiz: { ...pairs.quiz, left: 'gloss' as const, right: 'script' as const },
      closed: true,
      outcomes: { 'te-amma': 'skipped' as const, 'te-akka': 'skipped' as const },
    };
    const page = render(MatchingItem, { ...base, step, readOnly: true });
    expect(exposed(page)).not.toMatch(TELUGU);
    expect(page.querySelector('.pick span[lang="te"][aria-hidden="true"]')).not.toBeNull();
  });

  it('keeps the Telugu text with names off', () => {
    const page = render(ChoiceItem, { ...base, step: listening }, false);
    expect(exposed(page)).toContain('అమ్మ');
    expect(page.querySelector('.names')).toBeNull();
  });
});

describe('the offer of names turned on late', () => {
  const offered = [records[0]!, records[1]!].map((r) => createItems(records).item(r.id));
  const open = (page: Element) => (page.querySelector('button.link') as HTMLButtonElement).click();

  it('has the draft label only when a device voice is available', () => {
    voice.available = false;
    const page = render(LateNames, { items: offered });
    open(page);
    flushSync();
    expect(page.textContent).not.toContain('Draft audio');
    expect(page.querySelector('[id$="-draft"]')).toBeNull();
  });

  it('describes each play button with the label and, on iOS, the silent-mode advice', () => {
    voice.available = true;
    vi.stubGlobal('navigator', {
      userAgent: 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_0)',
      maxTouchPoints: 5,
    });
    const page = render(LateNames, { items: offered });
    open(page);
    flushSync();
    const ids = page.querySelector('button.play')!.getAttribute('aria-describedby')!.split(' ');
    expect(ids).toHaveLength(2);
    for (const id of ids) expect(page.querySelector(`#${id}`)?.textContent).toBeTruthy();
    expect(page.textContent).toContain('Silent');
  });
});
