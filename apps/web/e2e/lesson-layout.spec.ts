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

// --- The text that asks again, on a step with the Telugu keyboard ---------------------------

/**
 * Records each text that comes into a live region that is already in the page. A screen reader
 * says such a text. It does not say the text of a region that comes with its text.
 */
function listen(page: Page) {
  return page.evaluate(() => {
    const said: string[] = [];
    Object.assign(window, { otSaid: said });
    const LIVE = '[role="status"], [role="alert"], [aria-live]';
    new MutationObserver((records) => {
      for (const record of records) {
        for (const node of record.addedNodes) {
          const text = node.textContent?.trim();
          if (text && node.parentElement?.closest(LIVE)) said.push(text);
        }
      }
    }).observe(document.body, { subtree: true, childList: true });
  });
}

/** The texts since the last call. */
const said = (page: Page) =>
  page.evaluate(() => (window as unknown as { otSaid: string[] }).otSaid.splice(0));

/**
 * The answer field and the text that asks again, against the free area: the viewport above the
 * keyboard panel. `null` if the field has the focus and is fully in view, and the text shows as
 * far as there is room. That is: its first line is in view and on top. And all of it is in view,
 * or the field is at the top edge, so that no more of the text can show. Otherwise the problem.
 * Each size comes from the page, because the height of a text differs between computers.
 */
function askProblem(page: Page) {
  return page.evaluate(() => {
    const input = document.querySelector<HTMLElement>('main.lesson input[type="text"]');
    const text = document.querySelector('.ask')?.firstElementChild;
    if (!input || !text) return 'no field or no text';
    if (document.activeElement !== input) return 'the focus is not in the field';
    const panel = document.querySelector('#ot-keyboard-panel')?.getBoundingClientRect();
    const bottom = panel ? panel.top : window.innerHeight;
    const box = input.getBoundingClientRect();
    if (box.top < -0.5 || box.bottom > bottom + 0.5) return 'the field is not fully in view';

    // The first character of the text gives the place of the first line.
    const walker = document.createTreeWalker(text, NodeFilter.SHOW_TEXT);
    let node = walker.nextNode();
    while (node && !node.textContent?.trim()) node = walker.nextNode();
    if (!node) return 'the text is empty';
    const first = node.textContent!.search(/\S/);
    const range = document.createRange();
    range.setStart(node, first);
    range.setEnd(node, first + 1);
    const line = range.getBoundingClientRect();
    if (line.top < -0.5) return 'the start of the text is above the view';
    if (line.bottom > bottom + 0.5) return 'the start of the text is below the free area';
    const hit = document.elementFromPoint(line.left + line.width / 2, line.top + line.height / 2);
    if (!hit || !text.contains(hit)) return 'the start of the text is not on top';

    // The focus ring of the field and the edge of its row are above the field.
    const AT_TOP = 24;
    if (text.getBoundingClientRect().bottom > bottom + 0.5 && box.top > AT_TOP) {
      return 'more of the text can show';
    }
    return null;
  });
}

/**
 * After "Check" or Enter gave no result: the text is there, the focus is in the field, the keyboard
 * panel is open, and the field and the text show (`askProblem`). A screen reader says the text one
 * time.
 */
async function expectAsk(page: Page, text: string) {
  await expect(page.locator('.ask')).toContainText(text);
  await expect(field(page)).toBeFocused();
  await expect(panel(page)).toBeVisible();
  await expect.poll(() => askProblem(page), { message: text }).toBeNull();
  // The page stays so, after it measured again.
  await measured(page);
  expect(await askProblem(page), text).toBeNull();
  expect((await look(page)).problem, text).toBeNull();
  expect(
    (await said(page)).filter((line) => line.includes(text)),
    text,
  ).toHaveLength(1);
}

const EMPTY = 'Type an answer.';
const LATIN = 'This step takes Telugu letters only.';
const WAYS = ['Enter', 'click', 'tap'] as const;

/** Presses "Check" with the mouse or with a finger, or presses Enter in the answer field. */
async function check(page: Page, way: (typeof WAYS)[number]) {
  await page.waitForTimeout(PAUSE_MS);
  if (way === 'Enter') await page.keyboard.press('Enter');
  else if (way === 'click') await button(page, 'Check').click();
  else await button(page, 'Check').tap();
}

const ASK_RUNS = [
  ['100%', { width: 390, height: 844 }],
  ['100%', { width: 360, height: 740 }],
  ['100%', { width: 1280, height: 800 }],
  ['130%', { width: 360, height: 740 }],
  ['200%', { width: 360, height: 740 }],
  // The size of a 1280 by 1024 px window at 400% zoom.
  ['100%', { width: 320, height: 256 }],
] as const;

for (const way of WAYS) {
  test.describe(`the text that asks again, after ${way}`, () => {
    test.use({ hasTouch: way === 'tap' });

    for (const [textSize, viewport] of ASK_RUNS) {
      test(`at ${textSize} text and ${viewport.width} by ${viewport.height} px, the answer field and the text show above the Telugu keyboard`, async ({
        page,
      }) => {
        await page.setViewportSize(viewport);
        const typing = quizThenTyping.lesson.steps[1]!;
        await openLesson(page, {
          data: { ...quizThenTyping, lesson: { ...quizThenTyping.lesson, steps: [typing] } },
        });
        await page.evaluate((size) => (document.documentElement.style.fontSize = size), textSize);
        await press(page, 'Start lesson');
        await expect(heading(page)).toHaveText('Type the word in Telugu');
        await listen(page);

        // An empty field. With Enter, the field has the focus and the keyboard panel is open.
        // With the mouse or a finger, the field did not have the focus yet: the panel opens now.
        if (way === 'Enter') {
          await field(page).focus();
          await expect(panel(page)).toBeVisible();
        }
        await check(page, way);
        await expectAsk(page, EMPTY);

        // English letters. The press on "Check" closes the panel, and the focus opens it again.
        await field(page).fill('amma');
        await check(page, way);
        await expectAsk(page, LATIN);

        if (way === 'Enter') {
          // The same answer again, with the key on "Check": the focus goes back to the field.
          await button(page, 'Check').focus();
          await check(page, way);
          await expectAsk(page, LATIN);
        } else {
          // An empty field again, now with the panel open before the press.
          await field(page).fill('');
          await expect(panel(page)).toBeVisible();
          await check(page, way);
          await expectAsk(page, EMPTY);
        }
      });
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
  // To the last word of the step.
  await press(page, 'Next word');
  await press(page, 'Next word');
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
  // The 3 words of the "New words" step, one on each screen.
  'Next word',
  'Next word',
  'Continue',
  'Continue',
  'Show answer',
  'Continue',
  'Skip this step',
  'Show answer',
  'Continue',
  'Show answer',
  'Check',
  'Continue without typing',
  'Done',
];

/** Longer than the time in which Chromium counts 2 taps at one place as a double tap. */
const TAP_PAUSE_MS = 1000;

test.describe('on a phone', () => {
  test.use({ viewport: { width: 360, height: 740 }, hasTouch: true });

  test('a learner finishes the lesson with touch only', async ({ page }) => {
    await openLesson(page);
    let before = '';
    for (const name of WAY) {
      // Chromium counts a second tap at one place as a double tap for much longer than the guard
      // time, and the player ignores a double tap on a button that leaves a step. The button
      // after "Next word" is at the place of "Next word". "Continue" of the note is at the place
      // of "Continue" on the last word. Before such a tap, the learner reads the screen.
      const samePlace = before === 'Next word' || (before === 'Continue' && name === 'Continue');
      await page.waitForTimeout(samePlace ? TAP_PAUSE_MS : PAUSE_MS);
      await button(page, name).tap();
      before = name;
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
