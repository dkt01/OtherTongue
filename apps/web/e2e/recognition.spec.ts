// The recognition quiz item: pick the meaning, the word, the romanization or the sound.
import { expect, test, type Page } from '@playwright/test';
import type { Facet } from '../src/lib/lesson/types';
import {
  button,
  choice,
  choices,
  fixture,
  goToStep,
  heading,
  openLesson,
  PAUSE_MS,
  press,
  radio,
  resultHeading,
  reviews,
  scan,
} from './lib/lesson';
import { setSpeechMode, spoken, type SpeechMode } from './lib/speech';
import { waitForServiceWorker } from './lib/service-worker';

/** A lesson of a note, then one recognition step with this answer facet. */
function recognition(prompt: Facet, answer: Facet) {
  const quiz = {
    type: 'recognition' as const,
    target: 'te-amma',
    prompt,
    answer,
    choices: ['te-akka', 'te-anna'],
  };
  const steps = [fixture.lesson.steps[1]!, { kind: 'quiz' as const, quiz }];
  return { ...fixture, lesson: { ...fixture.lesson, steps } };
}

async function openQuiz(page: Page, prompt: Facet, answer: Facet, speech?: SpeechMode) {
  await openLesson(page, { data: recognition(prompt, answer), ...(speech && { speech }) });
  await press(page, 'Start lesson');
  await press(page, 'Continue');
}

test('a wrong answer is scored, named and marked, also in the earlier view', async ({ page }) => {
  await openLesson(page);
  await goToStep(page, 3);
  await expect(page.getByRole('group', { name: 'Meaning of అమ్మ' })).toBeVisible();
  await expect(page.getByRole('radio')).toHaveCount(3);

  await press(page, 'Check');
  await expect(page.getByText('Choose an answer.')).toBeVisible();

  await radio(page, 'older brother').check();
  await expect(page.getByText('Choose an answer.')).toHaveCount(0);
  await press(page, 'Check');
  await expect(page.getByText('Not quite')).toBeVisible();
  await expect(page.getByText('You chose “older brother”. The answer is:')).toBeVisible();
  await expect(page.getByRole('radio')).toHaveCount(0);
  await expect(choice(page, 'older brother')).toContainText('Your answer');
  await expect(choice(page, 'mother')).toContainText('Correct answer');
  await expect(choice(page, 'older sister')).not.toContainText('answer');
  await expect(resultHeading(page)).toBeFocused();
  await expect.poll(() => reviews(page)).toEqual(['recognition te-amma wrong']);

  await press(page, 'Continue');
  await press(page, 'Back');
  await expect(heading(page)).toHaveText(/Choose the meaning/);
  await expect(choice(page, 'older brother')).toContainText('Your answer');
  await expect(choice(page, 'mother')).toContainText('Correct answer');
  await expect(page.getByRole('radio')).toHaveCount(0);
});

test('with no network, a right answer is scored and saved', async ({ page, context }) => {
  await openLesson(page);
  await waitForServiceWorker(page);
  await context.setOffline(true);
  await page.reload();

  await goToStep(page, 3);
  await radio(page, 'mother').check();
  await press(page, 'Check');
  await expect(page.getByText('You chose the right answer:')).toBeVisible();
  await expect(choice(page, 'mother')).toContainText('Your answer, Correct answer');
  await expect.poll(() => reviews(page)).toEqual(['recognition te-amma correct']);
});

test('a choice stays when the learner looks back and returns', async ({ page }) => {
  await openLesson(page);
  await goToStep(page, 3);
  await radio(page, 'mother').check();
  await press(page, 'Back');
  await press(page, 'Return to step 3');
  await expect(radio(page, 'mother')).toBeChecked();
  await press(page, 'Check');
  // Looking back made the step a hint.
  await expect(page.getByText('Counted as a hint')).toBeVisible();
  await expect.poll(() => reviews(page)).toEqual(['recognition te-amma hint']);
});

test('the keyboard picks a choice, and number keys work only in the choices', async ({ page }) => {
  await openLesson(page);
  await goToStep(page, 3);
  const radios = page.getByRole('radio');

  await expect(heading(page)).toBeFocused();
  await page.keyboard.press('2');
  await expect(page.locator('input:checked')).toHaveCount(0);

  await page.keyboard.press('Tab');
  await expect(radios.first()).toBeFocused();
  await page.keyboard.press('Space');
  await expect(radios.first()).toBeChecked();
  await page.keyboard.press('ArrowDown');
  await expect(radios.nth(1)).toBeChecked();
  await page.keyboard.press('3');
  await expect(radios.nth(2)).toBeChecked();
  await expect(radios.nth(2)).toBeFocused();
  // There is no fourth choice.
  await page.keyboard.press('4');
  await expect(radios.nth(2)).toBeChecked();

  // "Use letter names", "Show answer", the 3 helper switches, "Report a problem", "Back", then
  // the main button.
  for (let stop = 0; stop < 8; stop += 1) await page.keyboard.press('Tab');
  await expect(button(page, 'Check')).toBeFocused();
  await page.keyboard.press('1');
  await expect(radios.nth(2)).toBeChecked();
  await page.waitForTimeout(PAUSE_MS);
  await page.keyboard.press('Enter');
  await expect(resultHeading(page)).toBeFocused();
  await expect(choices(page)).toContainText('Correct answer');
});

test('Enter on a choice does the same as "Check"', async ({ page }) => {
  await openLesson(page);
  await goToStep(page, 3);
  const radios = page.getByRole('radio');
  await expect(heading(page)).toBeFocused();
  await page.keyboard.press('Tab');
  await expect(radios.first()).toBeFocused();

  // No choice yet: the text asks for one, and the focus stays on the choice.
  await page.waitForTimeout(PAUSE_MS);
  await page.keyboard.press('Enter');
  await expect(page.getByText('Choose an answer.')).toBeVisible();
  await expect(radios.first()).toBeFocused();
  await expect(page.locator('input:checked')).toHaveCount(0);

  // With a choice, one press gives the result, and the focus goes to its heading.
  await page.keyboard.press('ArrowDown');
  await expect(radios.nth(1)).toBeChecked();
  await page.waitForTimeout(PAUSE_MS);
  await page.keyboard.press('Enter');
  await expect(resultHeading(page)).toBeFocused();
  await expect(page.getByRole('radio')).toHaveCount(0);
  await expect(choices(page)).toContainText('Your answer');
  await expect.poll(() => reviews(page)).toHaveLength(1);
});

test('Enter on the play button of an audio choice plays the sound, and does not check', async ({
  page,
}) => {
  await openQuiz(page, 'script', 'audio');
  await expect(heading(page)).toHaveText('Choose the sound');
  await radio(page, 'Choice 1').check();
  await button(page, 'Play audio, choice 1').focus();
  await page.waitForTimeout(PAUSE_MS);
  await page.keyboard.press('Enter');
  await expect.poll(async () => (await spoken(page)).length).toBe(1);
  // A check before the sound played would ask for it. A check after it would give the result.
  await expect(page.getByText('Play the answer you chose before you check it.')).toHaveCount(0);
  await expect(page.getByRole('radio')).toHaveCount(3);
  await expect(resultHeading(page)).toHaveCount(0);
  expect(await reviews(page)).toEqual([]);
});

test('Telugu choices are marked as Telugu, before and after the answer', async ({ page }) => {
  await openQuiz(page, 'gloss', 'script');
  await expect(page.getByRole('group', { name: 'Word for mother' })).toBeVisible();
  const options = page.locator('.opts');
  await expect(options.locator('[lang="te"]')).toHaveCount(3);
  // No facet that the step does not name shows before the answer.
  await expect(options).not.toContainText('akka');
  await expect(options).not.toContainText('older sister');

  await radio(page, 'అక్క').check();
  await press(page, 'Check');
  await expect(page.getByText('You chose “అక్క”. The answer is:')).toBeVisible();
  await expect(page.locator('.feedback [lang="te"]').first()).toHaveText('అక్క');
  await expect(choices(page).locator('[lang="te"]')).toHaveCount(3);
});

test('romanized choices have their language', async ({ page }) => {
  await openQuiz(page, 'script', 'romanization');
  await expect(page.getByRole('group', { name: 'Romanization of అమ్మ' })).toBeVisible();
  await expect(page.locator('.opts [lang="te-Latn"]')).toHaveCount(3);
  await radio(page, 'amma').check();
  await press(page, 'Check');
  await expect(page.getByText('You chose the right answer:')).toBeVisible();
});

/** A recognition step whose answer choices are audio. */
async function audioChoices(page: Page, speech?: SpeechMode) {
  await openQuiz(page, 'script', 'audio', speech);
  await expect(heading(page)).toHaveText('Choose the sound');
  await expect(page.getByRole('radio')).toHaveCount(3);
}

test('an audio choice counts only after the learner played it', async ({ page }) => {
  await audioChoices(page);

  await radio(page, 'Choice 2').check();
  await press(page, 'Check');
  const ask = page.getByText('Play the answer you chose before you check it.');
  await expect(ask).toBeVisible();

  // Playing another choice does not count for this one.
  await press(page, 'Play audio, choice 1');
  await press(page, 'Check');
  await expect(ask).toBeVisible();
  await expect(page.getByRole('radio')).toHaveCount(3);
  expect(await reviews(page)).toEqual([]);

  // The third choice is never played.
  await press(page, 'Play audio, choice 2');
  await expect(ask).toHaveCount(0);
  await expect(radio(page, 'Choice 2')).toBeChecked();
  await press(page, 'Check');
  await expect(choices(page)).toContainText('Your answer');
  await expect.poll(async () => (await reviews(page)).length).toBe(1);

  // The result list keeps a play button for each choice.
  await press(page, 'Play audio, choice 3');
  await expect.poll(async () => (await spoken(page)).length).toBe(3);
  await expect(page.locator('.panes').getByText('Draft audio', { exact: true })).toHaveCount(1);
});

test('when an audio choice does not play, the focus moves to the skip', async ({ page }) => {
  await audioChoices(page, 'fails');
  await press(page, 'Play audio, choice 1');
  await expect(page.getByText('Audio is not available on this device')).toBeVisible();
  await expect(page.getByRole('radio')).toHaveCount(0);
  await expect(button(page, 'Skip this step')).toBeFocused();
});

test('a failure in the result list keeps the buttons and the focus', async ({ page }) => {
  await audioChoices(page);
  await radio(page, 'Choice 1').check();
  await press(page, 'Play audio, choice 1');
  await press(page, 'Check');
  await expect(choices(page)).toBeVisible();

  await setSpeechMode(page, 'fails');
  await press(page, 'Play audio, choice 3');
  await expect(page.getByText('Audio is not available on this device')).toBeVisible();
  await expect(choices(page).getByRole('button')).toHaveCount(3);
  await expect(button(page, 'Play audio, choice 3')).toBeFocused();
});

for (const colorScheme of ['light', 'dark'] as const) {
  test(`the choices have no axe violations in the ${colorScheme} theme`, async ({ page }) => {
    await page.emulateMedia({ colorScheme });
    await audioChoices(page);
    await radio(page, 'Choice 1').check();
    await scan(page, 'audio choices');
    await press(page, 'Play audio, choice 1');
    await press(page, 'Check');
    await expect(choices(page)).toBeVisible();
    await scan(page, 'audio result');

    await openLesson(page);
    await goToStep(page, 3);
    await radio(page, 'older brother').check();
    await scan(page, 'picked choice');
    await press(page, 'Check');
    await expect(choices(page)).toBeVisible();
    await scan(page, 'wrong answer');
  });
}
