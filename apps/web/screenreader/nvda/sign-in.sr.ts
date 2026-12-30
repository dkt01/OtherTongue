// The sample test of the NVDA harness, on the sign-in screen. The Core track tests are other
// beads (OtherTongue-6l7.145 and OtherTongue-6l7.17).
import { nvdaTest as test } from '@guidepup/playwright';
import { expect } from '@playwright/test';
import { logNvda, openWithNvda } from './open.ts';

test.afterEach(async ({ page, nvda }, testInfo) => {
  if (testInfo.status === testInfo.expectedStatus) return;
  await logNvda(nvda);
  // A key that NVDA did not take shows as the value of the focused field.
  console.log(
    await page.evaluate(() => {
      const focused = document.activeElement;
      const value = focused instanceof HTMLInputElement ? focused.value : '';
      return `Focus: ${focused?.tagName} id=${focused?.id} value=${value}`;
    }),
  );
});

test('NVDA reads the fields of the sign-in screen', async ({ page, nvda }) => {
  await openWithNvda({ page, nvda }, '/', 'Sign in');

  // NVDA's "next edit field" key, as a user presses it in browse mode.
  await nvda.perform(nvda.keyboardCommands.moveToNextEditField);
  expect(await nvda.lastSpokenPhrase()).toMatch(/Username, edit/);
  // Nobody sent the form, so no field has an error.
  expect(await nvda.lastSpokenPhrase()).not.toMatch(/invalid/);

  await nvda.perform(nvda.keyboardCommands.moveToNextEditField);
  expect(await nvda.lastSpokenPhrase()).toMatch(/Password, edit/);

  // The log of the run shows what NVDA said.
  console.log(await nvda.spokenPhraseLog());
});
