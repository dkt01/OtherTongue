// The typing quiz item: type the word in Telugu script, with the on-screen keyboard or any other
// input (ADR-0010 section 5, rule 14). The steps are scored and make no review record.
import { expect, test, type Page } from '@playwright/test';
import type { PlayerRecord } from '../src/lib/player/types';
import {
  button,
  fixture,
  heading,
  openLesson,
  PAUSE_MS,
  press,
  resultHeading,
  reviews,
  scan,
  storedEvents,
  writeSettings,
} from './lib/lesson';
import { waitForServiceWorker } from './lib/service-worker';

// Test data, not course content. The word has two keys, so a test can type it with the panel.
const word = {
  type: 'lexeme',
  id: 'te-kana',
  script: 'కన',
  romanization_iso15919: 'kana',
  romanization_casual: ['kana'],
  part_of_speech: 'noun',
  gloss_en: ['test word'],
} as PlayerRecord;

/** A script lesson of one typing step for each target. */
function typing(...targets: string[]) {
  const steps = targets.map((target) => ({
    kind: 'quiz' as const,
    quiz: { type: 'typing' as const, target, prompt: 'gloss' as const },
  }));
  return {
    ...fixture,
    lesson: { ...fixture.lesson, strand: 'script' as const, new_items: [], steps },
    records: [...fixture.records, word],
  };
}

async function openTyping(page: Page, ...targets: string[]) {
  await openLesson(page, { data: typing(...targets) });
  await press(page, 'Start lesson');
}

const field = (page: Page) => page.getByRole('textbox', { name: 'Your answer in Telugu letters' });
/** The letter names of the target కన, as the result shows them. */
const NAMES = 'ka, na';
const feedback = (page: Page) => page.locator('.feedback');
const panel = (page: Page) => page.getByRole('region', { name: 'Telugu keyboard' });
const key = (page: Page, id: string) => page.locator(`[data-key-id="te-${id}"]`);

const retypeField = (page: Page) =>
  page.getByRole('textbox', { name: 'Now type the right answer' });
/** The status region of the retype. */
const said = (page: Page) => page.locator('.feedback').getByRole('status');

/** As `typeText`, for the field of the retype. */
async function typeRetype(page: Page, text: string) {
  await retypeField(page).focus();
  await expect(panel(page)).toBeVisible();
  await retypeField(page).fill(text);
}

/** Checks the answer with Enter, as a keyboard user does. The pointer press has its own tests. */
async function enter(page: Page) {
  await page.waitForTimeout(PAUSE_MS);
  await page.keyboard.press('Enter');
}

/** Fills the field with the panel open, so that the panel does not open under a later click. */
async function typeText(page: Page, text: string) {
  await field(page).focus();
  await expect(panel(page)).toBeVisible();
  await field(page).fill(text);
}

for (const hasTouch of [false, true]) {
  const action = hasTouch ? 'tap' : 'click';
  test.describe(`Check with a ${action}`, () => {
    test.use({ hasTouch, viewport: { width: 800, height: 500 } });

    test(`one ${action} checks the answer while the panel is open`, async ({ page }) => {
      await openTyping(page, 'te-kana');
      const padding = () => page.locator('html').evaluate((root) => root.style.paddingBottom);
      const before = await padding();
      await typeText(page, 'కన');
      await expect.poll(padding).not.toBe(before);
      // Put Check in view using the extra scroll space from the panel.
      await page.evaluate(() => window.scrollTo(0, document.documentElement.scrollHeight));
      await expect(field(page)).toBeFocused();
      const check = button(page, 'Check');
      if (hasTouch) await check.tap();
      else await check.click();

      await expect(feedback(page)).toHaveCount(1);
      await expect(feedback(page)).toContainText('Right');
      await expect(panel(page)).toHaveCount(0);
      await expect.poll(padding).toBe(before);
      await press(page, 'Continue');
      await expect(heading(page)).toHaveText('Lesson complete');
      await expect(page.getByText('1 step typed, not scored.', { exact: true })).toBeVisible();
    });
  });
}

test('the on-screen keyboard types the word, and the step is scored with no review record', async ({
  page,
}) => {
  await openTyping(page, 'te-kana', 'te-amma');
  await expect(heading(page)).toHaveText('Type the word in Telugu');
  await expect(page.getByText('test word', { exact: true })).toBeVisible();
  // No Telugu on the screen before the answer.
  await expect(page.locator('.stim [lang="te"]')).toHaveCount(0);

  await field(page).focus();
  await expect(panel(page)).toBeVisible();
  await key(page, 'ka').click();
  await key(page, 'na').click();
  await expect(field(page)).toHaveValue('కన');
  await expect(field(page)).toHaveAttribute('lang', 'te');
  await key(page, 'enter').click();
  await expect(feedback(page)).toContainText('Right');
  await expect(feedback(page).locator('[lang="te"]')).toHaveText('కన');
  await expect(field(page)).toHaveAttribute('readonly', '');
  await expect(panel(page)).toHaveCount(0);
  await expect(resultHeading(page)).toBeFocused();
  await press(page, 'Continue');

  // English letters ask again, with no outcome.
  await typeText(page, 'amma');
  await enter(page);
  await expect(feedback(page)).toContainText('This step takes Telugu letters only.');
  await expect(feedback(page)).not.toContainText('Right');
  await expect(field(page)).toBeFocused();
  await expect(button(page, 'Check')).toBeVisible();

  await typeText(page, 'అక్క');
  await enter(page);
  await expect(feedback(page)).toContainText('Not quite');
  await expect(feedback(page)).toContainText('You typed అక్క.');
  await expect(feedback(page).locator('.diff .wrong')).toHaveText('క్క');
  // The romanized spellings of the target are not accepted, so the result lists none.
  await expect(feedback(page)).not.toContainText('Also accepted');

  // The retype has the on-screen keys again. English letters are not a match.
  await typeRetype(page, 'amma');
  await enter(page);
  await expect(said(page)).toHaveText('This step takes Telugu letters only.');
  await expect(retypeField(page)).toBeFocused();
  await typeRetype(page, '');
  await key(page, 'ka').click();
  // Not inside the double-press guard of the Enter above, which would drop this press.
  await page.waitForTimeout(PAUSE_MS);
  await key(page, 'enter').click();
  await expect(said(page)).toContainText('That does not match.');
  await expect(retypeField(page)).toBeFocused();
  await typeRetype(page, 'అమ్మ');
  // A second press inside the double-press guard of the player is not a try.
  await page.waitForTimeout(PAUSE_MS);
  await key(page, 'enter').click();
  await expect(said(page)).toHaveText('That is right.');
  await expect(panel(page)).toHaveCount(0);
  await expect(page.locator('[data-keyboard-toggle]')).toHaveCount(0);
  await expect(button(page, 'Continue')).toBeFocused();
  await press(page, 'Continue');

  await expect(heading(page)).toHaveText('Lesson complete');
  expect(await reviews(page)).toEqual([]);
  const types = (await storedEvents(page)).map((e) => e.type);
  expect(types).not.toContain('srs.reviewed');
  expect(types).toContain('lesson.completed');
});

test('the keyboard alone types, checks and goes on', async ({ page }) => {
  await openTyping(page, 'te-kana', 'te-amma');
  await page.keyboard.press('Tab');
  await expect(field(page)).toBeFocused();
  await expect(panel(page)).toBeVisible();

  // Alt+Down moves the focus into the panel, and Enter on a key types it.
  await page.keyboard.press('Alt+ArrowDown');
  await expect(key(page, 'ka')).toBeFocused();
  await page.keyboard.press('Enter');
  await expect(field(page)).toHaveValue('క');
  await field(page).focus();
  await field(page).fill('');

  await page.keyboard.type('కన');
  await page.waitForTimeout(PAUSE_MS);
  await page.keyboard.press('Enter');
  await expect(feedback(page)).toContainText('Right');
  await expect(resultHeading(page)).toBeFocused();
  // The next stop is "Continue": step 1 has no "Back".
  await page.keyboard.press('Tab');
  await page.waitForTimeout(PAUSE_MS * 2);
  await page.keyboard.press('Enter');
  await expect(page.locator('header')).toContainText('Step 2 of 2');
});

test('Enter on a key of the panel checks the answer and moves the focus to the result', async ({
  page,
}) => {
  await openTyping(page, 'te-kana');
  await page.keyboard.press('Tab');
  await expect(field(page)).toBeFocused();
  await page.keyboard.type('కన');
  await page.keyboard.press('Alt+ArrowDown');
  await expect(key(page, 'ka')).toBeFocused();
  await key(page, 'enter').focus();
  await page.keyboard.press('Enter');
  await expect(feedback(page)).toContainText('Right');
  await expect(panel(page)).toHaveCount(0);
  await expect(resultHeading(page)).toBeFocused();
});

test('at 320 by 640 the toggle is big enough and the field is not under the panel', async ({
  page,
}) => {
  await page.setViewportSize({ width: 320, height: 640 });
  await openTyping(page, 'te-kana');
  const toggle = page.locator('[data-keyboard-toggle]');
  const size = await toggle.boundingBox();
  expect(size!.width).toBeGreaterThanOrEqual(44);
  expect(size!.height).toBeGreaterThanOrEqual(44);
  await field(page).focus();
  await expect(panel(page)).toBeVisible();
  const input = await field(page).boundingBox();
  const keys = await panel(page).boundingBox();
  expect(input!.y + input!.height).toBeLessThanOrEqual(keys!.y + 1); // 1 px for subpixel layout
});

test('"Show answer" counts as a hint and shows the word', async ({ page }) => {
  await openTyping(page, 'te-kana');
  await press(page, 'Show answer');
  await expect(feedback(page)).toContainText('Counted as a hint');
  await expect(feedback(page).locator('ul [lang="te"]')).toHaveText('కన');
  expect(await reviews(page)).toEqual([]);
});

test('with the letter names on, the result gives the names beside the word', async ({ page }) => {
  await openLesson(page, { data: typing('te-kana') });
  await writeSettings(page, { quizLetterNames: true });
  await page.reload();
  await press(page, 'Start lesson');
  await typeText(page, 'కన');
  await enter(page);
  await expect(feedback(page)).toContainText('Right');
  await expect(feedback(page).locator('[lang="en"]')).toHaveText(NAMES);
  await expect(feedback(page).locator('[lang="te"]')).toHaveText('కన');
});

test('with no network, a Telugu answer is scored', async ({ page, context }) => {
  await openLesson(page, { data: typing('te-kana', 'te-amma') });
  await waitForServiceWorker(page);
  await context.setOffline(true);
  await page.reload();
  await press(page, 'Start lesson');

  await field(page).focus();
  await key(page, 'ka').click();
  await key(page, 'na').click();
  await enter(page);
  await expect(feedback(page)).toContainText('Right');
  await press(page, 'Continue');
  await typeText(page, 'అమ్మా');
  await enter(page);
  await expect(feedback(page)).toContainText('Not quite');
  await typeRetype(page, 'అమ్మా');
  await enter(page);
  await expect(said(page)).toContainText('That does not match.');
  await typeRetype(page, 'అమ్మ');
  await enter(page);
  await expect(said(page)).toHaveText('That is right.');
  await press(page, 'Continue');
  await expect(heading(page)).toHaveText('Lesson complete');
  expect(await reviews(page)).toEqual([]);
});

for (const colorScheme of ['light', 'dark'] as const) {
  test(`the typing screens have no axe violations in the ${colorScheme} theme`, async ({
    page,
  }) => {
    await page.emulateMedia({ colorScheme });
    await openTyping(page, 'te-kana', 'te-amma');
    await scan(page, 'empty field');
    await field(page).focus();
    await expect(panel(page)).toBeVisible();
    await scan(page, 'field with the keyboard');
    await typeText(page, 'amma');
    await enter(page);
    await expect(feedback(page)).toContainText('Telugu letters only');
    await scan(page, 'ask again');
    await typeText(page, 'కన');
    await enter(page);
    await expect(feedback(page)).toContainText('Right');
    await scan(page, 'right answer');
    await press(page, 'Continue');
    await typeText(page, 'అక్క');
    await enter(page);
    await expect(feedback(page)).toContainText('Not quite');
    await scan(page, 'wrong answer');
    await typeRetype(page, 'అక్క');
    await scan(page, 'retype with the keyboard');
    await enter(page);
    await expect(said(page)).toContainText('That does not match.');
    await scan(page, 'wrong retype');
    await typeRetype(page, 'అమ్మ');
    await enter(page);
    await expect(said(page)).toHaveText('That is right.');
    await scan(page, 'right retype');
  });
}

for (const [height, size] of [
  [553, 100],
  [740, 130],
  [740, 200],
] as const) {
  test(`at 360 by ${height} and ${size}% text, the retype field stays above the keys`, async ({
    page,
  }) => {
    await page.setViewportSize({ width: 360, height });
    await openTyping(page, 'te-kana');
    await page.locator('html').evaluate((root, size) => (root.style.fontSize = `${size}%`), size);
    await typeText(page, 'అక్క');
    await enter(page);
    await expect(resultHeading(page)).toBeFocused();
    await retypeField(page).focus();
    await expect(panel(page)).toBeVisible();
    await expect.poll(() => clearance(page)).toBeGreaterThanOrEqual(RING);
    await retypeField(page).fill('కమ');
    await enter(page);
    await expect(said(page)).toContainText('That does not match.');
    await expect(retypeField(page)).toBeFocused();
    await expect(retypeField(page)).toBeInViewport({ ratio: 1 });
    await expect(said(page)).toBeInViewport();
    await expect.poll(() => clearance(page)).toBeGreaterThanOrEqual(RING);
  });
}

/** The focus ring of the field: a 3 px outline, 2 px from the field. */
const RING = 5;

/** The px between the lower edge of the field with the focus and the keyboard panel. */
async function clearance(page: Page) {
  const field = await retypeField(page).boundingBox();
  const keys = await panel(page).boundingBox();
  return field && keys ? keys.y - (field.y + field.height) : -1;
}

test('a click on "Check" with a miss closes the keyboard and shows the result', async ({
  page,
}) => {
  await openTyping(page, 'te-kana');
  await typeText(page, 'అక్క');
  await press(page, 'Check');
  await expect(resultHeading(page)).toBeFocused();
  await expect(panel(page)).toHaveCount(0);

  // A click on "Check" of the retype moves the focus to its field, with the keys.
  await press(page, 'Check');
  await expect(said(page)).toHaveText('Type an answer.');
  await expect(retypeField(page)).toBeFocused();
  await expect(panel(page)).toBeVisible();
});
