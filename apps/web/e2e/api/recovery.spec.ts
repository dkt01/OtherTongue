// Recovery codes and password reset against the real API (bead OtherTongue-uei.45). The whole
// file makes 1 sign-up request and no sign-in request (see the limits in ../lib/real-api.ts).
import { expect, type Page } from '@playwright/test';
import { h1, serveCourse } from '../lib/course';
import {
  apiFetch,
  makeInviteCode,
  makeUser,
  newUsername,
  PASSWORD,
  signIn,
  signInDevice,
  test,
  waitForEmptyOutbox,
  waitForMail,
} from '../lib/real-api';

const SESSION = '/api/v1/auth/session';
const NEW_PASSWORD = 'a new short sentence';

const newPassword = (page: Page) => page.getByLabel('New password', { exact: true });
const setPassword = (page: Page) => page.getByRole('button', { name: 'Set new password' }).click();

test.beforeEach(async ({ page }) => {
  await serveCourse(page);
  await page.goto('/');
  await expect(h1(page)).toHaveText('Sign in');
});

test('a new person saves the codes and uses one to set a new password', async ({ page }) => {
  const username = newUsername();
  await page.getByRole('link', { name: 'Create an account' }).click();
  await page.getByLabel('Invite code').fill(await makeInviteCode());
  await page.getByLabel('Username').fill(username);
  await page.getByLabel('Password', { exact: true }).fill(PASSWORD);
  await page.getByRole('button', { name: 'Create account' }).click();

  await expect(h1(page)).toHaveText('Save your recovery codes');
  const codes = await page.locator('.codes li').allTextContents();
  expect(codes).toHaveLength(10);
  await page.getByLabel('I saved these codes').check();
  await page.getByRole('button', { name: 'Continue' }).click();
  // An account made on this device gets the tour before home.
  await expect(h1(page)).toHaveText('Before you start');
  await page.getByRole('button', { name: 'Skip to lessons' }).click();
  await expect(h1(page)).toHaveText('Learn');
  await page.reload();
  await expect(h1(page)).toHaveText('Learn');
  await expect(page.getByText(codes[0]!)).toHaveCount(0);
  // `onboarding.done` must reach the server first, or the sign-out asks about unsynced changes.
  await waitForEmptyOutbox(page);

  await page.getByRole('link', { name: /^You/ }).click();
  await page.getByRole('link', { name: 'Settings' }).click();
  await page.getByRole('button', { name: 'Sign out', exact: true }).click();
  await expect(h1(page)).toHaveText('Sign in');

  await page.getByRole('link', { name: 'Forgot password? Use a recovery code' }).click();
  await page.getByLabel('Username').fill(username);
  await page.getByLabel('Recovery code').fill(codes[0]!);
  await newPassword(page).fill(NEW_PASSWORD);
  await setPassword(page);

  // The data of the account is on the server again, so the first sync can bring the tour state.
  await expect(h1(page)).toHaveText(/^(Welcome|Lessons|Before you start)$/);
  expect(await apiFetch(page, SESSION)).toMatchObject({
    status: 200,
    body: { username, recovery_codes_left: 9 },
  });
});

test('a person with a verified address sets a new password from the mailed link', async ({
  page,
  context,
}) => {
  const { username } = await makeUser();
  const address = `${username}@example.test`;
  // Give the account a verified address, as the email screens do (bead OtherTongue-uei.73).
  await signIn(context, username);
  expect(
    await apiFetch(page, '/api/v1/auth/email', { email: address, current_password: PASSWORD }),
  ).toMatchObject({ status: 202 });
  const [verify] = await waitForMail(address);
  const token = /\/verify-email#token=([\w-]+)/.exec(verify!.text)?.[1];
  expect(await apiFetch(page, '/api/v1/auth/email/verify', { token })).toMatchObject({
    status: 204,
  });
  await context.clearCookies();

  await page.getByRole('link', { name: 'Forgot password? Reset it by email' }).click();
  await page.getByLabel('Username or email address').fill(username);
  await page.getByRole('button', { name: 'Send the link' }).click();
  await expect(page.getByText('If an account matches')).toBeVisible();

  const mails = await waitForMail(address, 2);
  const link = mails
    .map(({ text }) => /\S+\/reset-password#token=[\w-]+/.exec(text)?.[0])
    .find(Boolean);
  expect(link, 'the reset link in the mail').toBeTruthy();
  await page.goto(link!);
  await expect(h1(page)).toHaveText('Set a new password');
  await expect(page).toHaveURL('/reset-password');
  await newPassword(page).fill(NEW_PASSWORD);
  await setPassword(page);

  // This device may get the tour, depending on the first sync of the account.
  await expect(h1(page)).toHaveText(/^(Welcome|Lessons|Before you start)$/);
  expect(await apiFetch(page, SESSION)).toMatchObject({ status: 200, body: { username } });
});

test('a signed-in person makes a new set of codes, and the old set stops working', async ({
  page,
  context,
}) => {
  const { userId, username } = await makeUser();
  await signInDevice(context, { userId, username });
  const codesRoute = '/api/v1/auth/recovery-codes';
  const first = await apiFetch(page, codesRoute, { current_password: PASSWORD });
  expect(first).toMatchObject({ status: 200 });
  const old = (first.body as { recovery_codes: string[] }).recovery_codes;

  await page.goto('/settings');
  await page.getByRole('link', { name: 'Make new codes' }).click();
  await page.getByLabel('Current password').fill('not the password at all');
  await page.getByRole('button', { name: 'Make new codes' }).click();
  await expect(page.locator('.error-summary')).toContainText('That password is not correct.');
  await page.getByLabel('Current password').fill(PASSWORD);
  await page.getByRole('button', { name: 'Make new codes' }).click();

  await expect(h1(page)).toHaveText('Save your recovery codes');
  const codes = await page.locator('.codes li').allTextContents();
  expect(codes).toHaveLength(10);
  expect(codes).not.toContain(old[0]);
  await page.getByLabel('I saved these codes').check();
  await page.getByRole('button', { name: 'Continue' }).click();
  await expect(h1(page)).toHaveText('Settings');

  const recover = (code: string) =>
    apiFetch(page, '/api/v1/auth/recover', { username, code, new_password: NEW_PASSWORD });
  expect(await recover(old[0]!)).toMatchObject({
    status: 400,
    body: { error: 'invalid_recovery' },
  });
  expect(await recover(codes[0]!)).toMatchObject({ status: 200 });
});
