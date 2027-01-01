// The test pack installs of e2e/lib/lesson.ts and e2e/lib/course.ts (beads OtherTongue-gm6r and
// OtherTongue-3o2q). They run in the `webkit` project only: only WebKit hides the requests of a
// controlled page from Playwright, and the helpers must work there too.
import { expect, test } from '@playwright/test';
import { openHome } from './lib/course';
import { button, openLesson } from './lib/lesson';
import { waitForServiceWorker } from './lib/service-worker';

test('a lesson installs when the service worker controls the app already', async ({ page }) => {
  await page.goto('/');
  await waitForServiceWorker(page);
  await openLesson(page);
  await expect(button(page, 'Start lesson')).toBeVisible();
});

test('the test course installs when the service worker controls the app already', async ({
  page,
}) => {
  await page.goto('/');
  await waitForServiceWorker(page);
  // It waits for the list of the course.
  await openHome(page);
});
