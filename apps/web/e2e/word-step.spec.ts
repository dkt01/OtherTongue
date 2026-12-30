// A "New words" step shows one word on each screen (docs/design-standard/components/learning.md,
// "Word card" and "Step dots"): "Next word" and "Back", the status line, the focus, the browser
// history and the saved events. The lesson is test data, not course content.
import { expect, test, type Page } from '@playwright/test';
import {
  button,
  expectStep,
  fixture,
  heading,
  openLesson,
  passWords,
  PAUSE_MS,
  press,
  storedEvents,
  wordPlace,
} from './lib/lesson';
import { waitForServiceWorker } from './lib/service-worker';

const main = (page: Page) => page.locator('main.lesson');
/** The large Telugu word of the word card. */
const word = (page: Page) => page.locator('.word [data-word]');
const cards = (page: Page) => page.locator('.lesson .word');
const status = (page: Page) => page.locator('[data-word-status]');
const dots = (page: Page) => page.locator('.wpager .dots i');
/** The names of the buttons of the action bar, in the order of the keyboard. */
const actions = (page: Page) => page.locator('.abar .actions button');
const entries = (page: Page) => page.evaluate(() => history.length);

/** Moves the focus to the button, as a keyboard does, and presses Enter. */
async function activate(page: Page, name: string) {
  await button(page, name).focus();
  await page.keyboard.press('Enter');
}

test('"Next word" and "Back" go from word to word, and the main button leaves the step', async ({
  page,
}) => {
  await openLesson(page);
  await press(page, 'Start lesson');
  await expectStep(page, 1, 'New words');

  // Word 1: one card, no "Back".
  await expect(cards(page)).toHaveCount(1);
  await expect(word(page)).toHaveText('అమ్మ');
  await expect(word(page)).toHaveAttribute('lang', 'te');
  await expect(wordPlace(page)).toHaveText('Word 1 of 3');
  await expect(dots(page)).toHaveClass(['now', 'todo', 'todo']);
  await expect(actions(page)).toHaveText(['Next word']);

  await press(page, 'Next word');
  await expect(word(page)).toHaveText('అక్క');
  await expect(cards(page)).toHaveCount(1);
  await expect(wordPlace(page)).toHaveText('Word 2 of 3');
  await expect(dots(page)).toHaveClass(['done', 'now', 'todo']);
  await expect(actions(page)).toHaveText(['Back', 'Next word']);
  // The step is the same one.
  await expectStep(page, 1, 'New words');

  await press(page, 'Back');
  await expect(word(page)).toHaveText('అమ్మ');
  await expect(actions(page)).toHaveText(['Next word']);

  await press(page, 'Next word');
  await press(page, 'Next word');
  await expect(word(page)).toHaveText('అన్న');
  await expect(wordPlace(page)).toHaveText('Word 3 of 3');
  await expect(dots(page)).toHaveClass(['done', 'done', 'now']);
  // After the last word, the main button leaves the step.
  await expect(actions(page)).toHaveText(['Back', 'Continue']);
  await press(page, 'Continue');
  await expectStep(page, 2, 'Note');
});

test('a step with one word has no step dots and no "Next word"', async ({ page }) => {
  const steps = [
    { kind: 'present' as const, items: ['te-amma'], say_aloud: true },
    fixture.lesson.steps[1]!,
  ];
  await openLesson(page, { data: { ...fixture, lesson: { ...fixture.lesson, steps } } });
  await press(page, 'Start lesson');
  await expect(heading(page)).toHaveText('New words');
  await expect(word(page)).toHaveText('అమ్మ');
  await expect(wordPlace(page)).toHaveCount(0);
  await expect(actions(page)).toHaveText(['Continue']);
  await press(page, 'Continue');
  await expect(heading(page)).toHaveText('Note');
});

test('the status line says the new word, with only the helpers that are on', async ({ page }) => {
  await openLesson(page);
  await press(page, 'Start lesson');
  // A step that comes in says nothing here: the heading gets the focus.
  await expect(status(page)).toHaveAttribute('role', 'status');
  await expect(status(page)).toHaveText('');

  await press(page, 'Next word');
  await expect(status(page)).toHaveText('Word 2 of 3: అక్క, akka, older sister');
  await expect(status(page).locator('[lang="te"]')).toHaveText('అక్క');
  // The line is for a screen reader only, and it is before the action bar.
  await expect(status(page)).toHaveClass(/visually-hidden/);
  expect(
    await status(page).evaluate(
      (line) =>
        !!(
          line.compareDocumentPosition(document.querySelector('.abar')!) &
          Node.DOCUMENT_POSITION_FOLLOWING
        ),
    ),
  ).toBe(true);

  await page.getByRole('button', { name: 'Romanization', exact: true }).click();
  await press(page, 'Next word');
  await expect(status(page)).toHaveText('Word 3 of 3: అన్న, older brother');

  await page.getByRole('button', { name: 'English', exact: true }).click();
  await press(page, 'Back');
  await expect(status(page)).toHaveText('Word 2 of 3: అక్క');

  // A new step: the line is empty again.
  await press(page, 'Next word');
  await press(page, 'Continue');
  await expectStep(page, 2, 'Note');
  await expect(status(page)).toHaveText('');
});

test('while the bars are pinned, the focus stays on the button', async ({ page }) => {
  await openLesson(page);
  await press(page, 'Start lesson');
  await expect(main(page)).toHaveAttribute('data-pinned', 'true');

  await activate(page, 'Next word');
  await expect(word(page)).toHaveText('అక్క');
  await expect(button(page, 'Next word')).toBeFocused();
  await expect(main(page)).toHaveAttribute('data-pinned', 'true');

  await page.waitForTimeout(PAUSE_MS);
  await activate(page, 'Next word');
  // The same button has a new name.
  await expect(button(page, 'Continue')).toBeFocused();

  await page.waitForTimeout(PAUSE_MS);
  await activate(page, 'Back');
  await expect(word(page)).toHaveText('అక్క');
  await expect(button(page, 'Back')).toBeFocused();

  // "Back" goes away on the first word. The focus goes to the button that stays.
  await page.waitForTimeout(PAUSE_MS);
  await activate(page, 'Back');
  await expect(word(page)).toHaveText('అమ్మ');
  await expect(button(page, 'Back')).toHaveCount(0);
  await expect(button(page, 'Next word')).toBeFocused();
});

test('on a short phone, the step dots and the new word stay in view after "Next word"', async ({
  page,
}) => {
  await page.setViewportSize({ width: 360, height: 553 });
  await openLesson(page);
  await press(page, 'Start lesson');
  await expect(main(page)).toHaveAttribute('data-pinned', 'true');
  // The learner reads to the end of the card.
  await page.locator('.panes').evaluate((panes) => panes.scrollTo(0, panes.scrollHeight));
  await press(page, 'Next word');
  await expect(word(page)).toHaveText('అక్క');
  await expect(wordPlace(page)).toBeInViewport({ ratio: 1 });
  await expect(word(page)).toBeInViewport({ ratio: 1 });
});

test('when no bar is pinned, the focus moves to the new word', async ({ page }) => {
  // A small window with large text: the bars are too high to stay in view.
  await page.setViewportSize({ width: 320, height: 480 });
  await openLesson(page);
  await page.evaluate(() => (document.documentElement.style.fontSize = '200%'));
  await press(page, 'Start lesson');
  await expect(heading(page)).toHaveText('New words');
  await expect(main(page)).toHaveAttribute('data-pinned', 'false');

  for (const [name, text] of [
    ['Next word', 'అక్క'],
    ['Next word', 'అన్న'],
    ['Back', 'అక్క'],
    ['Back', 'అమ్మ'],
  ] as const) {
    await page.waitForTimeout(PAUSE_MS);
    await activate(page, name);
    await expect(word(page)).toHaveText(text);
    await expect(word(page)).toBeFocused();
    await expect(word(page)).toBeInViewport({ ratio: 1 });
    // The word is text. It is not in the order of the Tab key.
    await expect(word(page)).toHaveAttribute('tabindex', '-1');
  }
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
});

test('a move from word to word adds no history entry and saves no event', async ({ page }) => {
  await openLesson(page);
  await press(page, 'Start lesson');
  await expectStep(page, 1, 'New words');
  await expect.poll(async () => (await storedEvents(page)).length).toBe(1);
  const before = await entries(page);

  await press(page, 'Next word');
  await press(page, 'Next word');
  await press(page, 'Back');
  expect(await entries(page)).toBe(before);
  expect(await storedEvents(page)).toHaveLength(1);

  // The browser "Back" on step 1 asks before it leaves the lesson, as before. The word stays.
  await page.goBack();
  await expect(page.getByRole('dialog', { name: 'Leave this lesson?' })).toBeVisible();
  await press(page, 'Keep learning');
  await expect(word(page)).toHaveText('అక్క');

  // One entry for the step, not one for each word.
  await press(page, 'Next word');
  await press(page, 'Continue');
  await expectStep(page, 2, 'Note');
  expect(await entries(page)).toBe(before + 1);
  expect(await storedEvents(page)).toHaveLength(1);
});

test('from a later step, "Back" comes in at the last word of the earlier step', async ({
  page,
}) => {
  await openLesson(page);
  await press(page, 'Start lesson');
  await passWords(page);
  await press(page, 'Continue');
  await expectStep(page, 3, 'Choose the meaning');
  await press(page, 'Back');
  await press(page, 'Back');
  await expect(heading(page)).toContainText('New words');
  await expect(heading(page)).toContainText('earlier, read only');
  await expect(heading(page)).toBeFocused();
  await expect(wordPlace(page)).toHaveText('Word 3 of 3');
  await expect(word(page)).toHaveText('అన్న');
  // After the last word, the next button goes to the next step.
  await expect(actions(page)).toHaveText(['Back', 'Next step', 'Return to step 3']);

  await press(page, 'Back');
  await expect(word(page)).toHaveText('అక్క');
  await expect(actions(page)).toHaveText(['Back', 'Next word', 'Return to step 3']);
  await press(page, 'Back');
  await expect(word(page)).toHaveText('అమ్మ');
  await expect(actions(page)).toHaveText(['Next word', 'Return to step 3']);

  // The browser "Forward" goes to the next step, and from there "Back" comes in at the last word.
  await page.goForward();
  await expect(heading(page)).toContainText('Note');
  await page.goBack();
  await expect(heading(page)).toContainText('New words');
  await expect(word(page)).toHaveText('అన్న');

  await press(page, 'Return to step 3');
  await expectStep(page, 3, 'Choose the meaning');
});

test('with no network, the words of a step show one after the other', async ({ page, context }) => {
  await openLesson(page);
  await waitForServiceWorker(page);
  await context.setOffline(true);
  await page.reload();
  await press(page, 'Start lesson');
  await expectStep(page, 1, 'New words');
  await passWords(page);
  await expectStep(page, 2, 'Note');
  await press(page, 'Back');
  await expect(word(page)).toHaveText('అన్న');
});

test.describe('on a phone', () => {
  test.use({ viewport: { width: 360, height: 740 }, hasTouch: true });

  // A browser counts a second tap at one place as a double tap for longer than the guard time of
  // the player. "Next word" is at one place from word 2, so such a tap must count.
  test('taps on "Next word" at one place go through the words', async ({ page }) => {
    const items = ['te-amma', 'te-akka', 'te-anna', 'te-kaalu', 'te-kannu'];
    const steps = [{ kind: 'present' as const, items, say_aloud: true }, fixture.lesson.steps[1]!];
    await openLesson(page, { data: { ...fixture, lesson: { ...fixture.lesson, steps } } });
    await button(page, 'Start lesson').tap();
    for (let number = 2; number <= items.length; number += 1) {
      await page.waitForTimeout(PAUSE_MS);
      await button(page, 'Next word').tap();
      await expect(wordPlace(page)).toHaveText(`Word ${number} of ${items.length}`);
    }
    await expect(actions(page)).toHaveText(['Back', 'Continue']);
  });
});

// The side paddings between the window edge and the large word keep their px value when the text
// size grows (docs/design-standard/type.md, "Large text and 200%").
for (const width of [320, 360]) {
  test(`at ${width} px, the large word of the card is not smaller with 200% text`, async ({
    page,
  }) => {
    await page.setViewportSize({ width, height: 740 });
    await openLesson(page, { voice: false });
    await press(page, 'Start lesson');
    const size = () =>
      word(page).evaluate((element) => parseFloat(getComputedStyle(element).fontSize));
    const frames = () =>
      page.evaluate(
        () =>
          new Promise<void>((done) =>
            requestAnimationFrame(() => requestAnimationFrame(() => done())),
          ),
      );
    await page.evaluate(async () => void (await document.fonts.ready));
    await frames();
    const normal = await size();
    await page.evaluate(() => (document.documentElement.style.fontSize = '200%'));
    await frames();
    await expect.poll(size).toBeGreaterThanOrEqual(normal);
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(
      true,
    );
  });
}
