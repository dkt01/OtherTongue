// Row D1 of the manual checklist (docs/screen-reader-checklist.md, section 7), with NVDA: on the
// home screen, the place "Dictionary" gives the heading "Dictionary", and a second activation gives
// the search field (docs/specs/dictionary.md section 11.3, rule 7, decision H21). The learner uses
// the keyboard: Tab to the place, then Enter. The course is the test course of the browser tests.
//
// Not here: the on-screen keyboard. A desktop with NVDA has none, so the test cannot see that no
// keyboard opens after the first activation. It checks the cause in its place: the focus is not in
// the field, and NVDA does not say the field. The iOS part of the row stays with a person.
import { nvdaTest as test } from '@guidepup/playwright';
import { expect, type Page } from '@playwright/test';
import { h1, openHome, place } from '../../e2e/lib/course.ts';
import { ports } from '../../e2e/lib/ports.ts';
import { signedIn } from '../../e2e/lib/signed-in.ts';
import { logNvda, openWithNvda } from './open.ts';

test.use({
  storageState: signedIn(`http://localhost:${ports.app}`),
  // What NVDA says for each key, and not only its first phrase: the heading can come after a
  // message of the page.
  nvdaStartOptions: { capture: true },
});

test.afterEach(async ({ page, nvda }, testInfo) => {
  if (testInfo.status === testInfo.expectedStatus) return;
  await logNvda(nvda);
  // A key that went to another window leaves the focus where it was.
  console.log(
    await page.evaluate(() => {
      const focused = document.activeElement;
      return `Focus: ${focused?.tagName} id=${focused?.id} at ${location.pathname}`;
    }),
  );
});

/** The part of the `nvda` fixture that `press` needs. */
interface Keys {
  press(key: string, options: { captureOptions: { initialTimeout: number } }): Promise<void>;
  lastSpokenPhrase(): Promise<string>;
}

/**
 * Guidepup waits 1 s for the speech of a key and then records nothing. A key waits longer, as in
 * culture.sr.ts: the Windows 11 runner can be slow. Speech that comes sooner adds no time.
 */
const SPEECH_WAIT = { captureOptions: { initialTimeout: 5_000 } };

/** Presses a key through NVDA, and gives what NVDA said for it. */
async function press(nvda: Keys, key: string): Promise<string> {
  await nvda.press(key, SPEECH_WAIT);
  return nvda.lastSpokenPhrase();
}

/**
 * Moves the focus to the place "Dictionary" with `key`, as a keyboard user does, and gives what
 * NVDA said for the place. The page says where the focus is, so a key with no recorded speech does
 * not move the test past the place.
 */
async function moveToPlace(page: Page, nvda: Keys, key: 'Tab' | 'Shift+Tab'): Promise<string> {
  const target = place(page, 'Dictionary');
  const onPlace = () => target.evaluate((link) => link === document.activeElement);
  let said = '';
  // The rail has the place 4 Tab keys from the top of the page, and 3 before the title.
  for (let keys = 0; keys < 8 && !(await onPlace()); keys++) said = await press(nvda, key);
  await expect(target).toBeFocused();
  return said;
}

test('NVDA reads the heading after the place "Dictionary", then the search field', async ({
  page,
  nvda,
}) => {
  const field = page.getByRole('searchbox', { name: 'Search words' });

  // The home page installs the test course. Without a course, the Dictionary has no field.
  await openHome(page);
  await openWithNvda({ page, nvda }, '/', 'Learn');
  // The dictionary screens load at idle time. Then the place shows its page at once.
  await page.waitForLoadState('networkidle');

  // The first activation, from the home screen.
  const atHome = await moveToPlace(page, nvda, 'Tab');
  expect(atHome).toContain('Dictionary');
  expect(atHome).toMatch(/link/i);
  const first = await press(nvda, 'Enter');
  await expect(page).toHaveURL('/dictionary');
  await expect(h1(page)).toHaveText('Dictionary');
  await expect(h1(page)).toBeFocused();
  // The text of the heading, its role, and its level.
  expect(first).toContain('Dictionary');
  expect(first).toMatch(/heading/i);
  expect(first).toMatch(/level 1/i);
  // The field is on the page, and it does not have the focus: nothing asks for a keyboard.
  await expect(field).toBeVisible();
  expect(first).not.toContain('Search words');

  // The second activation, on the page of the place.
  const atDictionary = await moveToPlace(page, nvda, 'Shift+Tab');
  expect(atDictionary).toContain('Dictionary');
  expect(atDictionary).toMatch(/link/i);
  const second = await press(nvda, 'Enter');
  await expect(field).toBeFocused();
  await expect(page).toHaveURL('/dictionary');
  // The name of the field, its role, and its hint.
  expect(second).toContain('Search words');
  expect(second).toMatch(/edit/i);
  expect(second).toContain('Telugu, romanized or English');

  // The log of the run shows what NVDA said.
  console.log(await nvda.spokenPhraseLog());
});
