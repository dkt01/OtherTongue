// The way into /review and back, for a learner who is also a reviewer (bead OtherTongue-fx8t.54):
// a link in Settings, which is below the place "You", and "Back to lessons" in the top bar of
// /review. The API is a pretend one, and `page.route` sees no request of a service worker, so the
// tests block it.
import { expect, test, type Page } from '@playwright/test';
import { answer, expectNoViolations, SESSION } from './lib/account';
import { openHome } from './lib/course';
import { setQueue } from './lib/review-set';

test.use({ serviceWorkers: 'block', viewport: { width: 360, height: 800 } });

const REVIEWER = { ...SESSION, roles: ['student', 'reviewer'] };

const h1 = (page: Page) => page.getByRole('heading', { level: 1 });
const queueLink = (page: Page) => page.getByRole('link', { name: 'Review queue' });
const backLink = (page: Page) => page.getByRole('link', { name: 'Back to lessons' });
const you = (page: Page) => page.getByRole('link', { name: /^You/ });
const settingsLink = (page: Page) => page.getByRole('link', { name: 'Settings', exact: true });
const signOut = (page: Page) => page.getByRole('button', { name: 'Sign out' });

/** The file names of the review chunk that the page asked for. */
function reviewChunks(page: Page): string[] {
  const seen: string[] = [];
  page.on('request', (request) => {
    if (/\/assets\/review-[\w-]+\.(js|css)$/.test(request.url())) seen.push(request.url());
  });
  return seen;
}

async function openSettings(page: Page) {
  await openHome(page);
  await you(page).click();
  await settingsLink(page).click();
  await expect(signOut(page)).toBeVisible();
}

test('a reviewer opens the queue from "You" and Settings, and goes back to the lessons', async ({
  page,
}) => {
  await answer(page, 'session', 200, REVIEWER);
  await page.route('**/api/v1/review/queue', (route) => route.fulfill({ json: setQueue() }));
  const chunks = reviewChunks(page);
  await openSettings(page);
  await expect(queueLink(page)).toBeVisible();
  await expectNoViolations(page);
  // The link alone does not load the review code.
  expect(chunks).toEqual([]);

  // Both links by keyboard only.
  await queueLink(page).focus();
  await page.keyboard.press('Enter');
  await expect(page).toHaveURL('/review');
  await expect(h1(page)).toHaveText('Review queue');
  await expect(h1(page)).toBeFocused();
  expect(chunks).not.toEqual([]);
  await expectNoViolations(page);

  await backLink(page).focus();
  await page.keyboard.press('Enter');
  await expect(page).toHaveURL('/');
  await expect(you(page)).toBeVisible();
  await expect(h1(page)).toBeFocused();
});

test('a learner sees no link and never loads the review code', async ({ page }) => {
  await answer(page, 'session', 200, SESSION);
  const chunks = reviewChunks(page);
  const atStart = page.waitForResponse('**/api/v1/auth/session');
  await openHome(page);
  await (await atStart).finished();
  await you(page).click();
  // Settings asks again.
  const atSettings = page.waitForResponse('**/api/v1/auth/session');
  await settingsLink(page).click();
  await (await atSettings).finished();
  await expect(page.getByText('Recovery codes')).toBeVisible();
  await expect(queueLink(page)).toHaveCount(0);
  expect(chunks).toEqual([]);
});

test('a role given after the app started shows the link when Settings opens', async ({ page }) => {
  let session = SESSION;
  await page.route('**/api/v1/auth/session', (route) => route.fulfill({ json: session }));
  const atStart = page.waitForResponse('**/api/v1/auth/session');
  await openHome(page);
  await (await atStart).finished();
  session = REVIEWER;
  await you(page).click();
  await settingsLink(page).click();
  await expect(queueLink(page)).toBeVisible();
});

test('with no network, /review that did not load still goes back to the lessons', async ({
  page,
  context,
}) => {
  await answer(page, 'session', 200, REVIEWER);
  await openSettings(page);
  await expect(queueLink(page)).toBeVisible();
  await context.setOffline(true);

  await queueLink(page).click();
  await expect(h1(page)).toHaveText('Review did not load');
  await backLink(page).click();
  await expect(page).toHaveURL('/');
  await expect(you(page)).toBeVisible();
});
