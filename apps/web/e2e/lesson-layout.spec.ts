// The layout of the lesson player (docs/design-standard, chapter 6, "Task pages"): the header, the
// part that scrolls and the action bar. The 3 runs are those of "Tests for pinned parts" in
// docs/design-standard/accessibility.md, for a quiz step, a result and a typed answer.
import { expect, test, type Page } from '@playwright/test';
import type { PlayerRecord } from '../src/lib/player/types';
import {
  button,
  fixture,
  goToStep,
  heading,
  openLesson,
  PAUSE_MS,
  press,
  radio,
} from './lib/lesson';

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
const quizThenTyping = {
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

const main = (page: Page) => page.locator('main.lesson');
const bar = (page: Page) => page.locator('.abar');
const result = (page: Page, name: string) => bar(page).getByRole('heading', { level: 2, name });
const field = (page: Page) => page.getByRole('textbox', { name: 'Your answer in Telugu letters' });
const panel = (page: Page) => page.getByRole('region', { name: 'Telugu keyboard' });

/**
 * The control that has the focus, against the parts that stay in view: the header and the action
 * bar while they are pinned, and the keyboard panel. `free` is the share of the viewport height
 * that is not below such a part. `problem` says how a part covers the control. It checks the
 * rectangles, and it does a hit test at the center of the control.
 */
function look(page: Page) {
  return page.evaluate(() => {
    const lesson = document.querySelector('main.lesson')!;
    const pinned = lesson.getAttribute('data-pinned') === 'true';
    const parts = [
      ...(pinned ? lesson.querySelectorAll(':scope > header, :scope > .abar') : []),
      ...document.querySelectorAll('#ot-keyboard-panel'),
    ];
    const taken = parts.reduce((sum, part) => sum + part.getBoundingClientRect().height, 0);
    const free = (window.innerHeight - taken) / window.innerHeight;
    const control = document.activeElement as HTMLElement | null;
    if (!control || control === document.body) return { free, name: null, problem: null };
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
    return { free, name, problem };
  });
}

/**
 * Moves the focus with Tab through each control of the screen, from the heading. No part covers a
 * control that has the focus (WCAG 2.4.11), and the content keeps `share` of the viewport height.
 * It gives the names of the controls, in the order of the keyboard.
 */
async function walk(page: Page, share: number) {
  await heading(page).focus();
  const names: string[] = [];
  for (let stop = 0; stop < 40; stop++) {
    await page.keyboard.press('Tab');
    const { name } = await look(page);
    // The focus left the page, or it is in the keyboard panel, which is after the page.
    if (!name || names.includes(name)) break;
    // A poll: the page scrolls a moment after the keyboard panel opens.
    await expect.poll(async () => (await look(page)).problem, { message: name }).toBeNull();
    expect((await look(page)).free, name).toBeGreaterThanOrEqual(share);
    names.push(name);
  }
  return names;
}

for (const [name, textSize, viewport] of [
  ['run 1', '100%', { width: 360, height: 553 }],
  ['run 2', '130%', { width: 360, height: 740 }],
  ['run 3', '200%', { width: 360, height: 740 }],
] as const) {
  test(`${name}: at ${textSize} text and ${viewport.width} by ${viewport.height} px, no part covers the control that has the focus`, async ({
    page,
  }) => {
    test.setTimeout(120_000);
    await page.setViewportSize(viewport);
    await openLesson(page, { data: quizThenTyping });
    await page.evaluate((size) => (document.documentElement.style.fontSize = size), textSize);

    // The lesson start.
    await expect(button(page, 'Start lesson')).toBeVisible();
    expect(await walk(page, 0.5)).toContain('BUTTON Start lesson');

    // A quiz step. "Report a problem" is the last control of the part that scrolls.
    await press(page, 'Start lesson');
    await expect(heading(page)).toHaveText('Choose the meaning');
    expect((await walk(page, 0.5)).slice(-2)).toEqual(['BUTTON Report a problem', 'BUTTON Check']);
    if (name === 'run 1') {
      // A short phone at 100% text keeps its bars: the action bar is at the bottom edge, and
      // the document does not scroll. The hidden status regions of the app shell are after the
      // page, and they are 1 px high.
      await expect(main(page)).toHaveAttribute('data-pinned', 'true');
      const edge = await bar(page).evaluate((element) => element.getBoundingClientRect().bottom);
      expect(Math.abs(edge - viewport.height)).toBeLessThan(1);
      const height = await page.evaluate(() => document.documentElement.scrollHeight);
      expect(height).toBeLessThanOrEqual(viewport.height + 1);
    }

    // A result. The focus is on its heading, and the heading is fully in view.
    await radio(page, 'older sister').check();
    await press(page, 'Check');
    await expect(result(page, 'Not quite')).toBeFocused();
    await expect(result(page, 'Not quite')).toBeInViewport({ ratio: 1 });
    expect((await look(page)).problem).toBeNull();
    expect((await walk(page, 0.5)).at(-1)).toBe('BUTTON Continue');

    // A typed answer. Only the keyboard panel stays in view, at the bottom edge.
    await press(page, 'Continue');
    await expect(heading(page)).toHaveText('Type the word in Telugu');
    await expect(main(page)).not.toHaveAttribute('data-pinned');
    await field(page).focus();
    await expect(panel(page)).toBeVisible();
    await expect.poll(async () => (await look(page)).problem).toBeNull();
    expect((await look(page)).free).toBeGreaterThanOrEqual(0.3);
    expect(await walk(page, 0.3)).toContain('BUTTON Check');
  });
}

test('after "Check", the focus is on the heading of the result, which is in no live region', async ({
  page,
}) => {
  await openLesson(page);
  await goToStep(page, 3);
  await radio(page, 'mother').check();
  await press(page, 'Check');
  const right = result(page, 'Right');
  await expect(right).toBeFocused();
  await expect(right).toHaveAccessibleDescription('You chose the right answer: అమ్మ amma mother');
  await expect(
    page.locator('[role="status"], [role="alert"], [aria-live]').filter({ has: right }),
  ).toHaveCount(0);
  await expect(bar(page)).toHaveCSS('border-top-style', 'solid');
  // "Back" is left of the main button, and before it for the keyboard.
  await page.keyboard.press('Tab');
  await expect(button(page, 'Back')).toBeFocused();
  await page.keyboard.press('Tab');
  await expect(button(page, 'Continue')).toBeFocused();
  expect((await button(page, 'Back').boundingBox())!.x).toBeLessThan(
    (await button(page, 'Continue').boundingBox())!.x,
  );

  await press(page, 'Continue');
  await press(page, 'Show answer');
  await expect(result(page, 'Counted as a hint')).toBeFocused();
});

test('a wrong answer has the same bar, with "Not quite", a dashed edge and the right answer', async ({
  page,
}) => {
  await openLesson(page);
  await goToStep(page, 3);
  await radio(page, 'older sister').check();
  await press(page, 'Check');
  const wrong = result(page, 'Not quite');
  await expect(wrong).toBeFocused();
  await expect(wrong).toHaveAccessibleDescription(/The answer is: అమ్మ amma mother$/);
  await expect(bar(page)).toHaveCSS('border-top-style', 'dashed');
  await expect(button(page, 'Back')).toBeVisible();
  await expect(button(page, 'Continue')).toBeVisible();
});

test('"Report a problem" is the last item of the part that scrolls, on the start and on a step', async ({
  page,
}) => {
  await openLesson(page);
  const ends = () =>
    page.locator('.panes').evaluate((panes) => ({
      last: panes.lastElementChild?.textContent?.trim(),
      barIsAfter:
        (panes.compareDocumentPosition(document.querySelector('.abar')!) &
          Node.DOCUMENT_POSITION_FOLLOWING) !==
        0,
    }));
  await expect(button(page, 'Start lesson')).toBeVisible();
  expect(await ends()).toEqual({ last: 'Report a problem', barIsAfter: true });
  await goToStep(page, 3);
  expect(await ends()).toEqual({ last: 'Report a problem', barIsAfter: true });
  await button(page, 'Report a problem').focus();
  await page.keyboard.press('Tab');
  await expect(button(page, 'Back')).toBeFocused();
});

/** The names of the controls that lead from the start to the end of the fixture lesson. */
const WAY = [
  'Start lesson',
  'Continue',
  'Continue',
  'Show answer',
  'Continue',
  'Skip this step',
  'Show answer',
  'Continue',
  'Show answer',
  'Continue',
  'Done',
];

test.describe('on a phone', () => {
  test.use({ viewport: { width: 360, height: 740 }, hasTouch: true });

  test('a learner finishes the lesson with touch only', async ({ page }) => {
    await openLesson(page);
    for (const name of WAY) {
      await page.waitForTimeout(PAUSE_MS);
      await button(page, name).tap();
    }
    await expect(heading(page)).toHaveText('Lesson complete');
  });

  test('a learner finishes the lesson with the keyboard only', async ({ page }) => {
    await openLesson(page);
    await expect(heading(page)).toBeFocused();
    for (const name of WAY) {
      const target = button(page, name);
      await expect(target).toBeVisible();
      await page.waitForTimeout(PAUSE_MS);
      for (let stop = 0; stop < 30; stop++) {
        if (await target.evaluate((node) => node === document.activeElement)) break;
        await page.keyboard.press('Tab');
      }
      await expect(target).toBeFocused();
      await page.keyboard.press('Enter');
    }
    await expect(heading(page)).toHaveText('Lesson complete');
    await expect(heading(page)).toBeFocused();
  });
});
