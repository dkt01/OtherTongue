// "Colors" in Settings (design/OtherTongue-uei.42, "Color choice"): System, Light or Dark.
import AxeBuilder from '@axe-core/playwright';
import { expect, test, type Page } from '@playwright/test';
import { h1, openHome } from './lib/course';
import { storedSetting } from './lib/lesson';
import { waitForServiceWorker } from './lib/service-worker';

/** `--s-color-bg` of each theme (src/tokens/skin-te.css). */
const PAGE = { light: 'rgb(255, 255, 255)', dark: 'rgb(17, 24, 39)' } as const;

const group = (page: Page) => page.getByRole('group', { name: 'Colors' });
const radio = (page: Page, name: 'System' | 'Light' | 'Dark') =>
  group(page).getByRole('radio', { name, exact: true });

async function openSettings(page: Page) {
  await openHome(page);
  await page.getByRole('link', { name: /^You/ }).click();
  await page.getByRole('link', { name: 'Settings' }).click();
  await expect(h1(page)).toHaveText('Settings');
  await settleSettings(page);
}

/**
 * Waits until the content above "Colors" stops moving. A radio button that moves between mouse
 * down and mouse up gets no click (bead OtherTongue-8xse). Call it before a click after a load.
 */
async function settleSettings(page: Page) {
  // The sync panel is taller than "Checking the sync state…". Its code loads after the screen.
  await expect(page.getByRole('region', { name: 'Sync' })).toContainText(
    /Not synced yet|Syncing|Offline/,
  );
  // The styles of the dictionary load at idle time and also change the headings of Settings
  // (bead OtherTongue-3bdq). Remove this wait when that bug is fixed.
  await expect(page.getByRole('heading', { name: 'Sync' })).toHaveCSS(
    'border-bottom-style',
    'solid',
  );
}

async function expectColors(page: Page, theme: 'light' | 'dark') {
  await expect(page.locator('html')).toHaveCSS('background-color', PAGE[theme]);
}

const browserColors = (page: Page) =>
  page.evaluate(() =>
    [...document.querySelectorAll<HTMLMetaElement>('meta[name="theme-color"]')].map(
      (meta) => meta.content,
    ),
  );

test('"System" is the default and follows the device, also while the app is open', async ({
  page,
}) => {
  await page.emulateMedia({ colorScheme: 'dark' });
  await openSettings(page);
  await expect(radio(page, 'System')).toBeChecked();
  await expect(group(page)).toHaveAccessibleDescription(
    'System follows your device. Saved on this device.',
  );
  await expectColors(page, 'dark');
  await page.emulateMedia({ colorScheme: 'light' });
  await expectColors(page, 'light');
  await expect(page.locator('html')).toHaveCSS('color-scheme', 'light dark');
});

test('the root element has the Telugu skin, and the tokens of core and of the skin have values', async ({
  page,
}) => {
  await page.emulateMedia({ colorScheme: 'light' });
  await openHome(page);
  // Fixed text of index.html: without it, no skin token has a value.
  await expect(page.locator('html')).toHaveAttribute('data-skin', 'te');
  const read = () =>
    page.evaluate(() => {
      const style = getComputedStyle(document.documentElement);
      return {
        core: style.getPropertyValue('--c-space-4').trim(),
        skin: style.getPropertyValue('--s-color-bg').trim(),
        script: style.getPropertyValue('--s-script-size-min').trim(),
      };
    });
  // The build can write a color in its short form.
  expect(await read()).toEqual({
    core: '1rem',
    skin: expect.stringMatching(/^#fff(fff)?$/),
    script: '1.375rem',
  });
  await page.emulateMedia({ colorScheme: 'dark' });
  expect(await read()).toEqual({ core: '1rem', skin: '#111827', script: '1.375rem' });
});

for (const [name, choice, device] of [
  ['Light', 'light', 'dark'],
  ['Dark', 'dark', 'light'],
] as const) {
  test(`"${name}" on a ${device} device applies at once and stays after a reload`, async ({
    page,
  }) => {
    await page.emulateMedia({ colorScheme: device });
    await openSettings(page);
    await expectColors(page, device);

    await radio(page, name).check();
    await expectColors(page, choice);
    await expect(radio(page, name)).toBeFocused();
    await expect(page.locator('html')).toHaveCSS('color-scheme', choice);
    const color = choice === 'light' ? '#ffffff' : '#111827';
    expect(await browserColors(page)).toEqual([color, color]);
    await expect.poll(() => storedSetting(page, 'theme')).toBe(choice);

    await page.reload();
    await expect(radio(page, name)).toBeChecked();
    await expectColors(page, choice);

    // Back to "System": the colors of the device again, and they stay.
    await settleSettings(page);
    await radio(page, 'System').check();
    await expectColors(page, device);
    expect(await browserColors(page)).toEqual(['#ffffff', '#111827']);
    await expect.poll(() => storedSetting(page, 'theme')).toBe('system');
    await page.reload();
    await expect(radio(page, 'System')).toBeChecked();
    await expectColors(page, device);
  });
}

test('the keyboard alone changes the choice', async ({ page }) => {
  await page.emulateMedia({ colorScheme: 'light' });
  await openSettings(page);
  await page.getByRole('button', { name: 'Sign out', exact: true }).focus();
  // One tab stop for the group, at the checked radio button.
  await page.keyboard.press('Tab');
  await expect(radio(page, 'System')).toBeFocused();
  await page.keyboard.press('ArrowRight');
  await expect(radio(page, 'Light')).toBeChecked();
  await page.keyboard.press('ArrowRight');
  await expect(radio(page, 'Dark')).toBeChecked();
  await expect(radio(page, 'Dark')).toBeFocused();
  await expectColors(page, 'dark');
  await page.keyboard.press('ArrowLeft');
  await expect(radio(page, 'Light')).toBeChecked();
  await expectColors(page, 'light');
});

// With the code of the app blocked, only public/theme.js can set the colors: what it shows is
// what the first paint shows.
test('the chosen colors are there before the app code runs', async ({ browser, baseURL }) => {
  const context = await browser.newContext({
    baseURL,
    colorScheme: 'light',
    serviceWorkers: 'block',
    storageState: {
      cookies: [],
      origins: [{ origin: baseURL!, localStorage: [{ name: 'otTheme', value: 'dark' }] }],
    },
  });
  const page = await context.newPage();
  let blocked = 0;
  await page.route('**/assets/*.js', (route) => {
    blocked += 1;
    return route.abort();
  });
  await page.goto('/');
  await expectColors(page, 'dark');
  await expect(page.locator('#app')).toBeEmpty();
  expect(blocked).toBeGreaterThan(0);
  await context.close();
});

test('with no network, the choice stays after a reload, also on the sign-in page', async ({
  page,
  context,
  browserName,
}) => {
  test.skip(browserName === 'firefox', 'Playwright Firefox fails a reload with no network');
  await page.emulateMedia({ colorScheme: 'light' });
  await openSettings(page);
  await waitForServiceWorker(page);
  await context.setOffline(true);
  await radio(page, 'Dark').check();
  await expect.poll(() => storedSetting(page, 'theme')).toBe('dark');
  await page.reload();
  await expect(radio(page, 'Dark')).toBeChecked();
  await expectColors(page, 'dark');

  // The choice is of the device, not of the user: it stays after sign-out.
  await settleSettings(page);
  await page.getByRole('button', { name: 'Sign out', exact: true }).click();
  await expect(h1(page)).toHaveText('Sign in');
  await expectColors(page, 'dark');
  // Without this, the e2e build signs the pretend user in again (src/lib/auth/e2e-user.ts).
  await page.evaluate(() => localStorage.removeItem('otE2eUser'));
  await page.reload();
  await expect(h1(page)).toHaveText('Sign in');
  await expectColors(page, 'dark');
});

// Each scan picks the opposite of the device colors. A part of the screen that still follows the
// device then mixes both themes, which the color-contrast rule can find.
for (const [name, device] of [
  ['Light', 'dark'],
  ['Dark', 'light'],
] as const) {
  test(`Settings has no axe violations with "${name}" on a ${device} device`, async ({ page }) => {
    await page.emulateMedia({ colorScheme: device });
    await openSettings(page);
    await radio(page, name).check();
    const results = await new AxeBuilder({ page })
      .withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa'])
      .analyze();
    expect(results.violations).toEqual([]);
    expect(results.passes.map((p) => p.id)).toContain('color-contrast');
  });
}

test('at 320 px with 200% text, the choices fit and are 44 px targets', async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 640 });
  await openSettings(page);
  await page.addStyleTag({ content: ':root { font-size: 200%; }' });
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(320);
  for (const label of await group(page).locator('label').all()) {
    const box = (await label.boundingBox())!;
    expect(box.width).toBeGreaterThanOrEqual(44);
    expect(box.height).toBeGreaterThanOrEqual(44);
  }
});
