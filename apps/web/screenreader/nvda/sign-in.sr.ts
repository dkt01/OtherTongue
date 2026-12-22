// The sample test of the NVDA harness, on the sign-in screen. The Core track tests are other
// beads (OtherTongue-6l7.145 and OtherTongue-6l7.17).
import { nvdaTest as test } from '@guidepup/playwright';
import { expect } from '@playwright/test';

test('NVDA reads the fields of the sign-in screen', async ({ page, nvda }) => {
  await page.goto('/');
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Sign in');
  try {
    await nvda.navigateToWebContent();
  } catch (error) {
    // What NVDA said while it looked for the window.
    console.log(await nvda.spokenPhraseLog());
    throw error;
  }

  // NVDA's "next edit field" key, as a user presses it in browse mode.
  await nvda.perform(nvda.keyboardCommands.moveToNextEditField);
  expect(await nvda.lastSpokenPhrase()).toMatch(/Username/);
  expect(await nvda.lastSpokenPhrase()).toMatch(/edit/);

  await nvda.perform(nvda.keyboardCommands.moveToNextEditField);
  expect(await nvda.lastSpokenPhrase()).toMatch(/Password/);

  // The log of the run shows what NVDA said.
  console.log(await nvda.spokenPhraseLog());
});
