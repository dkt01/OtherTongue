// A "New words" step on the step screen: one word on each screen, "Next word" and "Back", the
// status line and the focus. The file name has `.svelte.`, so that the props can be a `$state`.
import { flushSync, mount, tick, unmount } from 'svelte';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { createLessonEngine } from '../lesson/engine';
import { fixtureInput, records, stubCompare } from '../../test/lesson-fixtures';
import { createItems } from './items';
import { letterNamingContext } from './letter-names';
import { createPressGuard, DOUBLE_PRESS_MS } from './press';
import { leaveStep, show, startSession, type Session } from './session';
import StepScreen from './StepScreen.svelte';
import type { PlayerRecord } from './types';
import { UNPIN_WATCH_FRAMES } from './word-pager';

// The step screen reads the device voice from the lesson player context.
vi.mock('./device-voice.svelte', () => ({
  getDeviceVoice: () => ({
    hasVoice: true,
    slow: false,
    recheck: false,
    rejected: false,
    toggleSlow: () => {},
    ask: () => false,
    canPlay: () => true,
  }),
}));

const MEANINGS: Record<string, string> = {
  'te-amma': 'mother',
  'te-akka': 'older sister',
  'te-anna': 'older brother',
};
const items = createItems(
  records.map((record): PlayerRecord =>
    record.type === 'note' ? record : { ...record, gloss_en: [MEANINGS[record.id] ?? 'word'] },
  ),
);
const engine = createLessonEngine(stubCompare);
const sound = { on: true, voice: true };
/** Step 1 of the fixture lesson: "New words" with అమ్మ, అక్క and అన్న. */
const first = () => startSession(engine, fixtureInput(), sound).session;
/** The session after `count` presses of "Continue". */
function after(count: number): Session {
  let session = first();
  for (let i = 0; i < count; i++) session = leaveStep(engine, session, sound).session;
  return session;
}
/** A lesson of "New words" steps only, at its first step. Each list is the words of one step. */
function wordSteps(...lists: string[][]): Session {
  const input = fixtureInput();
  const steps = lists.map((list) => ({ kind: 'present' as const, items: list, say_aloud: false }));
  return startSession(engine, { ...input, lesson: { ...input.lesson, steps } }, sound).session;
}
/** The letter names of the test: not real names. */
const namesOf = (script: string) => `names of ${script}`;

let cleanup = () => {};
afterEach(() => {
  cleanup();
  vi.useRealTimers();
});

function render(
  session: Session,
  {
    pinned = true,
    helpers = {},
    letterNames = false,
    accept = () => true,
  }: {
    pinned?: boolean;
    helpers?: { romanization?: boolean; english?: boolean };
    /** The "Quiz letters as names" setting. */
    letterNames?: boolean;
    accept?: (control: string, clicks?: number) => boolean;
  } = {},
) {
  const calls = { main: 0, back: 0, next: 0 };
  const props = $state({
    draft: false,
    session,
    items,
    sound,
    helpers: { romanization: true, english: true, sound: true, ...helpers },
    message: '',
    feedbackKey: 0,
    announcement: '',
    accept,
    ontoggle: () => {},
    onclose: () => {},
    onmain: () => void (calls.main += 1),
    onback: () => void (calls.back += 1),
    onnext: () => void (calls.next += 1),
    onreveal: () => {},
    onskip: () => {},
    onsoundoff: () => {},
    onreading: () => {},
    onfail: () => {},
    onworked: () => {},
    onplayed: () => {},
    ondraft: () => {},
    onretype: () => {},
    onwithout: () => {},
    letterNames,
    offered: [],
    namesNote: null,
    onletternames: () => {},
  });
  const target = document.body.appendChild(document.createElement('main'));
  // layout/pinned.ts sets this attribute on the page of the lesson player.
  target.setAttribute('data-pinned', String(pinned));
  // As the lesson player does: the names show while the setting is on.
  const context = letterNamingContext((script) => (props.letterNames ? namesOf(script) : null));
  const app = mount(StepScreen, { target, props, context });
  flushSync();
  cleanup = () => {
    void unmount(app);
    target.remove();
  };
  const buttons = () =>
    [...target.querySelectorAll('.abar .actions button')].map((b) => b.textContent!.trim());
  const button = (name: string) =>
    [...target.querySelectorAll<HTMLButtonElement>('.abar .actions button')].find(
      (b) => b.textContent!.trim() === name,
    )!;
  /** Presses a button of the action bar as a keyboard does: the button has the focus. */
  async function press(name: string) {
    button(name).focus();
    button(name).click();
    await tick();
    flushSync();
  }
  /** A press with a mouse. `clicks` is the click count of the browser (`MouseEvent.detail`). */
  async function click(name: string, clicks: number) {
    button(name).focus();
    button(name).dispatchEvent(new MouseEvent('click', { bubbles: true, detail: clicks }));
    await tick();
    flushSync();
  }
  return {
    target,
    calls,
    buttons,
    button,
    press,
    click,
    /** The learner changes a helper switch. */
    setHelpers(more: { romanization?: boolean; english?: boolean; sound?: boolean }) {
      props.helpers = { ...props.helpers, ...more };
      flushSync();
    },
    setLetterNames(on: boolean) {
      props.letterNames = on;
      flushSync();
    },
    word: () => target.querySelector('.word [data-word]')!.textContent,
    place: () => target.querySelector('.wpager')?.textContent?.trim(),
    status: () => target.querySelector('[data-word-status]')!.textContent!.trim(),
    show(next: Session) {
      props.session = next;
      flushSync();
    },
  };
}

describe('a "New words" step', () => {
  it('shows the first word only, with its place and no "Back"', () => {
    const screen = render(first());
    expect(screen.target.querySelectorAll('.word')).toHaveLength(1);
    expect(screen.word()).toBe('అమ్మ');
    expect(screen.place()).toBe('Word 1 of 3');
    expect(screen.buttons()).toEqual(['Next word']);
    expect(screen.status()).toBe('');
  });

  it('goes to the next word with "Next word", and leaves the step after the last word', async () => {
    const screen = render(first());
    await screen.press('Next word');
    expect(screen.word()).toBe('అక్క');
    expect(screen.place()).toBe('Word 2 of 3');
    expect(screen.buttons()).toEqual(['Back', 'Next word']);

    await screen.press('Next word');
    expect(screen.word()).toBe('అన్న');
    expect(screen.place()).toBe('Word 3 of 3');
    expect(screen.buttons()).toEqual(['Back', 'Continue']);
    // The words are one step for the engine: the player gets no press until now.
    expect(screen.calls).toEqual({ main: 0, back: 0, next: 0 });

    await screen.press('Continue');
    expect(screen.calls.main).toBe(1);
    expect(screen.word()).toBe('అన్న');
  });

  it('goes to the word before with "Back"', async () => {
    const screen = render(first());
    await screen.press('Next word');
    await screen.press('Next word');
    await screen.press('Back');
    expect(screen.word()).toBe('అక్క');
    await screen.press('Back');
    expect(screen.word()).toBe('అమ్మ');
    expect(screen.buttons()).toEqual(['Next word']);
    expect(screen.calls.back).toBe(0);
  });

  it('marks the dots: done, current and not done', async () => {
    const screen = render(first());
    await screen.press('Next word');
    const dots = screen.target.querySelector('.wpager .dots')!;
    expect(dots.getAttribute('aria-hidden')).toBe('true');
    expect([...dots.children].map((dot) => dot.className)).toEqual(['done', 'now', 'todo']);
  });

  it('ignores a press that the press guard refuses', async () => {
    const screen = render(first(), { accept: () => false });
    await screen.press('Next word');
    expect(screen.word()).toBe('అమ్మ');
    expect(screen.calls.main).toBe(0);
  });

  // A learner presses the same button for each word. After the first word move of a step, the
  // guard has only the time: a browser gives a click count of 2 to a second press some hundred ms
  // later.
  it('gives the press guard the click count for the first word move of a step only', async () => {
    const seen: unknown[][] = [];
    const accept = (...args: unknown[]) => {
      seen.push(args);
      return true;
    };
    const screen = render(first(), { accept });
    await screen.click('Next word', 1);
    await screen.click('Next word', 2);
    expect(screen.word()).toBe('అన్న');
    await screen.click('Back', 2);
    expect(seen).toEqual([['main', 1], ['main'], ['back']]);
  });

  // The first press of the double click is on "Continue" of the step before. The main button of
  // the new step is at the same place, so the second press is on "Next word".
  it('ignores the second press of a slow double click that brought the step in', async () => {
    let now = 1000;
    const accept = createPressGuard(() => now);
    const before = wordSteps(['te-amma'], ['te-akka', 'te-anna', 'te-amma']);
    const screen = render(before, { accept });
    // As the lesson player does for "Continue": it asks the guard, then it shows the next step.
    expect(accept('main', 1)).toBe(true);
    screen.show(leaveStep(engine, before, sound).session);
    expect(screen.word()).toBe('అక్క');

    now += DOUBLE_PRESS_MS + 1;
    await screen.click('Next word', 2);
    expect(screen.word()).toBe('అక్క');
    expect(screen.place()).toBe('Word 1 of 3');

    // A new press moves. After it, a click count of 2 does not stop the next move.
    now += DOUBLE_PRESS_MS + 1;
    await screen.click('Next word', 1);
    expect(screen.word()).toBe('అన్న');
    now += DOUBLE_PRESS_MS + 1;
    await screen.click('Next word', 2);
    expect(screen.word()).toBe('అమ్మ');
  });

  it('gives the click count again after the screen comes back to the step', async () => {
    const seen: unknown[][] = [];
    const accept = (...args: unknown[]) => {
      seen.push(args);
      return true;
    };
    const later = after(1);
    const screen = render(show(engine, later, 0, sound).session, { accept });
    await screen.click('Next word', 1);
    screen.show(later);
    screen.show(show(engine, later, 0, sound).session);
    await screen.click('Back', 2);
    expect(seen).toEqual([
      ['next', 1],
      ['back', 2],
    ]);
  });

  it('with the guard of the player, ignores a second press in the guard time', async () => {
    let now = 1000;
    const screen = render(first(), { accept: createPressGuard(() => now) });
    await screen.press('Next word');
    now += DOUBLE_PRESS_MS - 1;
    await screen.press('Next word');
    expect(screen.word()).toBe('అక్క');
    now += DOUBLE_PRESS_MS;
    await screen.press('Next word');
    expect(screen.word()).toBe('అన్న');
  });

  it('has no dots and no "Next word" for a step of one word', () => {
    const screen = render(wordSteps(['te-amma']));
    expect(screen.place()).toBeUndefined();
    expect(screen.buttons()).toEqual(['Continue']);
  });
});

describe('the status line of a "New words" step', () => {
  it('is a polite status region that is in the page before it has text', () => {
    const screen = render(first());
    const line = screen.target.querySelector('[data-word-status]')!;
    expect(line.getAttribute('role')).toBe('status');
    expect(line.hasAttribute('aria-live')).toBe(false);
    expect(line.textContent!.trim()).toBe('');
  });

  it('says the new word with its place and its helpers', async () => {
    const screen = render(first());
    await screen.press('Next word');
    expect(screen.status()).toBe('Word 2 of 3: అక్క, akka, older sister');
    await screen.press('Back');
    expect(screen.status()).toBe('Word 1 of 3: అమ్మ, amma, mother');
  });

  it('marks the language of the Telugu word and of the romanization', async () => {
    const screen = render(first());
    await screen.press('Next word');
    const line = screen.target.querySelector('[data-word-status]')!;
    expect(line.querySelector('[lang="te"]')!.textContent).toBe('అక్క');
    expect(line.querySelector('[lang="te-Latn"]')!.textContent).toBe('akka');
  });

  it.each([
    [{ romanization: false }, 'Word 2 of 3: అక్క, older sister'],
    [{ english: false }, 'Word 2 of 3: అక్క, akka'],
    [{ romanization: false, english: false }, 'Word 2 of 3: అక్క'],
  ])('has only the helpers that are on: %o', async (helpers, expected) => {
    const screen = render(first(), { helpers });
    await screen.press('Next word');
    expect(screen.status()).toBe(expected);
  });

  it('becomes empty when the learner changes a helper that the card shows', async () => {
    const screen = render(first());
    await screen.press('Next word');
    expect(screen.status()).toBe('Word 2 of 3: అక్క, akka, older sister');
    // The line has no part for the sound, so it stays.
    screen.setHelpers({ sound: false });
    expect(screen.status()).toBe('Word 2 of 3: అక్క, akka, older sister');
    screen.setHelpers({ romanization: false });
    expect(screen.status()).toBe('');

    // The next move says the parts that are on now.
    await screen.press('Next word');
    expect(screen.status()).toBe('Word 3 of 3: అన్న, older brother');
    screen.setHelpers({ english: false });
    expect(screen.status()).toBe('');

    await screen.press('Back');
    expect(screen.status()).toBe('Word 2 of 3: అక్క');
    // A helper that goes on: the card shows a part that the line does not say.
    screen.setHelpers({ english: true });
    expect(screen.status()).toBe('');
  });

  it('becomes empty when the letter names go off', async () => {
    const screen = render(first(), { letterNames: true });
    await screen.press('Next word');
    expect(screen.status()).toBe(`Word 2 of 3: అక్క, ${namesOf('అక్క')}, akka, older sister`);
    screen.setLetterNames(false);
    expect(screen.status()).toBe('');
  });

  it('says nothing when the screen comes to another step and back', async () => {
    const screen = render(first());
    await screen.press('Next word');
    const later = after(1);
    screen.show(later);
    expect(screen.status()).toBe('');
    screen.show(show(engine, later, 0, sound).session);
    expect(screen.status()).toBe('');
  });
});

describe('the focus after "Next word" and "Back"', () => {
  it('stays on the button while the bars are pinned', async () => {
    const screen = render(first());
    await screen.press('Next word');
    expect(document.activeElement).toBe(screen.button('Next word'));
    await screen.press('Next word');
    // The same button is now "Continue".
    expect(document.activeElement).toBe(screen.button('Continue'));
    await screen.press('Back');
    expect(document.activeElement).toBe(screen.button('Back'));
  });

  it('goes to the main button when "Back" goes away on the first word', async () => {
    const screen = render(first());
    await screen.press('Next word');
    await screen.press('Back');
    expect(screen.buttons()).toEqual(['Next word']);
    expect(document.activeElement).toBe(screen.button('Next word'));
  });

  it('moves to the new word when no bar is pinned', async () => {
    const screen = render(first(), { pinned: false });
    await screen.press('Next word');
    const word = screen.target.querySelector('.word [data-word]')!;
    expect(word.textContent).toBe('అక్క');
    expect(word.getAttribute('tabindex')).toBe('-1');
    expect(document.activeElement).toBe(word);
    // The word is text with its language. It is not a control.
    expect(word.tagName).toBe('P');
    expect(word.getAttribute('lang')).toBe('te');
  });

  // The new buttons can make the bars too high. layout/pinned.ts sees that in a later frame.
  it('moves to the new word when the press ends the pinned layout', async () => {
    const screen = render(first());
    await screen.press('Next word');
    expect(document.activeElement).toBe(screen.button('Next word'));
    screen.target.setAttribute('data-pinned', 'false');
    const word = screen.target.querySelector('.word [data-word]')!;
    await vi.waitFor(() => expect(document.activeElement).toBe(word));
  });

  it('stays where the learner moved it when the pinned layout ends later', async () => {
    const screen = render(first());
    await screen.press('Next word');
    // The learner moves the focus in the bar. The watch of the press ends.
    screen.button('Back').focus();
    screen.target.setAttribute('data-pinned', 'false');
    // The observer of the screen gets the change in a microtask.
    await tick();
    expect(document.activeElement).toBe(screen.button('Back'));
  });

  it('moves to the new word when the press ends the pinned layout in a later frame', async () => {
    vi.useFakeTimers({ toFake: ['requestAnimationFrame', 'cancelAnimationFrame'] });
    const screen = render(first());
    await screen.press('Next word');
    for (let frame = 1; frame < UNPIN_WATCH_FRAMES; frame += 1) vi.advanceTimersToNextFrame();
    screen.target.setAttribute('data-pinned', 'false');
    await tick();
    expect(document.activeElement).toBe(screen.target.querySelector('.word [data-word]'));
  });

  // For example, the learner turns the phone some time after the press.
  it('stays on the button when the pinned layout ends after the frames of the press', async () => {
    vi.useFakeTimers({ toFake: ['requestAnimationFrame', 'cancelAnimationFrame'] });
    const screen = render(first());
    await screen.press('Next word');
    for (let frame = 1; frame <= UNPIN_WATCH_FRAMES; frame += 1) vi.advanceTimersToNextFrame();
    screen.target.setAttribute('data-pinned', 'false');
    await tick();
    expect(document.activeElement).toBe(screen.button('Next word'));
  });
});

describe('a "New words" step as an earlier step', () => {
  it('comes in at the last word after a move back from a later step', () => {
    const later = after(1);
    const screen = render(later);
    screen.show(show(engine, later, 0, sound).session);
    expect(screen.word()).toBe('అన్న');
    expect(screen.place()).toBe('Word 3 of 3');
    // The next step is the current step, so the main button goes there.
    expect(screen.buttons()).toEqual(['Back', 'Return to step 2']);
  });

  it('comes in at the first word after a move forward', () => {
    const start = wordSteps(['te-amma', 'te-akka'], ['te-anna', 'te-amma']);
    const screen = render(start);
    // "Continue" on step 1: step 2 comes in.
    const later = leaveStep(engine, start, sound).session;
    screen.show(later);
    expect(screen.word()).toBe('అన్న');
    expect(screen.place()).toBe('Word 1 of 2');
    // Back to step 1: its last word. Then forward again: the first word of step 2.
    screen.show(show(engine, later, 0, sound).session);
    expect(screen.word()).toBe('అక్క');
    screen.show(show(engine, later, 1, sound).session);
    expect(screen.word()).toBe('అన్న');
    expect(screen.place()).toBe('Word 1 of 2');
  });

  it('has "Next word" before the main button, then "Next step"', async () => {
    const later = after(2);
    const screen = render(show(engine, later, 0, sound).session);
    expect(screen.buttons()).toEqual(['Next word', 'Return to step 3']);
    await screen.press('Next word');
    expect(screen.buttons()).toEqual(['Back', 'Next word', 'Return to step 3']);
    await screen.press('Next word');
    expect(screen.word()).toBe('అన్న');
    expect(screen.buttons()).toEqual(['Back', 'Next step', 'Return to step 3']);
    expect(document.activeElement).toBe(screen.button('Next step'));
    expect(screen.calls.next).toBe(0);
    await screen.press('Next step');
    expect(screen.calls.next).toBe(1);
  });

  it('moves the focus to the main button when "Next word" goes away', async () => {
    const later = after(1);
    const screen = render(show(engine, later, 0, sound).session);
    screen.show(later);
    screen.show(show(engine, later, 0, sound).session);
    await screen.press('Back');
    expect(screen.buttons()).toEqual(['Back', 'Next word', 'Return to step 2']);
    await screen.press('Next word');
    expect(screen.buttons()).toEqual(['Back', 'Return to step 2']);
    expect(document.activeElement).toBe(screen.button('Return to step 2'));
  });

  it('goes to the step before with "Back" on the first word', async () => {
    const later = after(2);
    const screen = render(show(engine, later, 1, sound).session);
    await screen.press('Back');
    expect(screen.calls.back).toBe(1);
  });
});
