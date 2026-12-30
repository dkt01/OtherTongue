// The recall quiz item: type the word in English letters or in Telugu script.
import AxeBuilder from '@axe-core/playwright';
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
} from './lib/lesson';
import { atRest } from './lib/motion';
import { waitForServiceWorker } from './lib/service-worker';

// Test data, not course content. `kalu` is a spelling of both "kaalu" and this made-up second word.
const second = {
  type: 'lexeme',
  id: 'te-kalu',
  script: 'కలు',
  romanization_iso15919: 'kalu',
  romanization_casual: ['kalu'],
  part_of_speech: 'noun',
  gloss_en: ['second test word'],
} as PlayerRecord;
// A made-up entry of two words: its spellings have a space.
const twoWords = {
  type: 'lexeme',
  id: 'te-two',
  script: 'అమ్మ నాన్న',
  romanization_iso15919: 'amma nānna',
  romanization_casual: ['amma nanna'],
  part_of_speech: 'noun',
  gloss_en: ['third test word'],
} as PlayerRecord;
const kinRule = {
  type: 'kin-rule',
  id: 'te-kin-test',
  paths: ['eB'],
  speaker: 'any',
  rel_age_to_speaker: 'any',
  terms: [{ id: 'te-anna', use: 'both' }],
} as unknown as PlayerRecord;

/** A lesson of one recall step for each target. */
function recall(...targets: string[]) {
  const steps = targets.map((target) => ({
    kind: 'quiz' as const,
    quiz: { type: 'recall' as const, target, prompt: 'gloss' as const },
  }));
  const records = fixture.records.map((record) =>
    record.id === 'te-anna' ? { ...record, register: 'neutral' } : record,
  );
  return {
    ...fixture,
    lesson: { ...fixture.lesson, new_items: [], steps },
    records: [...records, second, twoWords, kinRule],
  };
}

async function openRecall(page: Page, ...targets: string[]) {
  await openLesson(page, { data: recall(...targets) });
  await press(page, 'Start lesson');
}

const field = (page: Page) => page.getByRole('textbox', { name: 'Type the Telugu word' });
const feedback = (page: Page) => page.locator('.feedback');

async function enter(page: Page) {
  await page.waitForTimeout(PAUSE_MS);
  await page.keyboard.press('Enter');
}

const retypeField = (page: Page) =>
  page.getByRole('textbox', { name: 'Now type the right answer' });
/** The status region of the retype. */
const said = (page: Page) => page.locator('.feedback').getByRole('status');
const without = (page: Page) => button(page, 'Continue without typing');

async function answer(page: Page, text: string) {
  await field(page).fill(text);
  await press(page, 'Check');
}

test('the keyboard alone answers right and wrong, and each answer is scored', async ({ page }) => {
  await openRecall(page, 'te-anna', 'te-amma');
  await expect(heading(page)).toHaveText('Type the word');
  await expect(heading(page)).toBeFocused();
  await expect(page.getByText('older brother', { exact: true })).toBeVisible();
  await expect(field(page)).toHaveAccessibleDescription(
    'older brother Kin term · your older brother · neutral register ' +
      'English letters, or your phone’s Telugu keyboard.',
  );
  // No romanization and no Telugu before the answer.
  await expect(page.locator('.panes')).not.toContainText('anna');
  await expect(page.locator('.panes [lang="te"]')).toHaveCount(0);

  await page.keyboard.press('Tab');
  await expect(field(page)).toBeFocused();
  await enter(page);
  await expect(page.getByText('Type an answer.')).toBeVisible();
  await expect(field(page)).toBeFocused();

  await page.keyboard.type('anna');
  await expect(page.getByText('Type an answer.')).toHaveCount(0);
  await enter(page);
  await expect(feedback(page)).toContainText('Right');
  await expect(feedback(page).locator('[lang="te"]')).toHaveText('అన్న');
  // The main spelling needs no note.
  await expect(feedback(page)).not.toContainText('You typed');
  await expect(field(page)).toHaveAttribute('readonly', '');
  await expect(resultHeading(page)).toBeFocused();
  await expect.poll(() => reviews(page)).toEqual(['recall te-anna correct']);

  // The next stop is "Continue": step 1 has no "Back".
  await page.keyboard.press('Tab');
  await enter(page);
  await expect(page.locator('header')).toContainText('Step 2 of 2');
  await page.keyboard.press('Tab');
  await expect(field(page)).toBeFocused();
  await expect(field(page)).toHaveValue('');
  await page.keyboard.type('akka');
  await enter(page);
  await expect(feedback(page)).toContainText('Not quite');
  await expect(feedback(page)).toContainText('You typed akka.');
  await expect(feedback(page).locator('[lang="te"]')).toHaveText('అమ్మ');
  await expect
    .poll(() => reviews(page))
    .toEqual(['recall te-anna correct', 'recall te-amma wrong']);
});

test('another listed spelling is right, and the feedback shows the main one', async ({ page }) => {
  await openRecall(page, 'te-kaalu', 'te-amma');
  await answer(page, 'Kalu');
  await expect(feedback(page)).toContainText('Right');
  await expect(feedback(page)).toContainText(
    'You typed Kalu. That spelling is accepted. Main spelling: kaalu.',
  );
  await expect.poll(() => reviews(page)).toEqual(['recall te-kaalu correct']);

  // The earlier view has no field, and it still says what the learner typed.
  await press(page, 'Continue');
  await press(page, 'Back');
  await expect(heading(page)).toHaveText(/Type the word/);
  await expect(field(page)).toHaveCount(0);
  await expect(feedback(page)).toContainText('You typed Kalu.');
});

test('with no network, a Telugu answer is scored and saved', async ({ page, context }) => {
  await openLesson(page, { data: recall('te-anna', 'te-kaalu') });
  await waitForServiceWorker(page);
  await context.setOffline(true);
  await page.reload();
  await press(page, 'Start lesson');

  await answer(page, 'అన్న');
  await expect(field(page)).toHaveAttribute('lang', 'te');
  await expect(feedback(page)).toContainText('Right');
  await press(page, 'Continue');

  await answer(page, 'కాలా');
  await expect(feedback(page)).toContainText('Not quite');
  await expect(feedback(page).getByRole('listitem').first()).toHaveText(
    'Akshara 2: you typed లా, expected లు.',
  );
  await expect(feedback(page).locator('.diff .wrong')).toHaveText('లా');
  await expect(feedback(page)).toContainText('Also accepted: kalu');
  await expect
    .poll(() => reviews(page))
    .toEqual(['recall te-anna correct', 'recall te-kaalu wrong']);

  // The retype needs no network either, and it adds no review record.
  await retypeField(page).fill('కాలా');
  await press(page, 'Check');
  await expect(said(page)).toHaveText('That does not match. Akshara 2: you typed లా, expected లు.');
  await retypeField(page).fill('కాలు');
  await press(page, 'Check');
  await expect(said(page)).toHaveText('That is right.');
  await press(page, 'Continue');
  await expect(heading(page)).toHaveText('Lesson complete');
  await expect(page.getByText('1 right, 1 to review.', { exact: true })).toBeVisible();
  expect(await reviews(page)).toEqual(['recall te-anna correct', 'recall te-kaalu wrong']);
});

test('a spelling of two words asks again, and the focus stays in the field', async ({ page }) => {
  await openRecall(page, 'te-kaalu', 'te-kalu');
  // With the "Check" button, so that the focus has to come back.
  await answer(page, 'kalu');
  await expect(feedback(page)).toContainText('That spelling fits more than one word.');
  await expect(feedback(page)).toContainText('The word for this step is కాలు.');
  await expect(feedback(page)).toContainText('A second answer like this counts as a hint.');
  await expect(field(page)).toBeFocused();
  await expect(field(page)).toHaveAccessibleDescription(/That spelling fits more than one word\./);
  await expect(field(page)).toBeEditable();
  await expect(button(page, 'Check')).toBeVisible();
  expect(await reviews(page)).toEqual([]);

  await field(page).fill('kaalu');
  await enter(page);
  await expect(feedback(page)).toContainText('Right');
  await expect.poll(() => reviews(page)).toEqual(['recall te-kaalu correct']);

  await press(page, 'Continue');
  await answer(page, 'kaalu');
  await expect(feedback(page)).toContainText('That spelling is another word: కాలు (leg).');
  await answer(page, 'kaalu');
  await expect(feedback(page)).toContainText('Counted as a hint');
  await expect(feedback(page)).toContainText('You typed kaalu. That spelling is another word.');
  await expect
    .poll(() => reviews(page))
    .toEqual(['recall te-kaalu correct', 'recall te-kalu hint']);
});

test('a typed text stays after "Back", and "Show answer" does not quote it', async ({ page }) => {
  await openRecall(page, 'te-anna', 'te-amma');
  await answer(page, 'anna');
  await press(page, 'Continue');
  await field(page).fill('am');
  await press(page, 'Back');
  await press(page, 'Return to step 2');
  await expect(field(page)).toHaveValue('am');
  await press(page, 'Show answer');
  await expect(feedback(page)).toContainText('Counted as a hint');
  await expect(feedback(page)).toContainText('The answer is:');
  await expect(feedback(page)).not.toContainText('You typed');
});

test('a right answer after "Back" is a hint, and the feedback says it was right', async ({
  page,
}) => {
  await openRecall(page, 'te-anna', 'te-kaalu');
  await answer(page, 'anna');
  await press(page, 'Continue');
  await press(page, 'Back');
  await press(page, 'Return to step 2');
  await answer(page, 'kalu');
  await expect(feedback(page)).toContainText('Counted as a hint');
  await expect(feedback(page)).toContainText(
    'You typed kalu. That is right. Main spelling: kaalu.',
  );
});

test('another word that the step accepts names the main word', async ({ page }) => {
  const data = recall('te-anna');
  const quiz = { type: 'recall' as const, target: 'te-anna', prompt: 'gloss' as const };
  const steps = [{ kind: 'quiz' as const, quiz: { ...quiz, accepts: ['te-amma'] } }];
  await openLesson(page, { data: { ...data, lesson: { ...data.lesson, steps } } });
  await press(page, 'Start lesson');
  await answer(page, 'amma');
  await expect(feedback(page)).toContainText(
    'You typed amma. That answer is also accepted. The main word here is anna.',
  );
});

test('the field text is large for English letters and for Telugu', async ({ page }) => {
  await openRecall(page, 'te-anna');
  await field(page).fill('anna');
  await expect(field(page)).toHaveCSS('font-size', '20px');
  await expect(field(page)).toHaveCSS('line-height', '30px');
  await field(page).fill('అన్న');
  await expect(field(page)).toHaveCSS('font-size', '20px');
  await expect(field(page)).toHaveCSS('line-height', '36px');
  await expect(field(page)).toHaveCSS('font-family', /Noto Sans Telugu/);
});

const TAGS = ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa'];

async function scan(page: Page, screen: string) {
  const results = await new AxeBuilder({ page: await atRest(page) }).withTags(TAGS).analyze();
  const violations = results.violations.flatMap((v) =>
    v.nodes.map((node) => `${screen}: ${v.id}: ${node.target.join(' ')} (${v.helpUrl})`),
  );
  expect(violations).toEqual([]);
}

for (const colorScheme of ['light', 'dark'] as const) {
  test(`the recall screens have no axe violations in the ${colorScheme} theme`, async ({
    page,
  }) => {
    await page.emulateMedia({ colorScheme });
    await openRecall(page, 'te-anna', 'te-kaalu', 'te-kalu');
    await scan(page, 'empty field');
    await answer(page, 'anna');
    await expect(feedback(page)).toBeVisible();
    await scan(page, 'right answer');
    await press(page, 'Continue');
    await answer(page, 'kalu');
    await expect(feedback(page)).toBeVisible();
    await scan(page, 'ask again');
    await answer(page, 'కాలా');
    await expect(feedback(page)).toContainText('Not quite');
    await scan(page, 'wrong Telugu answer');
    await press(page, 'Check');
    await expect(said(page)).toHaveText('Type an answer.');
    await scan(page, 'wrong retype');
    await retypeField(page).fill('kalu');
    await press(page, 'Check');
    await expect(said(page)).toHaveText('That is right.');
    await scan(page, 'right retype');
  });
}

test('after a miss, the keyboard alone types the right answer', async ({ page }) => {
  await openRecall(page, 'te-anna', 'te-kaalu');
  await answer(page, 'akka');
  // The result shows first: the focus is on its heading, not in the field.
  await expect(resultHeading(page)).toBeFocused();
  await expect(resultHeading(page)).toHaveAccessibleDescription(/You typed akka\..*అన్న/);
  await expect(field(page)).toHaveCount(0);
  await expect(retypeField(page)).toHaveValue('');
  await expect(retypeField(page)).toHaveAccessibleDescription(
    'English letters, or your phone’s Telugu keyboard.',
  );
  await expect(said(page)).toBeEmpty();
  await expect(without(page)).toHaveCount(0);
  await expect(button(page, 'Continue')).toHaveCount(0);

  await page.keyboard.press('Tab');
  await expect(retypeField(page)).toBeFocused();
  // Enter that ends an input method composition is not a check: the field cancels the key, so the
  // browser does not submit the form.
  const sent = await retypeField(page).evaluate((input) =>
    input.dispatchEvent(
      new KeyboardEvent('keydown', { key: 'Enter', keyCode: 229, bubbles: true, cancelable: true }),
    ),
  );
  expect(sent).toBe(false);
  await page.keyboard.type('akka');
  await enter(page);
  await expect(said(page)).toHaveText('That does not match. Compare it with the answer above.');
  await expect(retypeField(page)).toBeFocused();
  await expect(retypeField(page)).toHaveValue('akka');
  await expect(retypeField(page)).not.toHaveAttribute('aria-invalid');
  // The result still quotes the first answer.
  await expect(feedback(page)).toContainText('You typed akka.');
  await page.keyboard.press('Tab');
  await expect(without(page)).toBeFocused();

  await retypeField(page).fill('anna');
  await enter(page);
  await expect(said(page)).toHaveText('That is right.');
  await expect(button(page, 'Continue')).toBeFocused();
  await expect(retypeField(page)).toHaveAttribute('readonly', '');
  await expect(without(page)).toHaveCount(0);
  await expect(resultHeading(page)).toHaveText('Not quite');

  await enter(page);
  await expect(page.locator('header')).toContainText('Step 2 of 2');
  await expect(heading(page)).toBeFocused();
  await expect.poll(() => reviews(page)).toEqual(['recall te-anna wrong']);
});

// The second click of a double press on "Check" must not leave the step. Both clicks are in one
// task, so that a slow computer cannot put them further apart than the press guard.
test('a press directly after "Check" does not press "Continue without typing"', async ({
  page,
}) => {
  await openRecall(page, 'te-anna');
  await answer(page, 'akka');
  await page.waitForTimeout(PAUSE_MS);
  await page.evaluate(async () => {
    const press = (name: string) =>
      [...document.querySelectorAll('button')]
        .find((element) => element.textContent?.trim() === name)!
        .click();
    press('Check');
    await new Promise((done) => setTimeout(done));
    press('Continue without typing');
  });
  await expect(said(page)).toHaveText('Type an answer.');
  await expect(without(page)).toBeVisible();
  await page.waitForTimeout(PAUSE_MS);
  await without(page).click();
  await expect(heading(page)).toHaveText('Lesson complete');
});

test('with pinned bars, the retype field takes a space and the cursor keys', async ({ page }) => {
  await page.setViewportSize({ width: 1920, height: 1080 });
  await openRecall(page, 'te-two');
  await field(page).pressSequentially('akka');
  await enter(page);
  await expect(resultHeading(page)).toBeFocused();
  await expect(page.locator('[data-pinned="true"]')).toBeVisible();
  await retypeField(page).focus();

  // Real key presses: `fill` writes the value with no key.
  await page.keyboard.type('mma nanna');
  await page.keyboard.press('Home');
  await page.keyboard.type('a');
  await expect(retypeField(page)).toHaveValue('amma nanna');
  await page.keyboard.press('End');
  await page.keyboard.press('Space');
  await expect(retypeField(page)).toHaveValue('amma nanna ');
  await page.keyboard.press('Backspace');
  await expect(page.locator('[data-pinned="true"]')).toBeVisible();
  await enter(page);
  await expect(said(page)).toHaveText('That is right.');
});

test('3 wrong retypes close the field, and each one says why', async ({ page }) => {
  await openRecall(page, 'te-kaalu', 'te-kalu');
  await press(page, 'Show answer');
  await expect(feedback(page)).toContainText('Counted as a hint');
  await expect(feedback(page)).toContainText('Also accepted: kalu.');

  // An empty field is one of the tries.
  await press(page, 'Check');
  await expect(said(page)).toHaveText('Type an answer.');
  await expect(retypeField(page)).toBeFocused();
  await retypeField(page).fill('akka');
  await press(page, 'Check');
  await expect(said(page)).toHaveText('That does not match. Compare it with the answer above.');
  await press(page, 'Check');
  await expect(said(page)).toHaveText(
    'That does not match. Compare it with the answer above. You can continue.',
  );
  await expect(button(page, 'Continue')).toBeFocused();
  await expect(retypeField(page)).toHaveAttribute('readonly', '');
  await expect(without(page)).toHaveCount(0);
  await press(page, 'Continue');
  await expect(page.locator('header')).toContainText('Step 2 of 2');
});

test('an open retype stays over "Back", and an earlier step shows the first answer', async ({
  page,
}) => {
  await openRecall(page, 'te-anna', 'te-amma');
  await answer(page, 'anna');
  await press(page, 'Continue');
  await answer(page, 'akka');
  await retypeField(page).fill('am');
  await press(page, 'Check');
  await expect(said(page)).toContainText('That does not match.');
  await retypeField(page).fill('amm');

  await press(page, 'Back');
  await expect(retypeField(page)).toHaveCount(0);
  await press(page, 'Return to step 2');
  await expect(retypeField(page)).toHaveValue('amm');
  await expect(said(page)).toContainText('That does not match.');
  await expect(without(page)).toBeVisible();

  await press(page, 'Continue without typing');
  await expect(heading(page)).toHaveText('Lesson complete');
  await expect(page.getByText('1 right, 1 to review.', { exact: true })).toBeVisible();
  expect(await reviews(page)).toEqual(['recall te-anna correct', 'recall te-amma wrong']);
});

test('the earlier view of a retyped step has the first answer, and no field', async ({ page }) => {
  await openRecall(page, 'te-anna', 'te-amma');
  await answer(page, 'akka');
  await retypeField(page).fill('anna');
  await press(page, 'Check');
  await press(page, 'Continue');
  await press(page, 'Back');
  await expect(feedback(page)).toContainText('You typed akka.');
  await expect(retypeField(page)).toHaveCount(0);
  await expect(said(page)).toHaveCount(0);
});

test('"Leave lesson" works while the retype is open, and the miss stays saved', async ({
  page,
}) => {
  await openRecall(page, 'te-anna');
  await answer(page, 'akka');
  await press(page, 'Leave lesson');
  await page.getByRole('dialog').getByRole('button', { name: 'Leave lesson' }).click();
  await expect(heading(page)).toHaveText('Learn');
  expect(await reviews(page)).toEqual(['recall te-anna wrong']);
});

for (const [height, size] of [
  [553, 100],
  [740, 130],
  [740, 200],
] as const) {
  test(`at 360 by ${height} and ${size}% text, the retype controls stay in view`, async ({
    page,
  }) => {
    await page.setViewportSize({ width: 360, height });
    await openRecall(page, 'te-kaalu');
    await page.locator('html').evaluate((root, size) => (root.style.fontSize = `${size}%`), size);
    await answer(page, 'కాలా');
    await expect(resultHeading(page)).toBeFocused();
    await expect(resultHeading(page)).toBeInViewport({ ratio: 1 });
    await retypeField(page).fill('కాలా');
    await press(page, 'Check');
    await expect(said(page)).toContainText('That does not match.');
    await expect(retypeField(page)).toBeFocused();
    await expect(retypeField(page)).toBeInViewport({ ratio: 1 });
    await expect(said(page)).toBeInViewport();
    await expect.poll(() => covered(page)).toBe(false);
    await retypeField(page).fill('కాలు');
    await press(page, 'Check');
    await expect(said(page)).toHaveText('That is right.');
    await expect(button(page, 'Continue')).toBeFocused();
    await expect(button(page, 'Continue')).toBeInViewport({ ratio: 1 });
    await expect.poll(() => covered(page)).toBe(false);
  });
}

/** True if another element is on top of the middle of the control that has the focus. */
function covered(page: Page) {
  return page.evaluate(() => {
    const control = document.activeElement!;
    const box = control.getBoundingClientRect();
    const hit = document.elementFromPoint(box.left + box.width / 2, box.top + box.height / 2);
    return !hit || !control.contains(hit);
  });
}
