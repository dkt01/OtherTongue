// The draft lesson banner (ADR-0012 section 5). The axe scan of a draft lesson is in
// lesson.spec.ts.
import { expect, test, type Page } from '@playwright/test';
import { button, finishLesson, fixture, heading, openLesson, passWords, press } from './lib/lesson';
import { waitForServiceWorker } from './lib/service-worker';

const TEXT = 'Draft lesson, not yet checked by a native speaker';
const draft = { ...fixture, draft: true };

const banner = (page: Page) => page.getByText(TEXT, { exact: true });

/**
 * Runs the whole lesson and checks each screen: the start, each of the 3 words of step 1, each of
 * the 6 other steps and the end.
 */
async function checkEveryScreen(page: Page, shown: boolean) {
  let screens = 0;
  const check = async () => {
    await expect(banner(page)).toHaveCount(shown ? 1 : 0);
    if (shown) await expect(banner(page)).toBeVisible();
    screens += 1;
  };
  await expect(button(page, 'Start lesson')).toBeVisible();
  await check();
  await finishLesson(page, check);
  expect(screens).toBe(11);
}

for (const { name, data, shown } of [
  { name: 'a draft lesson shows the banner on every screen', data: draft, shown: true },
  { name: 'a lesson that is not a draft shows no banner', data: fixture, shown: false },
]) {
  test(name, async ({ page }) => {
    await openLesson(page, { data });
    await checkEveryScreen(page, shown);
  });

  test(`with no network, ${name}`, async ({ page, context }) => {
    await openLesson(page, { data });
    await waitForServiceWorker(page);
    await context.setOffline(true);
    await page.reload();
    await checkEveryScreen(page, shown);
  });
}

test('a screen reader gets the banner at lesson start, and it takes no focus', async ({ page }) => {
  await openLesson(page, { data: draft });
  await expect(heading(page)).toBeFocused();
  await expect(heading(page)).toHaveAccessibleDescription(TEXT);

  // The next stop is the first control of the page, not the banner.
  await page.keyboard.press('Tab');
  await expect(button(page, 'Romanization')).toBeFocused();

  await press(page, 'Start lesson');
  await passWords(page);
  await press(page, 'Continue');
  await press(page, 'Back');
  await expect(heading(page)).toContainText('earlier, read only');
  await expect(banner(page)).toBeVisible();
});

test('a new pack that clears the flag removes the banner', async ({ page }) => {
  await openLesson(page, { data: draft });
  await expect(banner(page)).toBeVisible();

  await openLesson(page, { data: { ...draft, draft: false } });
  await expect(heading(page)).toHaveText('Fixture lesson');
  await expect(button(page, 'Start lesson')).toBeVisible();
  await expect(banner(page)).toHaveCount(0);
  await expect(heading(page)).toHaveAccessibleDescription('');
});
