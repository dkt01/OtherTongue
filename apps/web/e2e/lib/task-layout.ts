/**
 * Checks of a task page of the lesson player against its pinned parts and the Telugu keyboard
 * panel (docs/design-standard/accessibility.md, "Tests for pinned parts"). lesson-layout.spec.ts
 * and typed-step-layout.spec.ts use them.
 */
import { expect, type Locator, type Page } from '@playwright/test';
import type { PlayerRecord } from '../../src/lib/player/types';
import { fixture, heading } from './lesson';

/** The share of the viewport height that the content keeps. */
export const CONTENT_SHARE = 0.5;
/** The same while the Telugu keyboard panel is open. */
export const KEYS_CONTENT_SHARE = 0.3;
/** The largest share of the viewport height that the Telugu keyboard panel takes. */
export const KEYS_SHARE = 0.56;

// Test data, not course content.
const word = {
  type: 'lexeme',
  id: 'te-kana',
  script: 'కన',
  romanization_iso15919: 'kana',
  romanization_casual: ['kana'],
  part_of_speech: 'noun',
  gloss_en: ['test word'],
} as PlayerRecord;

/** A draft lesson of 2 steps: a multiple choice quiz and a typed answer with the Telugu keyboard. */
export const quizThenTyping = {
  ...fixture,
  draft: true,
  lesson: {
    ...fixture.lesson,
    new_items: [],
    steps: [
      fixture.lesson.steps[2]!,
      {
        kind: 'quiz' as const,
        quiz: { type: 'typing' as const, target: 'te-kana', prompt: 'gloss' as const },
      },
    ],
  },
  records: [...fixture.records, word],
};

/** The same lesson with only the typed answer. Its right answer is "కన". */
export const typingOnly = {
  ...quizThenTyping,
  lesson: { ...quizThenTyping.lesson, steps: [quizThenTyping.lesson.steps[1]!] },
};

/** The parts that stay in view while the page is pinned: the 2 bars, and the banner of a failed save. */
const PARTS = ':scope > header, :scope > .abar, :scope > .save-failed';

/**
 * The control that has the focus, against the parts that stay in view: the parts of `PARTS` while
 * they are pinned, and the keyboard panel.
 *
 * - `free` is the share of the viewport height that is not below such a part.
 * - `keys` is the share of the viewport height that the keyboard panel takes. 0 with no panel.
 * - `pinned` is true while the bars are pinned.
 * - `keyed` is true if the control is a field with the on-screen keyboard, or the switch of its
 *   keys. The keyboard panel is open while such a control has the focus.
 * - `problem` says how a part covers the control. It checks the rectangles, and it does a hit test
 *   at the center of the control.
 *
 * For a radio button or a checkbox in a label, the rectangle is that of the label. The label is the
 * card that the learner sees: it has the touch target and the focus ring (`.opt:focus-within` in
 * src/lib/player/lesson.css). `name` then has the text of the label.
 *
 * An edge can cut less than 1 px of the rectangle (`SLACK`). Chromium scrolls by whole px, and the
 * layout has parts of a px. In Chromium, the top edge of an answer card was 0.55 px above the
 * view after the page scrolled it fully into view.
 */
export function look(page: Page) {
  return page.evaluate((selector) => {
    const SLACK = 1;
    const lesson = document.querySelector('main.lesson')!;
    const pinned = lesson.getAttribute('data-pinned') === 'true';
    const panel = document.querySelector('#ot-keyboard-panel');
    const parts = [...(pinned ? lesson.querySelectorAll(selector) : []), ...(panel ? [panel] : [])];
    const taken = parts.reduce((sum, part) => sum + part.getBoundingClientRect().height, 0);
    const free = (window.innerHeight - taken) / window.innerHeight;
    const keys = (panel?.getBoundingClientRect().height ?? 0) / window.innerHeight;
    const control = document.activeElement as HTMLElement | null;
    if (!control || control === document.body) {
      return { free, keys, pinned, keyed: false, name: null, problem: null };
    }
    const keyed = control.matches('[aria-keyshortcuts], [data-keyboard-toggle]');
    const card = control.matches('input[type="radio"], input[type="checkbox"]')
      ? control.closest('label')
      : null;
    const text = control.getAttribute('aria-label') ?? (card ?? control).textContent ?? '';
    const words = card ? text.replace(/\s+/g, ' ') : text;
    const name = `${control.tagName} ${words.trim().slice(0, 30)}`.trim();
    const box = (card ?? control).getBoundingClientRect();
    const hit = document.elementFromPoint(box.left + box.width / 2, box.top + box.height / 2);
    let problem: string | null = null;
    if (box.top <= -SLACK || box.bottom >= window.innerHeight + SLACK)
      problem = 'not fully in view';
    else if (!hit || !(control.contains(hit) || hit.closest('label')?.contains(control))) {
      problem = 'not on top';
    }
    for (const part of parts) {
      if (part.contains(control)) continue;
      const edge = part.getBoundingClientRect();
      if (box.bottom >= edge.top + SLACK && box.top <= edge.bottom - SLACK)
        problem = 'under a part';
    }
    return { free, keys, pinned, keyed, name, problem };
  }, PARTS);
}

/**
 * Waits until the page measured its parts again. layout/pinned.ts does not measure at once: the
 * browser reports a new size of a part in one animation frame, and the helper measures in the
 * next one. The frame of the helper is asked for before the second frame of this function, so it
 * runs first. Without this wait, a late frame lets the test read the layout of the old sizes.
 */
export function measured(page: Page) {
  return page.evaluate(
    () =>
      new Promise<void>((done) => requestAnimationFrame(() => requestAnimationFrame(() => done()))),
  );
}

/**
 * Moves the focus with Tab through each control of the screen, from the heading. No part covers a
 * control that has the focus (WCAG 2.4.11). The content keeps `share` of the viewport height. While
 * the keyboard panel is open, the content keeps `KEYS_CONTENT_SHARE`, and the panel takes
 * `KEYS_SHARE` or less. It gives the names of the controls, in the order of the keyboard.
 */
export async function walk(page: Page, share = CONTENT_SHARE) {
  await heading(page).focus();
  const names: string[] = [];
  for (let stop = 0; stop < 40; stop++) {
    await page.keyboard.press('Tab');
    const { name, keyed } = await look(page);
    // The focus left the page, or it is in the keyboard panel, which is after the page.
    if (!name || names.includes(name)) break;
    // The panel opens some time after the focus comes, and it closes at once when the focus goes.
    if (keyed) await expect(page.locator('#ot-keyboard-panel'), name).toBeVisible();
    await measured(page);
    // A poll: the page scrolls a moment after the keyboard panel opens.
    await expect.poll(async () => (await look(page)).problem, { message: name }).toBeNull();
    const { free, keys } = await look(page);
    expect(keys > 0, name).toBe(keyed);
    expect(free, name).toBeGreaterThanOrEqual(keys > 0 ? KEYS_CONTENT_SHARE : share);
    expect(keys, name).toBeLessThanOrEqual(KEYS_SHARE);
    names.push(name);
  }
  return names;
}

/**
 * Moves the focus through the answer choices of a quiz step, as a learner with a keyboard does. No
 * choice is selected at the start. An arrow key selects the choice that it goes to.
 *
 * 1. With Tab from the heading to the first choice.
 * 2. With ArrowDown to the last choice, then with Tab to the button `after` in the action bar, and
 *    with Shift+Tab back to the last choice.
 * 3. With ArrowUp to the first choice, then to `after` and back again.
 *
 * After each key that brings the focus to a choice, no part covers the card of that choice (`look`).
 * The first choice stays selected.
 */
export async function walkChoices(page: Page, after: string) {
  const radios = page.getByRole('radio');
  const count = await radios.count();
  expect(count).toBeGreaterThan(1);

  /** Presses `key` until `target` has the focus. */
  const go = async (key: string, target: Locator) => {
    for (let stop = 0; stop < 40; stop++) {
      await page.keyboard.press(key);
      if (await target.evaluate((node) => node === document.activeElement)) return;
    }
    await expect(target, key).toBeFocused();
  };
  /** The choice `index` has the focus after `key`, and its card is fully in view. */
  const shows = async (index: number, key: string) => {
    const step = `${key} to choice ${index + 1} of ${count}`;
    await expect(radios.nth(index), step).toBeFocused();
    await measured(page);
    await expect.poll(async () => (await look(page)).problem, { message: step }).toBeNull();
  };
  /** To the button in the action bar and back. The choice that is selected gets the focus. */
  const leaveAndReturn = async (index: number) => {
    await go('Tab', page.getByRole('button', { name: after, exact: true }));
    await go('Shift+Tab', radios.nth(index));
    await shows(index, `Shift+Tab from "${after}"`);
  };

  await heading(page).focus();
  await go('Tab', radios.first());
  await shows(0, 'Tab');
  for (let index = 1; index < count; index++) {
    await page.keyboard.press('ArrowDown');
    await shows(index, 'ArrowDown');
  }
  await leaveAndReturn(count - 1);
  for (let index = count - 2; index >= 0; index--) {
    await page.keyboard.press('ArrowUp');
    await shows(index, 'ArrowUp');
  }
  await leaveAndReturn(0);
}
