// The device voice: speaking, the voice check, "Slow", stop and the cases with no voice.
import AxeBuilder from '@axe-core/playwright';
import { expect, test, type Page } from '@playwright/test';
import {
  button,
  expectStep,
  goToStep,
  heading,
  openLesson,
  passWords,
  press,
  storedSetting,
} from './lib/lesson';
import { atRest } from './lib/motion';
import { waitForServiceWorker } from './lib/service-worker';
import { cancels, setSpeechMode, spoken } from './lib/speech';

const WORD = 'Play అమ్మ (amma)';
const dialog = (page: Page) => page.getByRole('dialog', { name: 'Check the sound' });

test('the play button speaks the Telugu word, slowly with "Slow"', async ({ page }) => {
  await openLesson(page);
  await press(page, 'Start lesson');
  await expect(button(page, WORD)).toHaveAccessibleDescription(
    'Draft audio device voice (synthetic)',
  );
  await press(page, WORD);
  await expect.poll(() => spoken(page)).toEqual([{ text: 'అమ్మ', lang: 'te-IN', rate: 1 }]);

  await expect(button(page, 'Slow, 0.75×')).toHaveAttribute('aria-pressed', 'false');
  await press(page, 'Slow, 0.75×');
  await expect(button(page, 'Slow, 0.75×')).toHaveAttribute('aria-pressed', 'true');
  await press(page, WORD);
  await expect.poll(async () => (await spoken(page)).at(-1)?.rate).toBe(0.75);
});

test('with no network, a listening step speaks its word', async ({ page, context }) => {
  await openLesson(page);
  await waitForServiceWorker(page);
  await context.setOffline(true);
  await page.reload();

  await goToStep(page, 4);
  await press(page, 'Play audio, item 4');
  await expect.poll(async () => (await spoken(page)).map((s) => s.text)).toEqual(['అక్క']);
  await expect(page.locator('.panes').getByText('Draft audio', { exact: true })).toBeVisible();
  // The name and the description do not give the answer away.
  await expect(button(page, 'Play audio, item 4')).toHaveAccessibleDescription(
    'Draft audio device voice (synthetic)',
  );
});

test('a second press stops the voice, and so does the next step', async ({ page }) => {
  await openLesson(page, { speech: 'waits' });
  await goToStep(page, 4);
  await press(page, 'Play audio, item 4');
  await press(page, 'Play audio, item 4');
  await expect.poll(() => cancels(page)).toBe(1);
  await expect.poll(async () => (await spoken(page)).length).toBe(1);

  await press(page, 'Play audio, item 4');
  await press(page, 'Skip this step');
  await expectStep(page, 5, 'Match the pairs');
  await expect.poll(() => cancels(page)).toBe(2);
});

test('a play button shows that it speaks, and a double press does not stop it', async ({
  page,
}) => {
  await openLesson(page, { speech: 'waits' });
  await goToStep(page, 4);
  const play = button(page, 'Play audio, item 4');
  await expect(play).not.toHaveAttribute('data-playing');
  await play.dblclick();
  // The name stays the same, and the icon changes.
  await expect(play).toHaveAttribute('data-playing', 'true');
  expect(await cancels(page)).toBe(0);
  expect(await spoken(page)).toHaveLength(1);

  await press(page, 'Play audio, item 4');
  await expect(play).not.toHaveAttribute('data-playing');
});

test('on an earlier step, a failure shows and a play that works removes it', async ({ page }) => {
  await openLesson(page, { speech: 'fails' });
  await goToStep(page, 5);
  await press(page, 'Back');
  const failure = page.getByText('Audio is not available on this device');
  await press(page, 'Play audio, item 4');
  await expect(failure).toBeVisible();
  await expect(button(page, 'Play audio, item 4')).toBeFocused();

  await setSpeechMode(page, 'works');
  await press(page, 'Play audio, item 4');
  await expect(failure).toHaveCount(0);
});

test('when the test word fails, "Close" leaves the check with no answer', async ({ page }) => {
  await openLesson(page, { checked: false, speech: 'fails' });
  await press(page, 'Start lesson');
  await press(page, WORD);
  await expect(dialog(page).getByText('Audio is not available on this device')).toBeVisible();
  await press(page, 'Close');
  await expect(dialog(page)).toBeHidden();
  await expect(button(page, WORD)).toBeFocused();
  expect(await storedSetting(page, 'voiceCheck')).toBeUndefined();
});

test('after a failure, a play that works lets the learner answer again', async ({ page }) => {
  await openLesson(page, { speech: 'fails' });
  await goToStep(page, 4);
  await press(page, 'Play audio, item 4');
  await expect(page.getByText('Audio is not available on this device')).toBeVisible();
  await expect(page.getByRole('button', { name: 'Check' })).toHaveCount(0);

  await setSpeechMode(page, 'works');
  await press(page, 'Play audio, item 4');
  await expect(page.getByText('Audio is not available on this device')).toHaveCount(0);
  await expect(button(page, 'Check')).toBeVisible();
});

test('with no Telugu voice, there is no play button and the step still works', async ({ page }) => {
  await openLesson(page, { voice: false, checked: false });
  await press(page, 'Start lesson');
  await expect(page.getByText('No audio for this word')).toBeVisible();
  await expect(page.getByRole('button', { name: /^Play/ })).toHaveCount(0);
  await expect(button(page, 'Slow, 0.75×')).toHaveCount(0);
  await expect(page.locator('.panes').getByText('Draft audio')).toHaveCount(0);
  await passWords(page);
  await expectStep(page, 2, 'Note');
  expect(await spoken(page)).toEqual([]);
});

test('the first press asks "Did you hear Telugu?", and "Yes" is saved', async ({ page }) => {
  await openLesson(page, { checked: false });
  await press(page, 'Start lesson');
  await press(page, WORD);
  await expect(dialog(page)).toBeVisible();
  await expect(page.getByText('Did you hear Telugu?').locator('..')).toBeFocused();
  await expect.poll(async () => (await spoken(page)).map((s) => s.text)).toEqual(['నమస్కారం']);
  await press(page, 'Play a test word');
  await expect.poll(async () => (await spoken(page)).length).toBe(2);

  await press(page, 'Yes, continue');
  await expect(dialog(page)).toBeHidden();
  await expect(button(page, WORD)).toBeFocused();
  await expect
    .poll(() => storedSetting(page, 'voiceCheck'))
    .toEqual({ voiceURI: 'test', answer: 'yes' });

  await press(page, WORD);
  await expect.poll(async () => (await spoken(page)).at(-1)?.text).toBe('అమ్మ');
  await expect(dialog(page)).toBeHidden();
});

test('"No" hides the play buttons and says why, and Sound off and on asks again', async ({
  page,
}) => {
  await openLesson(page, { checked: false });
  await goToStep(page, 4);
  await press(page, 'Play audio, item 4');
  await press(page, 'No, that was not Telugu');

  await expectStep(page, 4, 'Reading version: no Telugu voice on this device');
  await expect(heading(page)).toBeFocused();
  await expect(page.getByText('The device voice did not speak Telugu')).toBeVisible();
  await expect(page.getByRole('button', { name: /^Play/ })).toHaveCount(0);

  await press(page, 'Sound');
  await press(page, 'Sound');
  await expect.poll(() => storedSetting(page, 'voiceCheck')).toBeUndefined();
  await expect(
    page.getByText('Sound is on again. This step stays a reading version.'),
  ).toBeVisible();
  await press(page, 'Back');
  await press(page, 'Back');
  await press(page, 'Back');
  await expectStep(page, 1, /New words/);
  // The step comes in at its last word. The first word is 2 words before.
  await press(page, 'Back');
  await press(page, 'Back');
  await press(page, WORD);
  await expect(dialog(page)).toBeVisible();
});

test('"I cannot hear audio" turns Sound steps off', async ({ page }) => {
  await openLesson(page, { checked: false });
  await goToStep(page, 4);
  await press(page, 'Play audio, item 4');
  await press(page, 'I cannot hear audio');

  await expectStep(page, 4, 'Reading version: sound is off');
  await expect(heading(page)).toBeFocused();
  await expect(button(page, 'Sound')).toHaveAttribute('aria-pressed', 'false');
  await expect.poll(() => storedSetting(page, 'soundSteps')).toBe(false);
  await expect
    .poll(() => storedSetting(page, 'voiceCheck'))
    .toEqual({ voiceURI: 'test', answer: 'cannot-hear' });
});

test('Escape and the back gesture close the check with no answer', async ({ page }) => {
  await openLesson(page, { checked: false });
  await press(page, 'Start lesson');
  await press(page, WORD);
  await page.keyboard.press('Escape');
  await expect(dialog(page)).toBeHidden();
  await expect(button(page, WORD)).toBeFocused();

  await press(page, WORD);
  await expect(dialog(page)).toBeVisible();
  await page.goBack();
  await expect(dialog(page)).toBeHidden();
  await expectStep(page, 1, 'New words');
  expect(await storedSetting(page, 'voiceCheck')).toBeUndefined();
});

test('the keyboard answers the voice check', async ({ page }) => {
  await openLesson(page, { checked: false });
  await press(page, 'Start lesson');
  await button(page, WORD).focus();
  await page.keyboard.press('Enter');
  await expect(dialog(page)).toBeVisible();
  await page.keyboard.press('Tab');
  await expect(button(page, 'Yes, continue')).toBeFocused();
  await page.keyboard.press('Enter');
  await expect(button(page, WORD)).toBeFocused();
});

for (const colorScheme of ['light', 'dark'] as const) {
  test(`the voice screens have no axe violations in the ${colorScheme} theme`, async ({ page }) => {
    await page.emulateMedia({ colorScheme });
    const scan = async () => {
      const results = await new AxeBuilder({ page: await atRest(page) })
        .withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa'])
        .analyze();
      expect(results.violations.map((v) => `${v.id}: ${v.nodes[0]?.target.join(' ')}`)).toEqual([]);
    };
    await openLesson(page, { checked: false });
    await press(page, 'Start lesson');
    await press(page, WORD);
    await expect(dialog(page)).toBeVisible();
    await scan();
    await press(page, 'Yes, continue');
    await press(page, 'Slow, 0.75×');
    await scan();
    await passWords(page);
    await press(page, 'Continue');
    await press(page, 'Show answer');
    await press(page, 'Continue');
    await expect(button(page, 'Play audio, item 4')).toBeVisible();
    await scan();
  });
}
