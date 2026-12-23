// The recovery code and password reset screens (docs/specs/auth.md sections 5.6 and 5.10), with a
// pretend API. The flows against the real API are in api/recovery.spec.ts.
import { readFile } from 'node:fs/promises';
import { expect, test, type Page } from '@playwright/test';
import { answer, expectNoViolations, SESSION, summary, tabTo } from './lib/account';
import { h1, serveCourse } from './lib/course';
import { E2E_USER, SIGNED_OUT } from './lib/signed-in';

const CODES = Array.from({ length: 10 }, (_, n) => `AAAA-BBBB-CCCC-DDD${'ABCDEFGHIJ'[n]}`);
const PASSWORD = 'correct horse battery';
const NEW_PASSWORD = 'a new short sentence';

const password = (page: Page) => page.getByLabel('New password', { exact: true });
const saved = (page: Page) => page.getByLabel('I saved these codes');
const codes = (page: Page) => page.locator('.codes li');
const submit = (page: Page) => page.locator('form button[type=submit]');

async function signUp(page: Page) {
  await serveCourse(page);
  await answer(page, 'signup', 201, { session: SESSION, recovery_codes: CODES });
  await answer(page, 'session', 200, SESSION);
  // From the sign-in page, so that "Back" has a page of the app to go to.
  await page.goto('/sign-in');
  await page.getByRole('link', { name: 'Create an account' }).click();
  await page.getByLabel('Invite code').fill('ABCD');
  await page.getByLabel('Username').fill(E2E_USER.username);
  await page.getByLabel('Password', { exact: true }).fill(PASSWORD);
  await page.getByRole('button', { name: 'Create account' }).click();
  await expect(h1(page)).toHaveText('Save your recovery codes');
}

const OTHER = { ...SESSION, user_id: '00000000-0000-4000-8000-0000000000e3', username: 'రవి' };

async function signIn(page: Page, username: string = E2E_USER.username) {
  await page.goto('/sign-in');
  await page.getByLabel('Username').fill(username);
  await page.getByLabel('Password', { exact: true }).fill(PASSWORD);
  await page.getByRole('button', { name: 'Sign in' }).click();
  await expect(h1(page)).toHaveText('Welcome');
}

/** The words of each leave warning that the browser asked for, and leaves the page all the same. */
function leaveWarnings(page: Page) {
  const types: string[] = [];
  page.on('dialog', (dialog) => {
    types.push(dialog.type());
    void dialog.accept();
  });
  return types;
}

/** The body of the next request to an auth route. */
const sent = (page: Page, path: string) =>
  page
    .waitForRequest(`**/api/v1/auth/${path}`)
    .then((request) => request.postDataJSON() as unknown);

async function fillRecover(page: Page) {
  await page.getByLabel('Username').fill(E2E_USER.username);
  await page.getByLabel('Recovery code').fill(CODES[0]!);
  await password(page).fill(NEW_PASSWORD);
}

test.use({ storageState: SIGNED_OUT, serviceWorkers: 'block' });

test.describe('the recovery codes', () => {
  test('show once, with copy and download', async ({ page, context, browserName }) => {
    if (browserName === 'chromium') {
      await context.grantPermissions(['clipboard-read', 'clipboard-write']);
    }
    await signUp(page);
    await expect(h1(page)).toBeFocused();
    await expect(page).toHaveTitle('Save your recovery codes - Other Tongue');
    await expect(codes(page)).toHaveText(CODES);
    await expect(page.getByRole('link', { name: 'Settings' })).toHaveCount(0);

    await page.getByRole('button', { name: 'Copy all' }).click();
    await expect(page.getByRole('status').filter({ hasText: 'Copied all codes.' })).toBeVisible();
    if (browserName === 'chromium') {
      const copied = await page.evaluate(() => navigator.clipboard.readText());
      // Windows gives the lines back with CR.
      expect(copied.replaceAll('\r', '')).toBe(`${CODES.join('\n')}\n`);
    }

    const download = page.waitForEvent('download');
    await page.getByRole('link', { name: 'Download' }).click();
    const file = await download;
    expect(file.suggestedFilename()).toBe('othertongue-recovery-codes.txt');
    const text = await readFile(await file.path(), 'utf8');
    expect(text).toContain(CODES.join('\n'));
    await expect(codes(page)).toHaveCount(10);
  });

  test('are gone after "Continue", also after "Back" and a reload', async ({ page }) => {
    await signUp(page);
    await page.getByRole('button', { name: 'Continue' }).click();
    await expect(page.getByRole('alert')).toContainText('Save the codes, then check');
    await expect(saved(page)).toBeFocused();
    await expect(codes(page)).toHaveCount(10);

    await saved(page).check();
    await page.getByRole('button', { name: 'Continue' }).click();
    // A new account gets the first-run tour before the lessons.
    await expect(h1(page)).toHaveText('Before you start');
    await expect(h1(page)).toBeFocused();
    await expect(page).toHaveURL('/');

    await page.goBack();
    await expect(codes(page)).toHaveCount(0);
    await page.goto('/sign-up');
    await expect(h1(page)).toHaveText('Welcome');
    await expect(page.getByText(CODES[0]!)).toHaveCount(0);
  });

  test('stay on "Back" until "Continue"', async ({ page }) => {
    await signUp(page);
    await page.goBack();
    await expect(codes(page)).toHaveCount(10);
  });

  test('ask before a reload while they are not saved', async ({ page }) => {
    const warnings = leaveWarnings(page);
    await signUp(page);
    await expect(saved(page)).toHaveAttribute('required');
    await page.reload();
    await expect(codes(page)).toHaveCount(0);
    expect(warnings).toEqual(['beforeunload']);
  });

  test('do not ask before a reload after the learner saved them', async ({ page }) => {
    const warnings = leaveWarnings(page);
    await signUp(page);
    await saved(page).check();
    await page.reload();
    await expect(codes(page)).toHaveCount(0);
    expect(warnings).toEqual([]);
  });

  test('stay when another tab changes the user, until "Continue"', async ({ page, context }) => {
    await signUp(page);
    // The other tab is signed in too. A mailed link of another account changes the user there.
    const other = await context.newPage();
    await serveCourse(other);
    await answer(other, 'session', 200, SESSION);
    await answer(other, 'reset/confirm', 200, OTHER);
    await other.goto('/reset-password#token=abc');
    await password(other).fill(NEW_PASSWORD);
    await submit(other).click();
    await expect(h1(other)).toHaveText('Welcome');
    // Time for the first tab to hear of it.
    await page.evaluate(() => new Promise((resolve) => setTimeout(resolve, 500)));
    await expect(codes(page)).toHaveCount(10);

    await saved(page).check();
    const loaded = page.waitForEvent('load');
    await page.getByRole('button', { name: 'Continue' }).click();
    await loaded;
    await expect(h1(page)).toHaveText('Welcome');
    await page.getByRole('link', { name: /^You/ }).click();
    await page.getByRole('link', { name: 'Settings' }).click();
    await expect(page.getByText(OTHER.username)).toBeVisible();
  });

  test('go to sign-in with the reason when the new account got no session', async ({ page }) => {
    await answer(page, 'signup', 201, { session: SESSION, recovery_codes: CODES });
    await answer(page, 'session', 500, {});
    await page.goto('/sign-up');
    await page.getByLabel('Invite code').fill('ABCD');
    await page.getByLabel('Username').fill(E2E_USER.username);
    await page.getByLabel('Password', { exact: true }).fill(PASSWORD);
    await page.getByRole('button', { name: 'Create account' }).click();
    await expect(codes(page)).toHaveCount(10);

    await saved(page).check();
    await page.getByRole('button', { name: 'Continue' }).click();
    await expect(h1(page)).toHaveText('Sign in');
    await expect(page.getByLabel('Username')).toHaveValue(E2E_USER.username);
    const reason = page.getByText('Your account is ready, but you are not signed in yet.');
    await expect(reason).toBeFocused();
    await expectNoViolations(page);
    await page.getByRole('link', { name: 'Create an account' }).click();
    await page.getByRole('link', { name: 'Sign in' }).click();
    await expect(h1(page)).toHaveText('Sign in');
    await expect(reason).toHaveCount(0);
  });

  test('work with the keyboard alone', async ({ page, browserName }) => {
    // Firefox does not put links in the tab order on every platform.
    test.skip(browserName === 'firefox', 'the tab order of links differs');
    await signUp(page);
    await tabTo(page, 'Copy all');
    await tabTo(page, 'Download');
    await tabTo(page, 'I saved these codes');
    await page.keyboard.press('Space');
    await tabTo(page, 'Continue');
    await page.keyboard.press('Enter');
    await expect(h1(page)).toHaveText('Before you start');
  });
});

test.describe('a forgotten password', () => {
  test('the sign-in page has both ways', async ({ page }) => {
    await page.goto('/sign-in');
    await page.getByRole('link', { name: 'Forgot password? Use a recovery code' }).click();
    await expect(h1(page)).toHaveText('Use a recovery code');
    await expect(h1(page)).toBeFocused();
    await page.getByRole('link', { name: 'Back to sign in' }).click();
    await page.getByRole('link', { name: 'Forgot password? Reset it by email' }).click();
    await expect(h1(page)).toHaveText('Reset your password');
    await expect(h1(page)).toBeFocused();
    await page.goBack();
    await expect(h1(page)).toHaveText('Sign in');
  });

  test('a recovery code sets a new password and signs in', async ({ page }) => {
    await serveCourse(page);
    await answer(page, 'recover', 200, SESSION);
    await page.goto('/recover');
    await fillRecover(page);
    const body = sent(page, 'recover');
    await submit(page).click();
    expect(await body).toEqual({
      username: E2E_USER.username,
      code: CODES[0],
      new_password: NEW_PASSWORD,
    });
    await expect(h1(page)).toHaveText('Welcome');
    await expect(page).toHaveURL('/');
  });

  test('a recovery code that does not work says what to do', async ({ page }) => {
    await answer(page, 'recover', 400, { error: 'invalid_recovery' });
    await page.goto('/recover');
    await submit(page).click();
    await expect(summary(page)).toContainText('Check 3 fields.');
    await expect(summary(page)).toBeFocused();
    await fillRecover(page);
    await submit(page).click();
    await expect(summary(page)).toContainText('Each code works once.');
    await expect(h1(page)).toHaveText('Use a recovery code');
  });

  for (const [input, body] of [
    ['రవి', { username: 'రవి' }],
    ['asha@example.test', { email: 'asha@example.test' }],
  ] as const) {
    test(`asks for a reset email with ${Object.keys(body)[0]}`, async ({ page }) => {
      await page.route('**/api/v1/auth/reset/request', (route) => route.fulfill({ status: 202 }));
      await page.goto('/forgot-password');
      const field = page.getByLabel('Username or email address');
      await field.fill(input);
      if ('username' in body) await expect(field).toHaveAttribute('lang', 'te');
      const request = sent(page, 'reset/request');
      await field.press('Enter');
      expect(await request).toEqual(body);
      const notice = page.getByText('If an account matches');
      await expect(notice).toBeFocused();
      await expect(field).toHaveCount(0);
    });
  }

  test('says when the server cannot send email', async ({ page }) => {
    await answer(page, 'reset/request', 503, { error: 'email_unavailable' });
    await page.goto('/forgot-password');
    await page.getByLabel('Username or email address').fill('Asha');
    await submit(page).click();
    await expect(summary(page)).toContainText('cannot send email now');
  });

  test('the mailed link sets a new password and leaves no token', async ({ page }) => {
    await serveCourse(page);
    await answer(page, 'reset/confirm', 200, SESSION);
    await page.goto('/reset-password#token=abc-DEF_123');
    await expect(h1(page)).toHaveText('Set a new password');
    await expect(page).toHaveURL('/reset-password');
    await password(page).fill(NEW_PASSWORD);
    const body = sent(page, 'reset/confirm');
    await submit(page).click();
    expect(await body).toEqual({ token: 'abc-DEF_123', new_password: NEW_PASSWORD });
    await expect(h1(page)).toHaveText('Welcome');
    await expect(page).toHaveURL('/');
    await page.goBack();
    expect(page.url()).not.toContain('token');
  });

  test('a link that does not work offers a new one', async ({ page }) => {
    await answer(page, 'reset/confirm', 400, { error: 'invalid_token' });
    await page.goto('/reset-password#token=old');
    await password(page).fill(NEW_PASSWORD);
    await submit(page).click();
    await expect(summary(page)).toContainText('This link does not work.');
    await page.getByRole('link', { name: 'Ask for a new link' }).click();
    await expect(h1(page)).toHaveText('Reset your password');
  });

  test('a second link in the same tab replaces the first one', async ({ page }) => {
    await answer(page, 'reset/confirm', 400, { error: 'invalid_token' });
    await page.goto('/reset-password#token=old');
    await expect(password(page)).toBeVisible();
    await page.goto('/reset-password#token=newer');
    await expect(page).toHaveURL('/reset-password');
    await password(page).fill(NEW_PASSWORD);
    const body = sent(page, 'reset/confirm');
    await submit(page).click();
    expect(await body).toMatchObject({ token: 'newer' });
  });

  test('the page with no token asks for the link', async ({ page }) => {
    await page.goto('/reset-password');
    await expect(page.getByText('There is no form, because')).toBeVisible();
    await expect(page.locator('form')).toHaveCount(0);
  });

  test('the mailed link sends no referrer', async ({ page }) => {
    await answer(page, 'reset/confirm', 400, { error: 'invalid_token' });
    await page.goto('/reset-password#token=abc');
    await expect(page.locator('meta[name=referrer]')).toHaveAttribute('content', 'no-referrer');
    await password(page).fill(NEW_PASSWORD);
    const request = page.waitForRequest('**/api/v1/auth/reset/confirm');
    await submit(page).click();
    const headers = await (await request).allHeaders();
    expect(headers['referer']).toBeUndefined();
  });

  test('the other pages keep the referrer policy of the server', async ({ page }) => {
    await page.goto('/sign-in');
    await expect(h1(page)).toHaveText('Sign in');
    await expect(page.locator('meta[name=referrer]')).toHaveCount(0);
  });

  // Firefox does not put links in the tab order on every platform: these keys go to no link.
  test('the 3 forms work with the keyboard alone', async ({ page }) => {
    await serveCourse(page);
    await answer(page, 'recover', 400, { error: 'invalid_recovery' });
    await page.route('**/api/v1/auth/reset/request', (route) => route.fulfill({ status: 202 }));
    await answer(page, 'reset/confirm', 200, SESSION);
    const type = async (name: string, text: string) => {
      await tabTo(page, name);
      await page.keyboard.type(text);
    };
    const open = async (path: string, title: string) => {
      await page.goto(path);
      await expect(h1(page)).toHaveText(title);
      await h1(page).focus();
    };

    await open('/recover', 'Use a recovery code');
    await type('Username', E2E_USER.username);
    await type('Recovery code', CODES[0]!);
    await type('New password', NEW_PASSWORD);
    await tabTo(page, 'Show password');
    await page.keyboard.press('Space');
    await expect(password(page)).toHaveAttribute('type', 'text');
    await tabTo(page, 'Set new password');
    await page.keyboard.press('Enter');
    await expect(summary(page)).toBeFocused();

    await open('/forgot-password', 'Reset your password');
    await type('Username or email address', E2E_USER.username);
    await tabTo(page, 'Send the link');
    await page.keyboard.press('Enter');
    await expect(page.getByText('If an account matches')).toBeFocused();

    await open('/reset-password#token=abc', 'Set a new password');
    await type('New password', NEW_PASSWORD);
    await tabTo(page, 'Show password');
    await tabTo(page, 'Set new password');
    await page.keyboard.press('Enter');
    await expect(h1(page)).toHaveText('Welcome');
  });

  test('with no network, each form says so', async ({ page, context }) => {
    for (const [path, what] of [
      ['/recover', 'use a recovery code'],
      ['/forgot-password', 'ask for a reset email'],
      ['/reset-password#token=abc', 'set a new password'],
    ] as const) {
      await context.setOffline(false);
      await page.goto('/sign-in');
      await page.goto(path);
      await expect(submit(page)).toBeVisible();
      await context.setOffline(true);
      await expect(
        page
          .getByRole('status')
          .filter({ hasText: `You are offline. Connect to the internet to ${what}.` }),
      ).toBeVisible();
    }
  });

  test('a password manager can fill the forms', async ({ page }) => {
    const fields = () =>
      page
        .locator('form input:not([type=checkbox])')
        .evaluateAll((inputs) =>
          inputs.map((i) => `${i.getAttribute('name')} ${i.getAttribute('autocomplete')}`),
        );
    await page.goto('/recover');
    await expect(submit(page)).toBeVisible();
    expect(await fields()).toEqual(['username username', 'code off', 'password new-password']);
    await page.goto('/reset-password#token=abc');
    await expect(submit(page)).toBeVisible();
    expect(await fields()).toEqual(['password new-password']);
  });
});

test.describe('a signed-in person', () => {
  test.beforeEach(async ({ page }) => {
    await serveCourse(page);
    await answer(page, 'login', 200, SESSION);
    await answer(page, 'session', 200, SESSION);
    await signIn(page);
  });

  test('is told that a mailed link can be for another account', async ({ page }) => {
    await answer(page, 'reset/confirm', 200, OTHER);
    await page.goto('/reset-password#token=abc');
    await expect(h1(page)).toHaveText('Set a new password');
    await expect(page.getByText(`You are signed in as ${E2E_USER.username}.`)).toBeVisible();
    await expectNoViolations(page);
    await password(page).fill(NEW_PASSWORD);
    await submit(page).click();
    await expect(h1(page)).toHaveText('Welcome');
    await page.getByRole('link', { name: /^You/ }).click();
    await page.getByRole('link', { name: 'Settings' }).click();
    await expect(page.getByText(OTHER.username)).toBeVisible();
  });

  test('can ask for a new link and go back to the app', async ({ page }) => {
    await page.route('**/api/v1/auth/reset/request', (route) => route.fulfill({ status: 202 }));
    await answer(page, 'reset/confirm', 400, { error: 'invalid_token' });
    await page.goto('/reset-password#token=old');
    await password(page).fill(NEW_PASSWORD);
    await submit(page).click();
    await page.getByRole('link', { name: 'Ask for a new link' }).click();

    await expect(h1(page)).toHaveText('Reset your password');
    await expect(h1(page)).toBeFocused();
    await expect(page).toHaveURL('/forgot-password');
    await expect(page.getByRole('link', { name: 'Use a recovery code' })).toHaveCount(0);
    await expect(page.getByRole('link', { name: 'Back to sign in' })).toHaveCount(0);
    await submit(page).click();
    await expect(page.getByText('If an account matches')).toBeVisible();
    await expect(page.getByText('recovery code')).toHaveCount(0);

    await page.getByRole('link', { name: 'Back to the app' }).click();
    await expect(h1(page)).toHaveText('Welcome');
    await expect(page).toHaveURL('/');
  });
});

test.describe('the screens', () => {
  const forms = [
    ['/recover', 'Use a recovery code'],
    ['/forgot-password', 'Reset your password'],
    ['/reset-password#token=abc', 'Set a new password'],
  ] as const;

  for (const colorScheme of ['light', 'dark'] as const) {
    test(`have no axe violations in the ${colorScheme} theme`, async ({ page }) => {
      // Ten axe scans can take longer when other sessions load the CPU.
      test.setTimeout(Math.max(test.info().timeout, 120_000));
      await page.emulateMedia({ colorScheme });
      for (const [path, title] of forms) {
        await page.goto(path);
        await expect(h1(page)).toHaveText(title);
        await expectNoViolations(page);
        await submit(page).click();
        await expect(summary(page)).toBeVisible();
        await expectNoViolations(page);
      }
      // The states with no form: a link with no token, and the answer of a request.
      await page.goto('/reset-password');
      await expect(page.getByText('There is no form, because')).toBeVisible();
      await expectNoViolations(page);
      await page.route('**/api/v1/auth/reset/request', (route) => route.fulfill({ status: 202 }));
      await page.goto('/forgot-password');
      await page.getByLabel('Username or email address').fill(E2E_USER.username);
      await submit(page).click();
      await expect(page.getByText('If an account matches')).toBeVisible();
      await expectNoViolations(page);
      await signUp(page);
      await expectNoViolations(page);
      await page.getByRole('button', { name: 'Continue' }).click();
      await expect(page.getByRole('alert')).not.toBeEmpty();
      await expectNoViolations(page);
    });
  }

  test('fit 320 px with 200% text', async ({ page }) => {
    await page.setViewportSize({ width: 320, height: 640 });
    const scrollWidth = () => page.evaluate(() => document.documentElement.scrollWidth);
    const large = () => page.addStyleTag({ content: ':root { font-size: 200%; }' });
    for (const [path, title] of forms) {
      await page.goto('/sign-in');
      await page.goto(path);
      await expect(h1(page)).toHaveText(title);
      await large();
      await submit(page).click();
      await expect(summary(page)).toBeVisible();
      expect(await scrollWidth()).toBe(320);
    }
    await signUp(page);
    await large();
    expect(await scrollWidth()).toBe(320);
  });
});
