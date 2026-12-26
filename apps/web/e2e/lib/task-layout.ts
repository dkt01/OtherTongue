/**
 * Checks of a task page of the lesson player against its pinned parts and the Telugu keyboard
 * panel (docs/design-standard/accessibility.md, "Tests for pinned parts"). lesson-layout.spec.ts
 * and typed-step-layout.spec.ts use them.
 */
import { expect, type Page } from '@playwright/test';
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
 */
export function look(page: Page) {
  return page.evaluate((selector) => {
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
    const text = control.getAttribute('aria-label') ?? control.textContent ?? '';
    const name = `${control.tagName} ${text.trim().slice(0, 30)}`.trim();
    const box = control.getBoundingClientRect();
    const hit = document.elementFromPoint(box.left + box.width / 2, box.top + box.height / 2);
    let problem: string | null = null;
    if (box.top < -0.5 || box.bottom > window.innerHeight + 0.5) problem = 'not fully in view';
    else if (!hit || !(control.contains(hit) || hit.closest('label')?.contains(control))) {
      problem = 'not on top';
    }
    for (const part of parts) {
      if (part.contains(control)) continue;
      const edge = part.getBoundingClientRect();
      if (box.bottom > edge.top + 0.5 && box.top < edge.bottom - 0.5) problem = 'under a part';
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
