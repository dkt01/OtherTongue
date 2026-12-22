// The test pack install of e2e/lib/lesson.ts (bead OtherTongue-gm6r). It runs in WebKit, in the
// `chromium` project: only WebKit hides the requests of a controlled page from Playwright, and the
// helper must work there too.
import { expect, test } from '@playwright/test';
import { button, openLesson } from './lib/lesson';
import { waitForServiceWorker } from './lib/service-worker';

test.use({ browserName: 'webkit' });

test('a lesson installs when the service worker controls the app already', async ({ page }) => {
  await page.goto('/');
  await waitForServiceWorker(page);
  await openLesson(page);
  await expect(button(page, 'Start lesson')).toBeVisible();
});
