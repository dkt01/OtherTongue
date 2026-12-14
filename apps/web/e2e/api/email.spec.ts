// The email screens against the real API and the mail sink (bead OtherTongue-uei.73). This file
// makes no sign-up and no sign-in request (see the limits in ../lib/real-api.ts).
import { expect } from '@playwright/test';
import { h1, serveCourse } from '../lib/course';
import { apiFetch, makeUser, PASSWORD, signIn, test, waitForMail } from '../lib/real-api';

const SESSION = '/api/v1/auth/session';

test('a person adds an address and verifies it with the mailed link', async ({ page, context }) => {
  const { userId, username } = await makeUser();
  const address = `${username}@example.test`;
  await signIn(context, username);
  // The `e2e` build takes the user of the device from here (src/lib/auth/e2e-user.ts).
  await context.addInitScript(
    (value) => localStorage.setItem('otE2eUser', value),
    JSON.stringify({ userId, username }),
  );
  await serveCourse(page);
  await page.goto('/settings');
  expect(await apiFetch(page, SESSION)).toMatchObject({ body: { deletion_notice: true } });

  await page.getByRole('link', { name: 'Add or change email' }).click();
  await expect(h1(page)).toHaveText('Your email address');
  await page.getByLabel('Email address').fill(address);
  await page.getByLabel('Current password').fill(PASSWORD);
  await page.getByRole('button', { name: 'Send verification link' }).click();
  await expect(page.getByText('We sent an email to')).toBeVisible();

  const [mail] = await waitForMail(address);
  const link = /\S+\/verify-email#token=[\w-]+/.exec(mail!.text)?.[0];
  expect(link, 'the verification link in the mail').toBeTruthy();

  const answered = page.waitForResponse('**/api/v1/auth/email/verify');
  await page.goto(link!);
  expect((await answered).status()).toBe(204);
  await expect(page.getByText('Your email address is verified.')).toBeFocused();
  await expect(page).toHaveURL('/verify-email');
  expect(await apiFetch(page, SESSION)).toMatchObject({
    status: 200,
    body: { username, deletion_notice: false },
  });

  // The link works once.
  await page.goto('/');
  await page.goto(link!);
  await expect(page.getByText('This link does not work.')).toBeVisible();
});
