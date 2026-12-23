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
    records: [...records, second, kinRule],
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
  const results = await new AxeBuilder({ page }).withTags(TAGS).analyze();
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
  });
}
