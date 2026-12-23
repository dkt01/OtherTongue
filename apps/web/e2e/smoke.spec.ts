// The smoke set of `npm run test:e2e:select`, with pack-signature.spec.ts: the main paths of the
// app, in Chromium, Firefox and WebKit. Keep it short: each local run has it.
import { expect, test } from '@playwright/test';
import { finishCourseLesson, h1, link, openHome, tab } from './lib/course';

test('the app starts and runs a lesson', async ({ page }) => {
  await openHome(page);
  await link(page, 'Start lesson 1').click();
  await finishCourseLesson(page);
  await expect(h1(page)).toHaveText('Lessons');
});

test('the main pages open', async ({ page }) => {
  await openHome(page);
  await tab(page, 'Script').click();
  await expect(h1(page)).toHaveText('Script');
  await tab(page, 'Progress').click();
  await expect(h1(page)).toHaveText('Progress');

  await page.goto('/settings');
  await expect(h1(page)).toHaveText('Settings');
  await page.goto('/dictionary/te-amma');
  await expect(h1(page)).toContainText('అమ్మ');
});
