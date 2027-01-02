// The layout of the lesson player (docs/design-standard, chapter 6, "Task pages"): the header, the
// part that scrolls and the action bar. The 3 runs are those of "Tests for pinned parts" in
// docs/design-standard/accessibility.md, for a quiz step and a result. The typed answer of the
// same runs is in typed-step-layout.spec.ts. The 2 specs also run in Firefox, which does not scroll
// a control that is partly in view when it gets the focus (src/lib/player/focus-in-view.ts).
import { expect, test, type Page } from '@playwright/test';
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
import { look, measured, quizThenTyping, typingOnly, walk, walkChoices } from './lib/task-layout';

// With motion on, as most learners have it (docs/building.md, "Motion in the tests"): each part is
// in its place, and the control with the focus is in view, also after a step or a result came in.
// The copy of the old step is in the page while it goes out, so a locator names `main > .panes`.
// The 3 runs of the pinned parts run again with reduced motion, so each form of the motion has a
// run.
test.use({ reducedMotion: 'no-preference' });

const main = (page: Page) => page.locator('main.lesson');
const bar = (page: Page) => page.locator('.abar');
const result = (page: Page, name: string) => bar(page).getByRole('heading', { level: 2, name });
const field = (page: Page) => page.getByRole('textbox', { name: 'Your answer in Telugu letters' });
const panel = (page: Page) => page.getByRole('region', { name: 'Telugu keyboard' });

const RUNS = [
  ['run 1', '100%', { width: 360, height: 553 }],
  ['run 2', '130%', { width: 360, height: 740 }],
  ['run 3', '200%', { width: 360, height: 740 }],
] as const;

for (const [name, textSize, viewport, reducedMotion] of [
  ...RUNS.map((run) => [...run, 'no-preference'] as const),
  ...RUNS.map((run) => [...run, 'reduce'] as const),
]) {
  const motion = reducedMotion === 'reduce' ? ', with reduced motion' : '';
  test(`${name}: at ${textSize} text and ${viewport.width} by ${viewport.height} px, no part covers the control that has the focus${motion}`, async ({
    page,
  }) => {
    // The Firefox project has a higher limit (FIREFOX_TEST_TIMEOUT_MS). Keep the higher one.
    test.setTimeout(Math.max(test.info().timeout, 120_000));
    await page.emulateMedia({ reducedMotion });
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
    // Each answer choice: with the arrow keys, and with Shift+Tab from the action bar. The card of
    // the choice is fully in view, not only its radio button.
    await walkChoices(page, 'Check');
    if (name === 'run 1') {
      // A short phone at 100% text keeps its bars: the action bar is at the bottom edge, and
      // the document does not scroll. The hidden status regions of the app shell are after the
      // page, and they add no height.
      await expect(main(page)).toHaveAttribute('data-pinned', 'true');
      const edge = await bar(page).evaluate((element) => element.getBoundingClientRect().bottom);
      expect(Math.abs(edge - viewport.height)).toBeLessThan(1);
      const height = await page.evaluate(() => document.documentElement.scrollHeight);
      expect(height).toBe(viewport.height);
    }

    // A result. The focus is on its heading, and the heading is fully in view.
    await radio(page, 'older sister').check();
    await press(page, 'Check');
    await expect(result(page, 'Not quite')).toBeFocused();
    await expect(result(page, 'Not quite')).toBeInViewport({ ratio: 1 });
    await measured(page);
    expect((await look(page)).problem).toBeNull();
    expect((await walk(page, 0.5)).at(-1)).toBe('BUTTON Continue');
  });
}

// The banner of a failed save is above the header. It stays in view with the bars, so it counts in
// the 50% rule (LessonPlayer.svelte).
for (const [name, textSize, viewport] of [
  ...RUNS,
  ['a wide window', '100%', { width: 1280, height: 800 }],
] as const) {
  test(`${name}, with a failed save: the banner counts as a pinned part`, async ({ page }) => {
    test.setTimeout(Math.max(test.info().timeout, 120_000));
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

// The notice of "Quiz letters as names" takes the place of the first step that shows letters. It is
// a task page too: its header and its action bar with the 2 answers are the pinned parts. With a
// failed save, the banner counts too.
for (const [name, textSize, viewport, failedSave] of [
  ...RUNS.map((run) => [...run, false] as const),
  ...RUNS.map((run) => [...run, true] as const),
  ['a wide window', '100%', { width: 1280, height: 800 }, true],
] as const) {
  const save = failedSave ? ', with a failed save' : '';
  test(`${name}: on the letter names notice at ${textSize} text and ${viewport.width} by ${viewport.height} px, no part covers the control that has the focus${save}`, async ({
    page,
  }) => {
    test.setTimeout(Math.max(test.info().timeout, 120_000));
    await page.setViewportSize(viewport);
    await openLesson(page, { data: { ...fixture, draft: true }, notice: true });
    await page.evaluate((size) => (document.documentElement.style.fontSize = size), textSize);
    await expect(button(page, 'Start lesson')).toBeVisible();
    if (failedSave) {
      // Each save fails, as on a full disk.
      await page.evaluate(() => {
        window.otEventLog!.appendEvent = () => Promise.reject(new Error('full'));
      });
    }
    await press(page, 'Start lesson');
    await expect(heading(page)).toHaveText('Learn letters by name?');
    await expect(heading(page)).toBeFocused();
    const banner = page.getByRole('alert').filter({ hasText: 'could not be saved' });
    if (failedSave) await expect(banner).toBeVisible();

    // The controls above the heading: the button of the banner, and the close button.
    for (const above of failedSave ? ['Save again', 'Leave lesson'] : ['Leave lesson']) {
      await button(page, above).focus();
      await measured(page);
      const onControl = await look(page);
      expect(onControl.problem, above).toBeNull();
      expect(onControl.free, above).toBeGreaterThanOrEqual(0.5);
    }
    // Then each control below it. "Report a problem" is the last control of the part that
    // scrolls, and the 2 answers are in the action bar.
    expect(await walk(page, 0.5)).toEqual([
      'BUTTON Report a problem',
      'BUTTON Use letter names',
      'BUTTON Keep letters',
    ]);

    if (name === 'run 1' && !failedSave) {
      // A short phone at 100% text keeps its bars: the action bar is at the bottom edge, and the
      // document does not scroll.
      await expect(main(page)).toHaveAttribute('data-pinned', 'true');
      const edge = await bar(page).evaluate((element) => element.getBoundingClientRect().bottom);
      expect(Math.abs(edge - viewport.height)).toBeLessThan(1);
      const height = await page.evaluate(() => document.documentElement.scrollHeight);
      expect(height).toBe(viewport.height);
    }
    if (name === 'run 3') {
      // At 200% text, the bars take more than 50% of the height, so nothing is pinned.
      await expect(main(page)).toHaveAttribute('data-pinned', 'false');
    }
    if (name === 'a wide window') {
      // With room, the banner stays in view with the bars.
      await expect(main(page)).toHaveAttribute('data-pinned', 'true');
      await expect(banner).toBeInViewport({ ratio: 1 });
    }

    // An answer leads to the step, which has its own pinned parts.
    await press(page, 'Keep letters');
    await expect(heading(page)).toHaveText('New words');
    await expect(heading(page)).toBeFocused();
    await measured(page);
    expect((await look(page)).problem).toBeNull();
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
  // A short window where the hint of the key switch is below the field (OtherTongue-cdta.86).
  ['200%', { width: 640, height: 380 }],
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

// The 2 sizes together are more than WCAG 1.4.4 and 1.4.10 ask for: a 1280 by 1024 px window at
// 400% zoom, with text of 200%. The keyboard panel then leaves 128 px, and the answer field with
// its focus ring is 106 px high. So no line of the text fits below the field. The field stays in
// view (WCAG 2.4.11). A screen reader says the text. The text shows when the panel is closed.
test('at 200% text and 320 by 256 px, the answer field stays in view, and the text that asks again shows without the keyboard panel', async ({
  page,
}) => {
  await page.setViewportSize({ width: 320, height: 256 });
  await openLesson(page, { data: typingOnly });
  await page.evaluate(() => (document.documentElement.style.fontSize = '200%'));
  await press(page, 'Start lesson');
  await expect(heading(page)).toHaveText('Type the word in Telugu');
  await listen(page);

  await check(page, 'click');
  await expect(page.locator('.ask')).toContainText(EMPTY);
  await expect(field(page)).toBeFocused();
  await expect(panel(page)).toBeVisible();
  // The field is fully in view, at the top edge: the page shows as much below it as it can.
  const place = () =>
    page.evaluate(() => {
      const input = document.querySelector('main.lesson input[type="text"]')!;
      const { top, bottom } = input.getBoundingClientRect();
      const keys = document.querySelector('#ot-keyboard-panel')!.getBoundingClientRect();
      return { top, under: bottom - keys.top };
    });
  await expect.poll(async () => (await place()).top).toBeLessThanOrEqual(24);
  await measured(page);
  const { top, under } = await place();
  expect(top).toBeGreaterThanOrEqual(-0.5);
  expect(top).toBeLessThanOrEqual(24);
  expect(under).toBeLessThanOrEqual(0.5);
  expect((await look(page)).problem).toBeNull();
  expect((await said(page)).filter((line) => line.includes(EMPTY))).toHaveLength(1);

  // Without the panel, the text is in view.
  await panel(page).getByRole('button', { name: 'Hide keyboard' }).click();
  await expect(panel(page)).toBeHidden();
  await expect(page.locator('.ask > *')).toBeInViewport({ ratio: 0.5 });
});

// --- Enter on a choice, when "Check" gives the text that asks again -------------------------

// docs/design-standard, chapter 7, "Quiz choice", rule 8. The text is in the action bar.
const NO_CHOICE = 'Choose an answer.';
const NOT_PLAYED = 'Play the answer you chose before you check it.';
const askText = (page: Page) => page.locator('.abar .ask > *');

/** A lesson of one quiz step. The choices are meanings, or sounds with a play button each. */
function choiceStep(answer: 'gloss' | 'audio') {
  const quiz = {
    type: 'recognition' as const,
    target: 'te-amma',
    prompt: 'script' as const,
    answer,
    choices: ['te-akka', 'te-anna'],
  };
  const lesson = { ...fixture.lesson, new_items: [], steps: [{ kind: 'quiz' as const, quiz }] };
  return { ...fixture, lesson };
}

/**
 * Opens the step at a text size, and moves the focus to a choice with the keyboard. With `answer`
 * "gloss", no choice is selected. With "audio", the third choice is selected, and its sound did
 * not play. It gives the choice that has the focus.
 */
async function toChoice(page: Page, answer: 'gloss' | 'audio', textSize: string) {
  await openLesson(page, { data: choiceStep(answer) });
  await page.evaluate((size) => (document.documentElement.style.fontSize = size), textSize);
  await press(page, 'Start lesson');
  await expect(heading(page)).toBeFocused();
  const first = page.getByRole('radio').first();
  for (let stop = 0; stop < 10; stop++) {
    await page.keyboard.press('Tab');
    if (await first.evaluate((node) => node === document.activeElement)) break;
  }
  await expect(first).toBeFocused();
  if (answer === 'gloss') return first;
  await page.keyboard.press('3');
  const third = page.getByRole('radio').nth(2);
  await expect(third).toBeFocused();
  await expect(third).toBeChecked();
  return third;
}

/**
 * Records each text that comes into the status region of the action bar, with the control that
 * has the focus at that time: "choice", or the text of a button. A screen reader says the text
 * after that control.
 */
function listenAsk(page: Page) {
  return page.evaluate(() => {
    const came: string[] = [];
    Object.assign(window, { otAsked: came });
    new MutationObserver((records) => {
      for (const record of records) {
        for (const node of record.addedNodes) {
          const text = node.textContent?.trim();
          const control = document.activeElement;
          const name = control instanceof HTMLInputElement ? 'choice' : control?.textContent;
          if (text) came.push(`${text} | ${name?.trim()}`);
        }
      }
    }).observe(document.querySelector('.abar .ask')!, { subtree: true, childList: true });
  });
}

const asked = (page: Page) =>
  page.evaluate(() => (window as unknown as { otAsked: string[] }).otAsked.splice(0));

// No bar is pinned at these sizes, so the action bar is after the content, below the window.
const UNPINNED_RUNS = [
  // A phone on its side.
  ['100%', { width: 640, height: 360 }],
  // The size of a 1280 by 1024 px window at 400% zoom.
  ['100%', { width: 320, height: 256 }],
  ['200%', { width: 320, height: 640 }],
] as const;

for (const [answer, text, state] of [
  ['gloss', NO_CHOICE, 'no selection'],
  ['audio', NOT_PLAYED, 'a sound that did not play'],
] as const) {
  for (const [textSize, viewport] of UNPINNED_RUNS) {
    test(`at ${textSize} text and ${viewport.width} by ${viewport.height} px, Enter on a choice with ${state} moves the focus to "Check", and the text that asks again is in view`, async ({
      page,
    }) => {
      await page.setViewportSize(viewport);
      const choice = await toChoice(page, answer, textSize);
      await measured(page);
      await expect(main(page)).toHaveAttribute('data-pinned', 'false');
      // The place of the text is below the window.
      await expect(page.locator('.abar .ask')).not.toBeInViewport();
      await listenAsk(page);

      await page.waitForTimeout(PAUSE_MS);
      await page.keyboard.press('Enter');
      await expect(askText(page)).toHaveText(text);
      await expect(button(page, 'Check')).toBeFocused();
      // `toBeVisible` is also true for a text that is below the window.
      await expect(askText(page)).toBeInViewport({ ratio: 1 });
      // The page stays so, after it measured again.
      await measured(page);
      await expect(askText(page)).toBeInViewport({ ratio: 1 });
      expect((await look(page)).problem).toBeNull();
      // The focus moved before the text came: a screen reader says the button, then the text.
      expect(await asked(page)).toEqual([`${text} | Check`]);
      // No result, and the selection did not change.
      await expect(page.getByRole('radio')).toHaveCount(3);
      await expect(page.locator('input:checked')).toHaveCount(answer === 'gloss' ? 0 : 1);
      if (answer === 'audio') await expect(choice).toBeChecked();
    });
  }
}

test('with pinned bars, Enter on a choice keeps the focus on the choice, and the higher action bar does not cover the choice', async ({
  page,
}) => {
  // Run 2 of the pinned parts. The text has 2 lines or more, so it makes the action bar higher.
  await page.setViewportSize({ width: 360, height: 740 });
  const choice = await toChoice(page, 'audio', '130%');
  await measured(page);
  await expect(main(page)).toHaveAttribute('data-pinned', 'true');
  // The card of the choice ends at the bottom edge of the part that scrolls, directly above the
  // action bar. `toEdge` scrolls the card there, and gives the distance that is left. A poll: the
  // card of a new selection is larger for a moment (docs/design-standard/motion.md).
  const toEdge = () =>
    page.evaluate(() => {
      const panes = document.querySelector('main > .panes')!;
      const card = document.activeElement!.closest('label')!;
      const left = () => card.getBoundingClientRect().bottom - panes.getBoundingClientRect().bottom;
      panes.scrollBy({ top: Math.ceil(left()) });
      return left();
    });
  await expect.poll(async () => Math.abs(await toEdge())).toBeLessThanOrEqual(1);
  expect((await look(page)).problem).toBeNull();
  const barTop = () => bar(page).evaluate((element) => element.getBoundingClientRect().top);
  const before = await barTop();
  await listenAsk(page);

  await page.waitForTimeout(PAUSE_MS);
  await page.keyboard.press('Enter');
  await expect(askText(page)).toHaveText(NOT_PLAYED);
  await expect(choice).toBeFocused();
  await measured(page);
  await expect(main(page)).toHaveAttribute('data-pinned', 'true');
  expect(await barTop()).toBeLessThan(before);
  await expect.poll(async () => (await look(page)).problem).toBeNull();
  await expect(askText(page)).toBeInViewport({ ratio: 1 });
  await expect(choice).toBeFocused();
  expect(await asked(page)).toEqual([`${NOT_PLAYED} | choice`]);
});

test('a new step starts at the top of the part that scrolls', async ({ page }) => {
  await page.setViewportSize({ width: 360, height: 553 });
  // With the draft banner above the heading: the focus on the heading does not show the banner.
  await openLesson(page, { data: { ...fixture, draft: true } });
  await press(page, 'Start lesson');
  await expect(heading(page)).toHaveText('New words');
  await expect(main(page)).toHaveAttribute('data-pinned', 'true');
  const top = () => page.locator('main > .panes').evaluate((panes) => panes.scrollTop);
  // To the last word of the step.
  await press(page, 'Next word');
  await press(page, 'Next word');
  await button(page, 'Report a problem').focus();
  await expect.poll(top).toBeGreaterThan(0);
  await press(page, 'Continue');
  await expect(heading(page)).toHaveText('Note');
  await expect(heading(page)).toBeFocused();
  expect(await top()).toBe(0);
  await expect(page.locator('main > .panes .draft-banner')).toBeInViewport({ ratio: 1 });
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
    page.locator('main > .panes').evaluate((panes) => ({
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
