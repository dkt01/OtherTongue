// Sign-up, sign-in and sign-out against the real API (bead OtherTongue-uei.44). The whole file
// makes 1 sign-up and 3 sign-in requests (see the limits in ../lib/real-api.ts).
import { expect, type Page } from '@playwright/test';
import { addEvents, h1, serveCourse } from '../lib/course';
import { apiFetch, makeInviteCode, makeUser, newUsername, PASSWORD, test } from '../lib/real-api';
import { waitForServiceWorker } from '../lib/service-worker';

const SESSION = '/api/v1/auth/session';

async function fillSignIn(page: Page, username: string, password = PASSWORD) {
  await page.getByLabel('Username').fill(username);
  await page.getByLabel('Password', { exact: true }).fill(password);
  await page.getByRole('button', { name: 'Sign in' }).click();
}

async function openSettings(page: Page) {
  await page.getByRole('link', { name: 'Settings' }).click();
  await expect(h1(page)).toHaveText('Settings');
}

/**
 * Waits for home. A learner with no progress who has the data of the account gets the first-run
 * tour first (bead 6l7.76). Whether a sign-in on a device gets it depends on the first sync, so
 * this skips it when it shows.
 */
/** The home heading is "Lessons" once the tour is done, and "Welcome" before. */
const HOME = /^(Welcome|Lessons)$/;
const HOME_OR_TOUR = /^(Welcome|Lessons|Before you start)$/;

async function reachHome(page: Page) {
  const skip = page.getByRole('button', { name: 'Skip to lessons' });
  await expect(h1(page)).toHaveText(HOME_OR_TOUR);
  // The tour can show after the first sync ends, so skip it at each try.
  await expect
    .poll(
      async () => {
        if (await skip.isVisible()) await skip.click();
        return h1(page).textContent();
      },
      { timeout: 20_000 },
    )
    .toMatch(HOME);
}

const signOut = (page: Page) => page.getByRole('button', { name: 'Sign out', exact: true }).click();

test.beforeEach(async ({ page }) => {
  await serveCourse(page);
  await page.goto('/');
  await expect(h1(page)).toHaveText('Sign in');
});

test('a new person signs up, signs out and signs in again', async ({ page }) => {
  const username = newUsername();
  await page.getByRole('link', { name: 'Create an account' }).click();
  await page.getByLabel('Invite code').fill(await makeInviteCode());
  await page.getByLabel('Username').fill(username);
  await page.getByLabel('Password', { exact: true }).fill(PASSWORD);
  await page.getByRole('button', { name: 'Create account' }).click();
  await expect(h1(page)).toHaveText('Save your recovery codes');
  await page.getByLabel('I saved these codes').check();
  await page.getByRole('button', { name: 'Continue' }).click();

  await expect(page).toHaveURL('/');
  // An account made on this device gets the tour before home.
  await expect(h1(page)).toHaveText('Before you start');
  await page.getByRole('button', { name: 'Skip to lessons' }).click();
  await expect(h1(page)).toHaveText('Lessons');
  // `onboarding.done` must reach the server first, or the sign-out asks about unsynced changes.
  await expect(
    page.getByRole('banner').getByRole('link', { name: /^Settings, Synced/ }),
  ).toBeVisible({
    timeout: 20_000,
  });
  expect(await apiFetch(page, SESSION)).toMatchObject({ status: 200, body: { username } });
  await expect(page.getByText('Your account has no verified email address.')).toBeVisible();
  await page.getByRole('button', { name: 'Not now' }).click();
  await expect(h1(page)).toBeFocused();

  await openSettings(page);
  await expect(page.getByText(`Signed in as ${username}`)).toBeVisible();
  await signOut(page);
  await expect(h1(page)).toHaveText('Sign in');
  await expect.poll(async () => (await apiFetch(page, SESSION)).status).toBe(401);

  await fillSignIn(page, username);
  // After a sign-out on Settings, the next sign-in starts at home.
  await expect(page).toHaveURL('/');
  await reachHome(page);
  expect(await apiFetch(page, SESSION)).toMatchObject({ status: 200 });
});

test('a start with no network keeps the user, and a sign-out then reaches the server later', async ({
  page,
  context,
}) => {
  const { username } = await makeUser();
  await fillSignIn(page, username);
  await reachHome(page);
  await waitForServiceWorker(page);

  await context.setOffline(true);
  await page.reload();
  await reachHome(page);
  await addEvents(page, [{ type: 'lesson.started', payload: { lessonId: 'te-lesson-1' } }]);
  await openSettings(page);
  await expect(page.getByText(`Signed in as ${username}`)).toBeVisible();

  await signOut(page);
  const dialog = page.getByRole('dialog');
  await expect(dialog).toContainText('connect to the internet');
  await dialog.getByRole('button', { name: /Sign out and lose/ }).click();
  await expect(h1(page)).toHaveText('Sign in');

  // The session cookie is still in the browser. The app sends the sign-out when it can.
  expect(await context.cookies()).toContainEqual(expect.objectContaining({ name: 'ot_session' }));
  const sent = page.waitForResponse('**/api/v1/auth/logout');
  await context.setOffline(false);
  expect((await sent).status()).toBe(204);
  expect((await apiFetch(page, SESSION)).status).toBe(401);
});

test('after the session ends, the app keeps the user and asks for a new sign-in', async ({
  page,
  context,
}) => {
  const { username } = await makeUser();
  await fillSignIn(page, username);
  await reachHome(page);

  await context.clearCookies();
  await page.reload();
  await reachHome(page);
  await openSettings(page);
  await expect(page.getByText('Your session ended')).toBeVisible();
  await page.getByRole('link', { name: 'Sign in', exact: true }).click();
  await expect(page.getByLabel('Username')).toHaveValue(username);
  await page.getByLabel('Password', { exact: true }).fill(PASSWORD);
  await page.getByRole('button', { name: 'Sign in' }).click();
  await reachHome(page);
  await openSettings(page);
  await expect(page.getByText('Your session ended')).toHaveCount(0);
});
