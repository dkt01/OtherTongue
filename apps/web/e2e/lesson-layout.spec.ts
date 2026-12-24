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

/** The parts that stay in view while the page is pinned: the 2 bars, and the banner of a failed save. */
const PARTS = ':scope > header, :scope > .abar, :scope > .save-failed';

/**
 * The control that has the focus, against the parts that stay in view: the parts of `PARTS` while
 * they are pinned, and the keyboard panel. `free` is the share of the viewport height that is not
 * below such a part. `problem` says how a part covers the control. It checks the rectangles, and
 * it does a hit test at the center of the control.
 */
function look(page: Page) {
  return page.evaluate((selector) => {
    const lesson = document.querySelector('main.lesson')!;
    const pinned = lesson.getAttribute('data-pinned') === 'true';
    const parts = [
      ...(pinned ? lesson.querySelectorAll(selector) : []),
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
  }, PARTS);
}

/**
 * Waits until the page measured its parts again. layout/pinned.ts does not measure at once: the
 * browser reports a new size of a part in one animation frame, and the helper measures in the
 * next one. The frame of the helper is asked for before the second frame of this function, so it
 * runs first. Without this wait, a late frame lets the test read the layout of the old sizes.
 */
function measured(page: Page) {
  return page.evaluate(
    () =>
      new Promise<void>((done) => requestAnimationFrame(() => requestAnimationFrame(() => done()))),
  );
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
    await measured(page);
    // A poll: the page scrolls a moment after the keyboard panel opens.
    await expect.poll(async () => (await look(page)).problem, { message: name }).toBeNull();
    expect((await look(page)).free, name).toBeGreaterThanOrEqual(share);
    names.push(name);
  }
  return names;
}

const RUNS = [
  ['run 1', '100%', { width: 360, height: 553 }],
  ['run 2', '130%', { width: 360, height: 740 }],
  ['run 3', '200%', { width: 360, height: 740 }],
] as const;

for (const [name, textSize, viewport] of RUNS) {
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
    await measured(page);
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

// The banner of a failed save is above the header. It stays in view with the bars, so it counts in
// the 50% rule (LessonPlayer.svelte).
for (const [name, textSize, viewport] of [
  ...RUNS,
  ['a wide window', '100%', { width: 1280, height: 800 }],
] as const) {
  test(`${name}, with a failed save: the banner counts as a pinned part`, async ({ page }) => {
    test.setTimeout(120_000);
    await page.setViewportSize(viewport);
    await openLesson(page, { data: quizThenTyping });
    await page.evaluate((size) => (document.documentElement.style.fontSize = size), textSize);
    await expect(button(page, 'Start lesson')).toBeVisible();
    // Each save fails, as on a full disk.
    await page.evaluate(() => {
      window.otEventLog!.appendEvent = () => Promise.reject(new Error('full'));
    });
    await press(page, 'Start lesson');
    const banner = page.getByRole('alert').filter({ hasText: 'could not be saved' });
    await expect(banner).toBeVisible();
    await expect(heading(page)).toHaveText('Choose the meaning');

    // The button of the banner, then each control of the step.
    await button(page, 'Save again').focus();
    await measured(page);
    const onBanner = await look(page);
    expect(onBanner.problem).toBeNull();
    expect(onBanner.free).toBeGreaterThanOrEqual(0.5);
    expect((await walk(page, 0.5)).at(-1)).toBe('BUTTON Check');
    if (name === 'a wide window') {
      // With room, the banner stays in view with the bars.
      await expect(main(page)).toHaveAttribute('data-pinned', 'true');
      await expect(banner).toBeInViewport({ ratio: 1 });
    }

    // A result makes the action bar higher.
    await radio(page, 'older sister').check();
    await press(page, 'Check');
    await expect(result(page, 'Not quite')).toBeFocused();
    expect((await walk(page, 0.5)).at(-1)).toBe('BUTTON Continue');
  });
}

/**
 * How the element shows: `null` if all of it is in the viewport, above the keyboard panel and on
 * top. Otherwise the problem.
 */
function hidden(page: Page, selector: string) {
  return page.evaluate((selector) => {
    const element = document.querySelector(selector);
    if (!element) return 'not there';
    const box = element.getBoundingClientRect();
    if (box.height === 0) return 'empty';
    const panel = document.querySelector('#ot-keyboard-panel')?.getBoundingClientRect();
    if (box.top < -0.5 || box.bottom > window.innerHeight + 0.5) return 'not fully in view';
    if (panel && box.bottom > panel.top + 0.5) return 'under the keyboard panel';
    const hit = document.elementFromPoint(box.left + box.width / 2, box.top + box.height / 2);
    return hit && element.contains(hit) ? null : 'not on top';
  }, selector);
}

for (const [name, viewport] of [
  ['a phone', { width: 360, height: 740 }],
  ['a wide window', { width: 1280, height: 800 }],
] as const) {
  test(`on ${name}, the text that asks again shows above the Telugu keyboard`, async ({ page }) => {
    await page.setViewportSize(viewport);
    const typing = quizThenTyping.lesson.steps[1]!;
    await openLesson(page, {
      data: { ...quizThenTyping, lesson: { ...quizThenTyping.lesson, steps: [typing] } },
    });
    await press(page, 'Start lesson');
    await expect(heading(page)).toHaveText('Type the word in Telugu');
    await field(page).focus();
    await expect(panel(page)).toBeVisible();
    await expect.poll(async () => (await look(page)).problem).toBeNull();

    // An empty field, then English letters. Enter checks the answer, and the keyboard stays open.
    for (const [typed, text] of [
      ['', 'Type an answer.'],
      ['amma', 'This step takes Telugu letters only.'],
    ] as const) {
      await field(page).fill(typed);
      await page.waitForTimeout(PAUSE_MS);
      await page.keyboard.press('Enter');
      await expect(page.locator('.ask')).toContainText(text);
      await expect(panel(page)).toBeVisible();
      await expect.poll(() => hidden(page, '.ask > *'), { message: text }).toBeNull();
      // The field keeps the focus, and nothing covers it.
      await expect(field(page)).toBeFocused();
      expect((await look(page)).problem).toBeNull();
    }
  });
}

test('a new step starts at the top of the part that scrolls', async ({ page }) => {
  await page.setViewportSize({ width: 360, height: 553 });
  // With the draft banner above the heading: the focus on the heading does not show the banner.
  await openLesson(page, { data: { ...fixture, draft: true } });
  await press(page, 'Start lesson');
  await expect(heading(page)).toHaveText('New words');
  await expect(main(page)).toHaveAttribute('data-pinned', 'true');
  const top = () => page.locator('.panes').evaluate((panes) => panes.scrollTop);
  await button(page, 'Report a problem').focus();
  await expect.poll(top).toBeGreaterThan(0);
  await press(page, 'Continue');
  await expect(heading(page)).toHaveText('Note');
  await expect(heading(page)).toBeFocused();
  expect(await top()).toBe(0);
  await expect(page.locator('.draft-banner')).toBeInViewport({ ratio: 1 });
});

test('in the pinned layout, the scroll keys in the action bar scroll the task', async ({
  page,
}) => {
  await page.setViewportSize({ width: 360, height: 640 });
  await openLesson(page, { data: { ...fixture, draft: true } });
  await goToStep(page, 3);
  await radio(page, 'mother').check();
  await press(page, 'Check');
  await expect(result(page, 'Right')).toBeFocused();
  await measured(page);
  await expect(main(page)).toHaveAttribute('data-pinned', 'true');
  const panes = page.locator('.panes');
  const top = () => panes.evaluate((panes) => Math.round(panes.scrollTop));
  // The end of the scroll range, and the step of a page key: 90% of the height of the part
  // (scrollKeyDelta in player/task.ts). The font of `system-ui` differs between computers, and a
  // wider font gives more lines. So the range can be smaller or larger than one step: 265 px
  // against 298 px with Segoe UI, and 317 px with DejaVu Sans (the CI runner).
  const { end, step } = await panes.evaluate((panes) => ({
    end: panes.scrollHeight - panes.clientHeight,
    step: Math.round(panes.clientHeight * 0.9),
  }));
  expect(end).toBeGreaterThan(0);
  expect(step).toBeGreaterThan(0);
  /**
   * Presses a page key until the task is at its end (`direction` 1) or at its start (-1). Each
   * press scrolls one step, and it does not pass the end or the start.
   */
  const pages = async (key: string, direction: 1 | -1) => {
    const goal = direction === 1 ? end : 0;
    let at = await top();
    expect(at, key).not.toBe(goal);
    while (at !== goal) {
      at = Math.min(Math.max(at + direction * step, 0), end);
      await page.keyboard.press(key);
      await expect.poll(top, { message: `${key}, to ${at} of ${end}` }).toBe(at);
    }
  };

  // The focus is on the heading of the result.
  await page.keyboard.press('End');
  await expect.poll(top).toBe(end);
  await page.keyboard.press('Home');
  await expect.poll(top).toBe(0);
  await page.keyboard.press('ArrowDown');
  await expect.poll(top).toBeGreaterThan(0);
  await page.keyboard.press('ArrowUp');
  await expect.poll(top).toBe(0);
  await pages('Space', 1);
  await pages('Shift+Space', -1);
  await pages('PageDown', 1);
  await pages('PageUp', -1);
  await expect(result(page, 'Right')).toBeFocused();

  // On a button, the page keys and the arrow keys scroll too. Space presses the button.
  await button(page, 'Continue').focus();
  await pages('PageDown', 1);
  await page.keyboard.press('ArrowUp');
  await expect.poll(top).toBeLessThan(end);
  await expect(button(page, 'Continue')).toBeFocused();
  await page.waitForTimeout(PAUSE_MS);
  await page.keyboard.press('Space');
  await expect(heading(page)).toHaveText('Listen, then choose the word');
});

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
