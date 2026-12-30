// "Quiz letters as names" (ADR-0010 section 5, rule 13): the notice, a lesson with a screen
// reader in mind, the offer after a late change, the setting and the stored v2 events.
import AxeBuilder from '@axe-core/playwright';
import { expect, test, type Page } from '@playwright/test';
import {
  button,
  fixture,
  goToStep,
  heading,
  openLesson,
  passWords,
  press,
  storedEvents,
  storedSetting,
  writeSettings,
} from './lib/lesson';
import { atRest } from './lib/motion';
import { waitForServiceWorker } from './lib/service-worker';

const TELUGU = /[ఀ-౿]/;
const AMMA = 'short a, ma, virama, ma';
const NOTICE = 'Learn letters by name?';

/** No Telugu text in the accessibility tree of the whole page. */
const noTelugu = async (page: Page) =>
  expect(await page.locator('body').ariaSnapshot()).not.toMatch(TELUGU);

const violations = async (page: Page) =>
  (await new AxeBuilder({ page: await atRest(page) }).analyze()).violations;

const answers = async (page: Page) =>
  (await storedEvents(page))
    .filter((e) => e.type === 'srs.reviewed')
    .map((e) => {
      const { v, payload } = e as typeof e & { v: number };
      return `v${v} ${payload.quizType} ${payload.itemRef} ${payload.variant ?? '-'}`;
    });

/** The fixture with the script on the answer side of the matching step. */
const scriptAnswers = {
  ...fixture,
  lesson: {
    ...fixture.lesson,
    steps: fixture.lesson.steps.map((step) =>
      step.kind === 'quiz' && step.quiz.type === 'matching'
        ? { kind: 'quiz' as const, quiz: { ...step.quiz, left: 'gloss', right: 'script' } as const }
        : step,
    ),
  },
};

test('the notice comes before the first step with letters, and only once', async ({ page }) => {
  await openLesson(page, { notice: true });
  await press(page, 'Start lesson');
  await expect(heading(page)).toHaveText(NOTICE);
  await expect(heading(page)).toBeFocused();
  expect(await violations(page)).toEqual([]);

  await press(page, 'Use letter names');
  await expect(heading(page)).toHaveText('New words');
  await expect(heading(page)).toBeFocused();
  // A present step keeps the Telugu text and adds the names.
  await expect(page.locator('.word [data-word]')).toHaveText('అమ్మ');
  await expect(page.locator('.word .names').first()).toHaveText(AMMA);
  expect(await storedSetting(page, 'quizLetterNames')).toBe(true);
  // The status line of the next word has the names too.
  await press(page, 'Next word');
  await expect(page.locator('[data-word-status]')).toHaveText(
    'Word 2 of 3: అక్క, short a, ka, virama, ka, akka, older sister',
  );

  await page.reload();
  await press(page, 'Start lesson');
  await expect(heading(page)).toHaveText('New words');
});

test('a lesson with letter names has no Telugu text before a result, and saves v2', async ({
  page,
}) => {
  await openLesson(page, { notice: true, data: scriptAnswers });
  await press(page, 'Start lesson');
  await press(page, 'Use letter names');
  await passWords(page);
  await press(page, 'Continue');

  // Recognition: the script is the prompt.
  await expect(page.getByRole('group', { name: `Meaning of ${AMMA}` })).toBeVisible();
  // The glyph stays on the screen.
  await expect(page.locator('.stim .huge')).toHaveText('అమ్మ');
  await noTelugu(page);
  expect(await violations(page)).toEqual([]);
  await page.getByRole('radio', { name: 'mother' }).check();
  await press(page, 'Check');
  await expect(page.getByRole('list', { name: 'Choices' })).toBeVisible();
  expect(await page.locator('main').ariaSnapshot()).toMatch(TELUGU);
  await expect(page.locator('.feedback .names')).toHaveText(AMMA);

  // Listening: the script is the answer. It is not answered here.
  await press(page, 'Continue');
  await noTelugu(page);
  await press(page, 'Show answer');
  await expect(page.locator('.feedback .names')).toBeVisible();

  // Matching: the script is the answer.
  await press(page, 'Continue');
  await expect(heading(page)).toHaveText('Match the pairs');
  await noTelugu(page);
  expect(await violations(page)).toEqual([]);
  const select = page.getByRole('combobox').first();
  await expect(select.locator('option').nth(1)).toHaveText(/virama/);
  for (const [meaning, ref] of [
    ['mother', 'te-amma'],
    ['older sister', 'te-akka'],
    ['older brother', 'te-anna'],
  ] as const) {
    await page.getByRole('combobox', { name: meaning }).selectOption(ref);
  }
  await noTelugu(page);
  await press(page, 'Check');
  // The select has the names. The glyph beside it has none, so a reader does not hear them twice.
  await expect(page.locator('.mrow').first().locator('.names')).toHaveCount(0);
  await expect(page.locator('.mrow').first().locator('[lang="te"]')).toBeVisible();
  expect(await violations(page)).toEqual([]);

  await expect
    .poll(async () => (await answers(page)).sort())
    .toEqual(
      [
        'v2 recognition te-amma non-visual',
        'v2 listening te-akka non-visual',
        'v2 matching te-amma non-visual',
        'v2 matching te-akka non-visual',
        'v2 matching te-anna non-visual',
      ].sort(),
    );
});

test('turned on late: one offer of the names and sounds, with no look-back', async ({ page }) => {
  await openLesson(page);
  await goToStep(page, 3);
  await expect(page.getByRole('button', { name: 'Show the letter names' })).toHaveCount(0);
  await press(page, 'Use letter names');
  // The focus stays on the button, and the status area says what changed.
  await expect(button(page, 'Use letters instead')).toBeFocused();
  await expect(page.getByText('Letter names on.', { exact: true })).toBeVisible();
  await noTelugu(page);

  await press(page, 'Show the letter names you have seen');
  const list = page.getByRole('group', { name: 'Names and sounds from this lesson' });
  await expect(list.getByRole('listitem')).toHaveCount(3);
  await expect(list.getByRole('button', { name: `Play ${AMMA}` })).toBeVisible();
  await noTelugu(page);
  expect(await violations(page)).toEqual([]);

  // The button changes the setting back.
  await press(page, 'Use letters instead');
  await expect(list).toHaveCount(0);
  await expect(page.getByText('Letter names off.', { exact: true })).toBeVisible();
  // Off and on again on the same step makes no second offer.
  await press(page, 'Use letter names');
  await expect(page.getByRole('button', { name: 'Show the letter names' })).toHaveCount(0);
  await press(page, 'Use letters instead');
  await expect(page.getByRole('group', { name: 'Meaning of అమ్మ' })).toBeVisible();

  await page.getByRole('radio', { name: 'mother' }).check();
  await press(page, 'Check');
  // The offer changed no outcome, and the answer was scored with letters.
  await expect(page.getByText('Right', { exact: true })).toBeVisible();
  await expect.poll(() => answers(page)).toEqual(['v1 recognition te-amma -']);

  // No second offer in this lesson.
  await press(page, 'Continue');
  await press(page, 'Use letter names');
  await expect(page.getByRole('button', { name: 'Show the letter names' })).toHaveCount(0);
});

test('with no network, a letter-name answer is scored and saved', async ({ page, context }) => {
  await openLesson(page);
  await writeSettings(page, { quizLetterNames: true });
  await waitForServiceWorker(page);
  await context.setOffline(true);
  await page.reload();

  await goToStep(page, 3);
  await noTelugu(page);
  await page.getByRole('radio', { name: 'mother' }).check();
  await press(page, 'Check');
  await expect(page.getByText('Right', { exact: true })).toBeVisible();
  await expect.poll(() => answers(page)).toEqual(['v2 recognition te-amma non-visual']);
});

test('Settings has the switch', async ({ page }) => {
  await page.goto('/settings');
  const toggle = page.getByRole('checkbox', { name: 'Quiz letters as names' });
  await expect(toggle).not.toBeChecked();
  await toggle.check();
  await expect.poll(() => storedSetting(page, 'quizLetterNames')).toBe(true);
  expect(await violations(page)).toEqual([]);
  await expect(button(page, 'Sign out')).toBeVisible();
});
