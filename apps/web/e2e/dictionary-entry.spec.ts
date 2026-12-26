// The dictionary entry page (docs/specs/dictionary.md section 11, design option A, screens 5 to 7).
import AxeBuilder from '@axe-core/playwright';
import { expect, test, type Page } from '@playwright/test';
import { DESKTOP, h1, openHome, PHONE } from './lib/course';
import { files, words } from './lib/entry-data';
import { atRest } from './lib/motion';
import { waitForServiceWorker } from './lib/service-worker';

const TAGS = ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa'];

const open = async (page: Page, path: string, clips = files()) => {
  await openHome(page, '/', words(), clips);
  await page.waitForLoadState('networkidle');
  if (path !== '/') await page.goto(path);
};

const main = (page: Page) => page.getByRole('main');
const section = (page: Page, name: string) =>
  main(page)
    .locator('section')
    .filter({ has: page.getByRole('heading', { level: 2, name, exact: true }) });

async function violations(page: Page) {
  const found = await new AxeBuilder({ page: await atRest(page) }).withTags(TAGS).analyze();
  return found.violations.flatMap((v) => v.nodes.map((n) => `${v.id}: ${n.target.join(' ')}`));
}

test('with no network, the entry shows its forms, examples, synonyms and audio', async ({
  page,
  context,
}) => {
  await page.setViewportSize(PHONE);
  await open(page, '/');
  await waitForServiceWorker(page);
  await context.setOffline(true);
  await page.goto('/dictionary/te-nooru');

  await expect(h1(page)).toHaveText('నూరు');
  await expect(h1(page)).toHaveAttribute('lang', 'te');
  await expect(page).toHaveTitle('nooru - Other Tongue');
  await expect(main(page).getByText('nooru', { exact: true }).first()).toHaveAttribute(
    'lang',
    'te-Latn',
  );

  // The agent-checked word has the label and the sentence.
  await expect(main(page).getByText('Unverified')).toHaveCount(2);
  await expect(main(page).getByText('A native speaker has not checked this yet.')).toBeVisible();
  await expect(main(page).getByText('Also written:')).toContainText('nuru');
  await expect(main(page).getByText('Also written:')).toContainText('నూర్');
  await expect(main(page).getByText('Number · Neutral')).toBeVisible();
  await expect(main(page).getByText('Used in: Telangana')).toBeVisible();
  await expect(main(page).getByText('Said in all regions.')).toBeVisible();
  await expect(section(page, 'Meaning').getByRole('listitem')).toHaveText([
    'one hundred',
    'hundred',
  ]);

  // ISO 15919 is hidden until the learner asks.
  const iso = main(page).getByRole('button', { name: 'Show ISO 15919' });
  await expect(main(page).getByText('nooru-iso')).toBeHidden();
  await iso.click();
  await expect(main(page).getByText('nooru-iso')).toBeVisible();
  await expect(main(page).getByRole('button', { name: 'Hide ISO 15919' })).toHaveAttribute(
    'aria-expanded',
    'true',
  );

  // Forms in stored order. A form with no clip says so.
  const forms = section(page, 'Forms').getByRole('listitem');
  await expect(forms).toHaveCount(2);
  await expect(forms.nth(0)).toContainText('Before a noun or an ending');
  await expect(forms.nth(0)).toContainText('a hundred and');
  await expect(forms.nth(0).locator('[lang="te"]').first()).toHaveText('నూట');
  await expect(forms.nth(1)).toContainText('Plural');
  await expect(forms.nth(1)).toContainText('No audio for this word');

  // Examples: the label of the example only. An ID that the pack lacks is left out.
  const examples = section(page, 'Examples').getByRole('listitem');
  await expect(examples).toHaveCount(2);
  await expect(examples.nth(0)).toContainText('One hundred rupees');
  await expect(examples.nth(0)).toContainText('Literally: hundred rupees');
  await expect(examples.nth(0)).toContainText('Unverified');
  await expect(examples.nth(1)).not.toContainText('Unverified');
  await expect(examples.nth(0).locator('[lang="te"]').first()).toHaveText('నూరు రూపాయలు');

  // No sources, and no link to a tool that does not exist.
  await expect(main(page).getByText(/source/i)).toHaveCount(0);

  // Audio plays from the pack with no network. The Telugu word is in the name.
  const play = main(page).getByRole('button', { name: 'Play నూరు (nooru)', exact: true });
  await expect(play).toHaveAccessibleDescription('Synthetic voice');
  await expect(play).toHaveAttribute('aria-pressed', 'false');
  // The clip of a form is recorded by a native speaker.
  await expect(
    main(page).getByRole('button', { name: 'Play నూట (noota)', exact: true }),
  ).toHaveAccessibleDescription('Recorded by a native speaker');
  await play.focus();
  await page.keyboard.press('Enter');
  await expect(play).toHaveAttribute('data-playing', 'true');
  await expect(play).toHaveAttribute('aria-pressed', 'true');
  await expect(play).not.toHaveAttribute('data-playing');
  await expect(main(page).getByText('Audio is not available on this device')).toHaveCount(0);
  await expect(section(page, 'Synonyms').getByRole('link')).toHaveCount(1);
  const slow = main(page).getByRole('button', { name: /^Slow all audio on this page/ });
  await slow.click();
  await expect(slow).toHaveAttribute('aria-pressed', 'true');

  // A synonym opens its entry, with no network. "Back" returns to the first word.
  await section(page, 'Synonyms').getByRole('link', { name: /వంద/ }).click();
  await expect(page).toHaveURL('/dictionary/te-vanda');
  await expect(h1(page)).toHaveText('వంద');
  await expect(h1(page)).toBeFocused();
  // A native-verified word has no label. It lists its synonym too.
  await expect(main(page).getByText('A native speaker has not checked this yet.')).toHaveCount(0);
  // Its agent-checked example has the label, and its forms and meaning have none.
  await expect(main(page).getByText('Unverified')).toHaveCount(1);
  await expect(section(page, 'Examples').getByText('Unverified')).toBeVisible();
  await expect(section(page, 'Synonyms').getByRole('link', { name: /నూరు/ })).toBeVisible();
  // "Slow" is for one page. The next entry starts at normal speed.
  await page.getByRole('button', { name: 'Back', exact: true }).click();
  await expect(page).toHaveURL('/dictionary/te-nooru');
  await expect(
    main(page).getByRole('button', { name: /^Slow all audio on this page/ }),
  ).toHaveAttribute('aria-pressed', 'false');
  await expect(h1(page)).toHaveText('నూరు');
});

test('a word with no clip says so, and a clip that fails says so', async ({ page }) => {
  await page.setViewportSize(PHONE);
  await open(page, '/dictionary/te-vanda');
  await expect(h1(page)).toHaveText('వంద');
  await expect(main(page).getByText('No audio for this word').first()).toBeVisible();
  await expect(main(page).getByRole('button', { name: /^Play/ })).toHaveCount(0);
  await expect(main(page).getByText(/^Slow all audio/)).toHaveCount(0);

  // A clip that the device cannot play.
  await page.goto('/dictionary/te-nooru');
  await expect(h1(page)).toHaveText('నూరు');
  await page.evaluate(() => {
    HTMLMediaElement.prototype.play = () =>
      Promise.reject(new DOMException('test', 'NotSupportedError'));
  });
  const play = main(page).getByRole('button', { name: 'Play నూరు (nooru)', exact: true });
  await play.click();
  // The text is next to the button that failed, and the next press clears it.
  const note = play.locator('xpath=ancestor::div[1]').locator('[aria-live="polite"]');
  await expect(note).toHaveText('Audio is not available on this device');
  await expect(play).toBeFocused();
  await expect(main(page).getByText('Audio is not available on this device')).toHaveCount(1);
  await page.evaluate(() => {
    HTMLMediaElement.prototype.play = () => new Promise(() => {});
  });
  // A press within 300 ms of the last one is a double press, and the button ignores it.
  await page.waitForTimeout(400);
  await play.click();
  await expect(note).toHaveText('');
});

test('an alias or a form ID opens the lexeme, and an unknown ID is not found', async ({ page }) => {
  await page.setViewportSize(DESKTOP);
  await open(page, '/dictionary/te-old');
  await expect(h1(page)).toHaveText('వంద');
  await expect(page).toHaveURL('/dictionary/te-vanda');
  await expect(page).toHaveTitle('vanda - Other Tongue');

  await page.goto('/dictionary/te-noota');
  await expect(h1(page)).toHaveText('నూరు');
  await expect(page).toHaveURL('/dictionary/te-nooru');

  await page.goto('/dictionary/te-a');
  await expect(h1(page)).toHaveText('Word not found');
});

for (const [layout, viewport] of [
  ['phone', PHONE],
  ['desktop', DESKTOP],
] as const) {
  test(`on a ${layout}, the entry has no axe violations and works by keyboard`, async ({
    page,
  }) => {
    await page.setViewportSize(viewport);
    await open(page, '/dictionary/te-nooru');
    await expect(section(page, 'Synonyms')).toBeVisible();
    // The audio code is in the page before the test checks it.
    await expect(main(page).getByRole('button', { name: /^Play/ })).toHaveCount(2);
    expect(await violations(page)).toEqual([]);

    // One h1, and each part has an h2.
    await expect(h1(page)).toHaveCount(1);
    await expect(main(page).getByRole('heading', { level: 2 })).toHaveText([
      'Meaning',
      'Forms',
      'Examples',
      'Synonyms',
    ]);

    // The keyboard reaches the synonym link and opens it.
    const link = section(page, 'Synonyms').getByRole('link', { name: /వంద/ });
    await link.focus();
    await page.keyboard.press('Enter');
    await expect(page).toHaveURL('/dictionary/te-vanda');
    await expect(h1(page)).toBeFocused();
    expect(await violations(page)).toEqual([]);
  });
}

test('the entry has no axe violations in the dark theme', async ({ page }) => {
  await page.setViewportSize(PHONE);
  await page.emulateMedia({ colorScheme: 'dark' });
  await open(page, '/dictionary/te-nooru');
  await expect(section(page, 'Forms')).toBeVisible();
  expect(await violations(page)).toEqual([]);
});
