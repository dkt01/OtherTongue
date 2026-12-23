// The screen that makes a new set of recovery codes (docs/specs/auth.md section 5.6), with a
// pretend API. The flow against the real API is in api/recovery.spec.ts.
import { expect, test, type Page } from '@playwright/test';
import { answer, expectNoViolations, SESSION, summary, tabTo } from './lib/account';
import { h1, serveCourse } from './lib/course';
import { SIGNED_OUT } from './lib/signed-in';

const PASSWORD = 'correct horse battery';
const CODES = Array.from({ length: 10 }, (_, n) => `AAAA-BBBB-CCCC-DDD${'ABCDEFGHIJ'[n]}`);
const MAYBE_GONE = 'Your old codes may not work now.';
const ROUTE = '**/api/v1/auth/recovery-codes';

const password = (page: Page) => page.getByLabel('Current password');
const submit = (page: Page) => page.locator('form button[type=submit]');
const codes = (page: Page) => page.locator('.codes li');
const saved = (page: Page) => page.getByLabel('I saved these codes');
const makes = (page: Page) => answer(page, 'recovery-codes', 200, { recovery_codes: CODES });

/** An answer that waits until `send` is called. `count` is the number of requests. */
async function holdAnswer(page: Page) {
  let release!: () => void;
  const released = new Promise<void>((resolve) => (release = resolve));
  const held = { count: 0, send: () => release() };
  await page.route(ROUTE, async (route) => {
    held.count += 1;
    await released;
    await route.fulfill({ status: 200, json: { recovery_codes: CODES } });
  });
  return held;
}

async function signIn(page: Page, username: string = SESSION.username) {
  await serveCourse(page);
  await answer(page, 'login', 200, { ...SESSION, username });
  await answer(page, 'session', 200, { ...SESSION, username });
  await page.goto('/sign-in');
  await page.getByLabel('Username').fill(username);
  await page.getByLabel('Password', { exact: true }).fill(PASSWORD);
  await page.getByRole('button', { name: 'Sign in' }).click();
  await expect(h1(page)).toHaveText('Welcome');
}

async function openForm(page: Page) {
  await page.getByRole('link', { name: /^You/ }).click();
  await page.getByRole('link', { name: 'Settings' }).click();
  await page.getByRole('link', { name: 'Make new codes' }).click();
  await expect(h1(page)).toHaveText('Make new recovery codes');
}

async function send(page: Page) {
  await password(page).fill(PASSWORD);
  await submit(page).click();
}

test.use({ serviceWorkers: 'block', storageState: SIGNED_OUT });

test('gives a new set of codes with the current password', async ({ page }) => {
  await signIn(page);
  await makes(page);
  await openForm(page);
  await expect(page).toHaveURL('/recovery-codes');
  await expect(page).toHaveTitle('Make new recovery codes - Other Tongue');
  await expect(h1(page)).toBeFocused();
  await expect(password(page)).toHaveAccessibleDescription(
    'Your old codes stop working when we make the new ones.',
  );
  await expect(page.locator('input[autocomplete="username"]')).toHaveValue(SESSION.username);
  await expectNoViolations(page);

  const request = page.waitForRequest(ROUTE);
  await send(page);
  expect((await request).postDataJSON()).toEqual({ current_password: PASSWORD });

  await expect(h1(page)).toHaveText('Save your recovery codes');
  await expect(h1(page)).toBeFocused();
  await expect(codes(page)).toHaveText(CODES);
  await expect(page.getByText('Your old codes do not work any more.')).toBeVisible();
  await expectNoViolations(page);

  await saved(page).check();
  await page.getByRole('button', { name: 'Continue' }).click();
  await expect(h1(page)).toHaveText('Settings');
  await expect(h1(page)).toBeFocused();
  await expect(page).toHaveURL('/settings');
  await page.goBack();
  await expect(codes(page)).toHaveCount(0);
  await expect(page.getByText(CODES[0]!)).toHaveCount(0);
});

test('works with the keyboard alone', async ({ page, browserName }) => {
  // Firefox does not put links in the tab order on every platform.
  test.skip(browserName === 'firefox', 'the tab order of links differs');
  await signIn(page);
  await makes(page);
  await page.getByRole('link', { name: /^You/ }).click();
  await page.getByRole('link', { name: 'Settings' }).click();
  await expect(h1(page)).toBeFocused();
  const link = page.getByRole('link', { name: 'Make new codes' });
  // Settings has more controls before the link. 20 is more than all of them.
  for (let tab = 0; tab < 20; tab += 1) {
    await page.keyboard.press('Tab');
    if (await link.evaluate((element) => element === document.activeElement)) break;
  }
  await expect(link).toBeFocused();
  await page.keyboard.press('Enter');
  await expect(h1(page)).toHaveText('Make new recovery codes');
  await expect(h1(page)).toBeFocused();
  await tabTo(page, 'Current password');
  await page.keyboard.type(PASSWORD);
  await tabTo(page, 'Show password');
  await tabTo(page, 'Make new codes');
  await page.keyboard.press('Enter');
  await expect(h1(page)).toBeFocused();
  await expect(h1(page)).toHaveText('Save your recovery codes');
  await tabTo(page, 'Copy all');
  await tabTo(page, 'Download');
  await tabTo(page, 'I saved these codes');
  await page.keyboard.press('Space');
  await tabTo(page, 'Continue');
  await page.keyboard.press('Enter');
  await expect(h1(page)).toHaveText('Settings');
});

test('says what to do for each refusal', async ({ page }) => {
  await signIn(page);
  await openForm(page);
  await submit(page).click();
  await expect(summary(page)).toContainText('Enter your password.');
  await expect(summary(page)).toBeFocused();
  await password(page).fill(PASSWORD);

  for (const [status, error, words] of [
    [403, 'step_up_failed', 'That password is not correct.'],
    [429, 'rate_limited', 'Too many tries. Wait 3 hours, then try again.'],
    [503, 'busy', 'The server is busy.'],
    [500, 'internal', MAYBE_GONE],
  ] as const) {
    await page.unroute(ROUTE);
    await answer(page, 'recovery-codes', status, { error }, { 'Retry-After': '10000' });
    await submit(page).click();
    await expect(summary(page)).toContainText(words);
    await expect(h1(page)).toHaveText('Make new recovery codes');
  }
  await expectNoViolations(page);
});

test('says that the old codes can be gone when the answer is lost', async ({ page }) => {
  await signIn(page);
  await openForm(page);
  await page.route(ROUTE, (route) => route.abort('connectionreset'));
  await send(page);
  await expect(summary(page)).toContainText(MAYBE_GONE);
  await page.unroute(ROUTE);
  await makes(page);
  await submit(page).click();
  await expect(codes(page)).toHaveText(CODES);
});

test('says to update an old app, with the old codes kept', async ({ page }) => {
  await signIn(page);
  await openForm(page);
  await answer(page, 'recovery-codes', 400, { error: 'update_required' });
  await send(page);
  await expect(summary(page)).toContainText('Update needed.');
  await expect(summary(page)).not.toContainText(MAYBE_GONE);
});

test('sends nothing with no network', async ({ page, context }) => {
  let sent = 0;
  await signIn(page);
  await openForm(page);
  await page.route(ROUTE, (route) => {
    sent += 1;
    return route.abort();
  });
  await context.setOffline(true);
  const offline = page.getByRole('status').filter({
    hasText: 'You are offline. Connect to the internet to make new recovery codes.',
  });
  await expect(offline).toBeVisible();
  await send(page);
  await expect(offline).toBeFocused();
  await expect(summary(page)).toHaveCount(0);
  expect(sent).toBe(0);
});

test('sends one request, and asks before a reload while it runs', async ({ page }) => {
  const warnings: string[] = [];
  page.on('dialog', (dialog) => {
    warnings.push(dialog.type());
    void dialog.dismiss();
  });
  await signIn(page);
  await openForm(page);
  const held = await holdAnswer(page);
  await send(page);
  await expect(submit(page)).toHaveText('Making codes…');
  await submit(page).click({ force: true });
  // The person cancels the leave, so the page and its request stay.
  await page.evaluate(() => location.reload());
  await expect.poll(() => warnings).toEqual(['beforeunload']);
  held.send();
  await expect(codes(page)).toHaveText(CODES);
  expect(held.count).toBe(1);
});

test('shows codes that arrive after the person went back', async ({ page }) => {
  await signIn(page);
  await openForm(page);
  const held = await holdAnswer(page);
  await send(page);
  await expect(submit(page)).toHaveText('Making codes…');
  await page.goBack();
  await expect(h1(page)).toHaveText('Settings');
  held.send();
  await expect(codes(page)).toHaveText(CODES);
});

test('keeps the request after the person went back', async ({ page }) => {
  const warnings: string[] = [];
  page.on('dialog', (dialog) => {
    warnings.push(dialog.type());
    void dialog.dismiss();
  });
  await signIn(page);
  await openForm(page);
  const held = await holdAnswer(page);
  await send(page);
  await page.goBack();
  await expect(h1(page)).toHaveText('Settings');
  await page.evaluate(() => location.reload());
  await expect.poll(() => warnings).toEqual(['beforeunload']);
  await page.getByRole('link', { name: 'Make new codes' }).click();
  await expect(submit(page)).toHaveText('Making codes…');
  await password(page).fill(PASSWORD);
  await submit(page).click({ force: true });
  held.send();
  await expect(codes(page)).toHaveText(CODES);
  expect(held.count).toBe(1);
});

test('shows on return a failure that arrived after the person went back', async ({ page }) => {
  await signIn(page);
  await openForm(page);
  let fail!: () => void;
  const failed = new Promise<void>((resolve) => (fail = resolve));
  await page.route(ROUTE, async (route) => {
    await failed;
    await route.fulfill({ status: 500, json: { error: 'internal' } });
  });
  await send(page);
  await page.goBack();
  await expect(h1(page)).toHaveText('Settings');
  const answered = page.waitForResponse(ROUTE);
  fail();
  await (await answered).finished();
  await page.getByRole('link', { name: 'Make new codes' }).click();
  await expect(summary(page)).toContainText(MAYBE_GONE);
  await expect(submit(page)).toHaveText('Make new codes');
  // It shows once.
  await page.goBack();
  await page.getByRole('link', { name: 'Make new codes' }).click();
  await expect(h1(page)).toHaveText('Make new recovery codes');
  await expect(summary(page)).toHaveCount(0);
});

test('stays on the page where the person was when the codes arrived', async ({ page }) => {
  await signIn(page);
  await openForm(page);
  const held = await holdAnswer(page);
  await send(page);
  // Back to Settings, then to the page "You".
  await page.goBack();
  await page.goBack();
  await expect(h1(page)).toHaveText('You');
  held.send();
  await saved(page).check();
  await page.getByRole('button', { name: 'Continue' }).click();
  await expect(h1(page)).toHaveText('You');
  await expect(page).toHaveURL('/you');
});

test('does not show codes after a sign-out', async ({ page }) => {
  await signIn(page);
  await openForm(page);
  const held = await holdAnswer(page);
  await send(page);
  await expect(submit(page)).toHaveText('Making codes…');
  await page.goBack();
  await answer(page, 'logout', 204, {});
  await page.getByRole('button', { name: 'Sign out', exact: true }).click();
  await expect(h1(page)).toHaveText('Sign in');
  const answered = page.waitForResponse(ROUTE);
  held.send();
  await (await answered).finished();
  await expect(codes(page)).toHaveCount(0);
  await expect(h1(page)).toHaveText('Sign in');
});

test('asks for a new sign-in after the session ended, and comes back', async ({ page }) => {
  await signIn(page);
  await openForm(page);
  await answer(page, 'recovery-codes', 401, { error: 'unauthenticated' });
  await page.unroute('**/api/v1/auth/session');
  await answer(page, 'session', 401, { error: 'unauthenticated' });
  await send(page);

  await expect(h1(page)).toHaveText('Sign in');
  await expect(page.getByText('Your session ended. Sign in again to continue.')).toBeFocused();
  await page.getByLabel('Password', { exact: true }).fill(PASSWORD);
  await page.getByRole('button', { name: 'Sign in' }).click();
  await expect(h1(page)).toHaveText('Make new recovery codes');
  await expect(page).toHaveURL('/recovery-codes');
  await expect(password(page)).toHaveValue('');
});

test('a person who is not signed in gets the sign-in page', async ({ page }) => {
  await page.goto('/recovery-codes');
  await expect(h1(page)).toHaveText('Sign in');
  await expect(page).toHaveURL('/');
});

for (const colorScheme of ['light', 'dark'] as const) {
  test(`has no axe violations in the ${colorScheme} theme, with a Telugu name`, async ({
    page,
  }) => {
    await page.emulateMedia({ colorScheme });
    await signIn(page, 'రవి');
    await openForm(page);
    await expect(page.locator('input[autocomplete="username"]')).toHaveAttribute('lang', 'te');
    await expectNoViolations(page);
    await submit(page).click();
    await expect(summary(page)).toBeVisible();
    await expectNoViolations(page);
  });
}

test('fits 320 px with 200% text', async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 640 });
  const scrollWidth = () => page.evaluate(() => document.documentElement.scrollWidth);
  await signIn(page);
  await makes(page);
  await openForm(page);
  await page.addStyleTag({ content: ':root { font-size: 200%; }' });
  await submit(page).click();
  await expect(summary(page)).toBeVisible();
  expect(await scrollWidth()).toBe(320);
  await send(page);
  await expect(codes(page)).toHaveCount(10);
  expect(await scrollWidth()).toBe(320);
});
