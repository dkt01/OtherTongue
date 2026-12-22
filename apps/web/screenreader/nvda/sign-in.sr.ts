// The sample test of the NVDA harness, on the sign-in screen. The Core track tests are other
// beads (OtherTongue-6l7.145 and OtherTongue-6l7.17).
import { nvdaTest as test } from '@guidepup/playwright';
import { expect } from '@playwright/test';
import { openWithNvda } from './open.ts';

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
