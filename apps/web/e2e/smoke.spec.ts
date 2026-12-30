// `npm run test:e2e:select` always runs this spec and pack-signature.spec.ts, in Chromium,
// Firefox and WebKit: these two specs are the smoke set. This spec checks the main paths of the
// app. Keep it short, because each local run has it.
import { expect, test } from '@playwright/test';
import { finishCourseLesson, h1, link, openHome, place } from './lib/course';

// In WebKit, `page.route` misses a request of a page that a service worker controls. The pack
// request of `serveCourse` then gets the HTML of the preview server, and "The lessons could not
// load" shows if the worker takes control before the first install (bead OtherTongue-g3mm).
test.use({
  serviceWorkers: async ({ browserName }, use) => use(browserName === 'webkit' ? 'block' : 'allow'),
});

test('the app starts and runs a lesson', async ({ page }) => {
  await openHome(page);
  await link(page, 'Open lesson 1').click();
  await finishCourseLesson(page);
  await expect(h1(page)).toHaveText('Learn');
});

test('the main pages open', async ({ page }) => {
  await openHome(page);
  await place(page, 'Script').click();
  await expect(h1(page)).toHaveText('Script');
  await place(page, 'You').click();
  await expect(h1(page)).toHaveText('You');
  await expect(page.getByRole('main')).toContainText('lessons done of');

  await page.goto('/settings');
  await expect(h1(page)).toHaveText('Settings');
  await page.goto('/dictionary/te-amma');
  await expect(h1(page)).toContainText('అమ్మ');
});
