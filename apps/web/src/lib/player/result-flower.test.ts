// The small flower of the skin in the heading of a result (docs/design-standard/components/
// feedback.md, "Result bar", row "Heading" and rule 7): only a right result has it, and it is a
// decoration that a screen reader does not get.
import { flushSync, mount, unmount } from 'svelte';
import { afterEach, describe, expect, it } from 'vitest';

import { createLessonEngine } from '../lesson/engine';
import type { Outcome, Step } from '../lesson/types';
import { fixtureInput, lesson, records, stubCompare } from '../../test/lesson-fixtures';
import Feedback from './Feedback.svelte';
import { createItems } from './items';
import { splitLastWord } from './last-word';
import type { MatchingState } from './matching';
import MatchingResult from './MatchingResult.svelte';
import { OUTCOME_TITLE } from './messages';
import type { QuizStepState } from './quiz-items';
import { check, reveal, setDraft, startSession, type AnswerValue } from './session';

const engine = createLessonEngine(stubCompare);
const sound = { on: true, voice: true };
const items = createItems(records);
const [A, B, C] = ['te-amma', 'te-akka', 'te-anna'] as const;

const CHOICE: Step = {
  kind: 'quiz',
  quiz: { type: 'recognition', target: A, prompt: 'script', answer: 'gloss', choices: [B, C] },
};
const RECALL: Step = { kind: 'quiz', quiz: { type: 'recall', target: C, prompt: 'gloss' } };
const MATCHING: Step = {
  kind: 'quiz',
  quiz: { type: 'matching', pairs: [A, B, C], left: 'script', right: 'gloss' },
};

const start = (step: Step) =>
  startSession(engine, fixtureInput({ lesson: { ...lesson, steps: [step] } }), sound).session;

/** The state of the step after "Check" with this answer, and the answer. */
function answered(step: Step, draft: AnswerValue[]) {
  const { session, changed } = check(engine, setDraft(start(step), draft), sound);
  expect(changed).toBe(true);
  return { step: session.engine.step as QuizStepState, draft };
}

const picks = (...pairs: [string, string][]) => pairs.map(([left, right]) => ({ left, right }));

let cleanup = () => {};
afterEach(() => cleanup());

/** The heading of the result that the component shows. */
function heading(render: (target: HTMLElement) => Record<string, unknown>): HTMLElement {
  const target = document.body.appendChild(document.createElement('div'));
  const component = render(target);
  flushSync();
  cleanup = () => {
    void unmount(component);
    target.remove();
  };
  const found = target.querySelector<HTMLElement>('h2.fb-title');
  if (!found) throw new Error('The result has no heading.');
  return found;
}

const feedback = (props: { step: QuizStepState; draft: AnswerValue[] }) =>
  heading((target) => mount(Feedback, { target, props: { ...props, items } }));

const flowers = (title: HTMLElement) => [...title.querySelectorAll('svg.fb-flower')];

/** The one flower of a heading. It is in the span of the last word, after that word. */
function expectFlower(title: HTMLElement) {
  const [flower, ...more] = flowers(title);
  expect(more).toEqual([]);
  const words = title.lastElementChild!;
  expect(words.tagName).toBe('SPAN');
  expect(words.textContent).toBe(title.textContent?.trim());
  // The span that does not wrap has only the last word and the flower, with no space.
  const last = words.lastElementChild!;
  expect([...words.children]).toEqual([last]);
  expect(last.tagName).toBe('SPAN');
  expect(last.className).toBe('fb-last');
  expect(last.textContent).toMatch(/^\S+$/);
  expect([...last.children]).toEqual([flower]);
  expect(last.firstChild?.nodeType).toBe(Node.TEXT_NODE);
  expect(last.firstChild?.textContent).toBe(last.textContent);
  // The words before it end with the space at which a line can break.
  const start = words.textContent!.slice(0, -last.textContent!.length);
  expect(start).toMatch(/^(.*\S )?$/);
  const before = [...words.childNodes].filter((node) => node !== last && node.textContent);
  expect(before.map((node) => [node.nodeType, node.textContent])).toEqual(
    start ? [[Node.TEXT_NODE, start]] : [],
  );
  // A decoration: no name, no role and no text. It cannot get the focus.
  expect(flower!.getAttribute('aria-hidden')).toBe('true');
  expect(flower!.hasAttribute('role')).toBe(false);
  expect(flower!.hasAttribute('aria-label')).toBe(false);
  expect(flower!.hasAttribute('tabindex')).toBe(false);
  expect(flower!.querySelector('title, desc, text')).toBeNull();
  expect(flower!.textContent?.trim()).toBe('');
  // 8 petals and the center.
  expect(flower!.querySelectorAll('circle')).toHaveLength(9);
}

describe('splitLastWord', () => {
  it.each([
    ['Right', '', 'Right'],
    ['Not quite', 'Not ', 'quite'],
    ['3 of 3 pairs right on the first try', '3 of 3 pairs right on the first ', 'try'],
    ['', '', ''],
  ])('splits "%s" before its last word', (text, start, last) => {
    expect(splitLastWord(text)).toEqual([start, last]);
  });
});

describe('the small flower of a result', () => {
  it('is after the words of "Right", for a right choice', () => {
    const title = feedback(answered(CHOICE, [A]));
    expect(title.textContent?.trim()).toBe('Right');
    expectFlower(title);
  });

  it('is after the words of "Right", for a right typed answer', () => {
    const title = feedback(answered(RECALL, ['anna']));
    expect(title.textContent?.trim()).toBe('Right');
    expectFlower(title);
  });

  it('is not in "Not quite"', () => {
    const title = feedback(answered(CHOICE, [B]));
    expect(title.textContent?.trim()).toBe('Not quite');
    expect(flowers(title)).toEqual([]);
  });

  it.each<Outcome>(['hint', 'skipped'])('is not in the result "%s"', (outcome) => {
    const right = answered(CHOICE, [A]);
    const title = feedback({ ...right, step: { ...right.step, outcome } as QuizStepState });
    expect(title.textContent?.trim()).toBe(OUTCOME_TITLE[outcome]);
    expect(flowers(title)).toEqual([]);
  });
});

describe('the small flower of a matching result', () => {
  const matching = (props: { step: QuizStepState; draft: AnswerValue[] }) =>
    heading((target) =>
      mount(MatchingResult, {
        target,
        props: { step: props.step as MatchingState, draft: props.draft, items },
      }),
    );

  it('is after the words, when each pair is right on the first try', () => {
    const title = matching(answered(MATCHING, picks([A, A], [B, B], [C, C])));
    expect(title.textContent?.trim()).toBe('3 of 3 pairs right on the first try');
    expectFlower(title);
  });

  it('is in the result that Feedback shows for a matching step', () => {
    const title = feedback(answered(MATCHING, picks([A, A], [B, B], [C, C])));
    expectFlower(title);
  });

  it('is not there with a wrong pair', () => {
    const title = matching(answered(MATCHING, picks([A, B], [B, A], [C, C])));
    expect(title.textContent?.trim()).toBe('1 of 3 pairs right on the first try');
    expect(flowers(title)).toEqual([]);
  });

  it('is not there after "Show answer", which counts as a hint', () => {
    const { session } = reveal(engine, start(MATCHING), sound);
    const title = matching({ step: session.engine.step as QuizStepState, draft: [] });
    expect(title.textContent?.trim()).toBe(OUTCOME_TITLE.hint);
    expect(flowers(title)).toEqual([]);
  });

  it('is not there when one right pair counts as a hint', () => {
    const right = answered(MATCHING, picks([A, A], [B, B], [C, C]));
    const step = right.step as MatchingState;
    const hinted = { ...step, outcomes: { ...step.outcomes, [A]: 'hint' as const } };
    const title = matching({ step: hinted, draft: right.draft });
    expect(title.textContent?.trim()).toBe(OUTCOME_TITLE.hint);
    expect(flowers(title)).toEqual([]);
  });

  it('is not there for a step that the learner skipped', () => {
    const right = answered(MATCHING, picks([A, A], [B, B], [C, C]));
    const step = right.step as MatchingState;
    const outcomes = Object.fromEntries(step.left.map((ref) => [ref, 'skipped' as const]));
    const title = matching({ step: { ...step, outcomes }, draft: [] });
    expect(title.textContent?.trim()).toBe(OUTCOME_TITLE.skipped);
    expect(flowers(title)).toEqual([]);
  });
});
