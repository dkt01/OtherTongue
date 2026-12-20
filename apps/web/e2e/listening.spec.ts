// The listening quiz item: hear the word, then pick the word or the meaning.
import AxeBuilder from '@axe-core/playwright';
import { expect, test, type Page } from '@playwright/test';
import type { Facet } from '../src/lib/lesson/types';
import {
  button,
  expectStep,
  fixture,
  goToStep,
  heading,
  openLesson,
  PAUSE_MS,
  press,
  reviews,
} from './lib/lesson';
import { waitForServiceWorker } from './lib/service-worker';
import { setSpeechMode, spoken, type SpeechMode } from './lib/speech';

const PLAY = 'Play audio, item 4';

/** Step 4 of the fixture lesson: hear "akka", then pick the word. */
async function openStep(page: Page, speech?: SpeechMode) {
  await openLesson(page, { ...(speech && { speech }) });
  await goToStep(page, 4);
  await expect(heading(page)).toHaveText('Listen, then choose the word');
}

/** A lesson of a note, then one listening step with this answer facet. */
function listening(answer: Facet) {
  const quiz = {
    type: 'listening' as const,
    target: 'te-amma',
    answer,
    choices: ['te-akka', 'te-anna'],
  };
  const steps = [fixture.lesson.steps[1]!, { kind: 'quiz' as const, quiz }];
  return { ...fixture, lesson: { ...fixture.lesson, steps } };
}

const radio = (page: Page, name: string) => page.getByRole('radio', { name, exact: true });
const choices = (page: Page) => page.getByRole('list', { name: 'Choices' });
const choice = (page: Page, text: string) =>
  choices(page).getByRole('listitem').filter({ hasText: text });
const texts = async (page: Page) => (await spoken(page)).map((s) => s.text);

test('a wrong answer is scored and marked, and the word can play again', async ({ page }) => {
  await openStep(page);
  await expect(page.getByRole('group', { name: 'The word that you hear, item 4' })).toBeVisible();
  await expect(page.getByRole('radio')).toHaveCount(3);
  await expect(page.locator('.opts [lang="te"]')).toHaveCount(3);
  // Only the script of each choice shows before the answer.
  await expect(page.locator('.panes')).not.toContainText('akka');
  await expect(page.locator('.panes')).not.toContainText('older sister');

  await press(page, PLAY);
  await press(page, 'Check');
  await expect(page.getByText('Choose an answer.')).toBeVisible();
  await radio(page, 'అమ్మ').check();
  await press(page, 'Check');
  await expect(page.getByText('You chose “అమ్మ”. The answer is:')).toBeVisible();
  await expect(choice(page, 'అమ్మ')).toContainText('Your answer');
  await expect(choice(page, 'అక్క')).toContainText('Correct answer');
  await expect(choices(page).locator('[lang="te"]')).toHaveCount(3);
  await expect.poll(() => reviews(page)).toContain('listening te-akka wrong');

  await press(page, PLAY);
  await expect.poll(() => texts(page)).toEqual(['అక్క', 'అక్క']);

  // The earlier view keeps the result and the replay control.
  await press(page, 'Continue');
  await press(page, 'Back');
  await expect(heading(page)).toHaveText(/Listen, then choose the word/);
  await expect(choice(page, 'అక్క')).toContainText('Correct answer');
  await expect(page.getByRole('radio')).toHaveCount(0);
  await press(page, PLAY);
  await expect.poll(() => texts(page)).toHaveLength(3);
});

test('with no network, the word plays and a right answer is saved', async ({ page, context }) => {
  await openLesson(page);
  await waitForServiceWorker(page);
  await context.setOffline(true);
  await page.reload();

  await goToStep(page, 4);
  await press(page, PLAY);
  await expect.poll(() => texts(page)).toEqual(['అక్క']);
  await radio(page, 'అక్క').check();
  await press(page, 'Check');
  await expect(page.getByText('You chose the right answer:')).toBeVisible();
  await expect(choice(page, 'అక్క')).toContainText('Your answer, Correct answer');
  await expect.poll(() => reviews(page)).toContain('listening te-akka correct');
});

test('the keyboard plays the word, picks a choice and checks it', async ({ page }) => {
  await openStep(page);
  const radios = page.getByRole('radio');
  await expect(heading(page)).toBeFocused();

  await page.keyboard.press('Tab');
  await expect(button(page, PLAY)).toBeFocused();
  await page.waitForTimeout(PAUSE_MS);
  await page.keyboard.press('Enter');
  await expect.poll(() => texts(page)).toEqual(['అక్క']);

  // "Slow", then the choices.
  await page.keyboard.press('Tab');
  await page.keyboard.press('Tab');
  await expect(radios.first()).toBeFocused();
  await page.keyboard.press('2');
  await expect(radios.nth(1)).toBeChecked();

  // "Use letter names", "Back", then the main button.
  await page.keyboard.press('Tab');
  await page.keyboard.press('Tab');
  await page.keyboard.press('Tab');
  await expect(button(page, 'Check')).toBeFocused();
  await page.waitForTimeout(PAUSE_MS);
  await page.keyboard.press('Enter');
  await expect(button(page, 'Continue')).toBeFocused();
  await expect(choices(page)).toContainText('Correct answer');
});

test('a meaning can be the answer', async ({ page }) => {
  await openLesson(page, { data: listening('gloss') });
  await press(page, 'Start lesson');
  await press(page, 'Continue');
  await expect(heading(page)).toHaveText('Listen, then choose the meaning');
  await expect(
    page.getByRole('group', { name: 'The meaning that you hear, item 2' }),
  ).toBeVisible();
  // The script is not an answer here, so it does not show before the answer.
  await expect(page.locator('.panes [lang="te"]')).toHaveCount(0);
  await radio(page, 'mother').check();
  await press(page, 'Check');
  await expect(page.getByText('You chose the right answer:')).toBeVisible();
  await expect.poll(() => reviews(page)).toEqual(['listening te-amma correct']);
});

test('when the word does not play, the step can be skipped with no record', async ({ page }) => {
  await openStep(page);
  await setSpeechMode(page, 'fails');
  await press(page, PLAY);
  await expect(page.getByText('Audio is not available on this device')).toBeVisible();
  await expect(page.getByRole('radio')).toHaveCount(0);
  await press(page, 'Skip this step');
  await expectStep(page, 5, 'Match the pairs');
  expect((await reviews(page)).filter((r) => r.startsWith('listening'))).toEqual([]);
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
  test(`a listening step has no axe violations in the ${colorScheme} theme`, async ({ page }) => {
    await page.emulateMedia({ colorScheme });
    await openStep(page);
    await radio(page, 'అమ్మ').check();
    await scan(page, 'picked choice');
    await press(page, 'Check');
    await expect(choices(page)).toBeVisible();
    await scan(page, 'wrong answer');
  });
}
