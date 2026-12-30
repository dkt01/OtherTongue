// The email screens and the page of the verification link (docs/specs/auth.md sections 5.8 and
// 5.9), with a pretend API. The flow against the real API is in api/email.spec.ts.
import { expect, test, type Page } from '@playwright/test';
import { answer, expectNoViolations, SESSION, summary, tabTo } from './lib/account';
import { h1, row, serveCourse } from './lib/course';
import { SIGNED_OUT } from './lib/signed-in';

const PASSWORD = 'correct horse battery';
const ADDRESS = 'asha@example.test';
const NOTICE = 'Your account has no verified email address.';

const address = (page: Page) => page.getByLabel('Email address');
const password = (page: Page) => page.getByLabel('Current password');
const submit = (page: Page) => page.locator('form button[type=submit]');
const verified = (page: Page) => page.getByText('Your email address is verified.');
const badLink = (page: Page) => page.getByText('This link does not work.');

async function fill(page: Page, email = ADDRESS) {
  await address(page).fill(email);
  await password(page).fill(PASSWORD);
}

/** The answer of `POST /auth/email`, which has no body. */
const accept = (page: Page) =>
  page.route('**/api/v1/auth/email', (route) => route.fulfill({ status: 202 }));
const verifies = (page: Page) =>
  page.route('**/api/v1/auth/email/verify', (route) => route.fulfill({ status: 204 }));

/**
 * The home page of a signed-in person. Its heading is "Learn", before and after the course is
 * installed. This function does not wait for the course, because its install can take longer than
 * an assertion waits on a loaded machine (bead OtherTongue-ev3q). A test that uses the deletion
 * notice must wait for the course, because the notice comes with the lessons.
 */
async function expectHome(page: Page) {
  await expect(page).toHaveURL('/');
  await expect(h1(page)).toHaveText('Learn');
}

async function signIn(page: Page, deletionNotice: boolean, packs?: Parameters<Page['route']>[1]) {
  await serveCourse(page);
  // The last route of an address answers first.
  if (packs) await page.route('**/packs/**', packs);
  await answer(page, 'login', 200, { ...SESSION, deletion_notice: deletionNotice });
  await answer(page, 'session', 200, { ...SESSION, deletion_notice: deletionNotice });
  await page.goto('/sign-in');
  await page.getByLabel('Username').fill(SESSION.username);
  await page.getByLabel('Password', { exact: true }).fill(PASSWORD);
  await page.getByRole('button', { name: 'Sign in' }).click();
  await expectHome(page);
}

test.use({ serviceWorkers: 'block' });

test.describe('adding an email address', () => {
  test.use({ storageState: SIGNED_OUT });

  test('starts from the deletion notice and sends the address and password', async ({ page }) => {
    await signIn(page, true);
    await accept(page);
    await page.getByRole('link', { name: 'Add email address' }).click();
    await expect(page).toHaveURL('/email');
    await expect(h1(page)).toHaveText('Your email address');
    await expect(h1(page)).toBeFocused();
    await expect(page).toHaveTitle('Your email address - Other Tongue');
    const username = page.locator('input[autocomplete="username"]');
    await expect(username).toHaveValue(SESSION.username);
    await expect(username).toHaveAttribute('readonly');
    await expect(username).toHaveAttribute('tabindex', '-1');

    await fill(page, `  ${ADDRESS}  `);
    const request = page.waitForRequest('**/api/v1/auth/email');
    await submit(page).click();
    expect((await request).postDataJSON()).toEqual({
      email: ADDRESS,
      current_password: PASSWORD,
    });
    const notice = page.getByText(`We sent an email to ${ADDRESS}.`);
    await expect(notice).toBeFocused();
    await expect(submit(page)).toHaveCount(0);
    await expectNoViolations(page);

    await page.getByRole('button', { name: 'Send again or change the address' }).click();
    await expect(address(page)).toBeFocused();
    await expect(address(page)).toHaveValue(ADDRESS);
    await expect(password(page)).toHaveValue('');

    await page.getByRole('link', { name: 'Back to the app' }).click();
    await expectHome(page);
  });

  // The page of the lessons draws its own notice. A link that shows before it loses a click or the
  // focus (bead OtherTongue-kzm2).
  test('shows the notice link only where it stays', async ({ page }) => {
    let release = () => {};
    const held = new Promise<void>((resolve) => (release = resolve));
    await signIn(page, true, async (route) => {
      await held;
      await route.fallback();
    });
    const link = page.getByRole('link', { name: 'Add email address' });
    await expect(page.getByText('Loading your lessons…')).toBeVisible();
    await expect(link).toHaveCount(0);
    release();
    // Installing the course can take longer on a loaded machine.
    await expect(link).toBeVisible({ timeout: 30_000 });
    await link.focus();
    // The path comes after the first ready frame.
    await expect(row(page, 'Mother')).toBeVisible();
    await expect(link).toBeFocused();
  });

  test('keeps the notice when the lessons cannot load', async ({ page }) => {
    await signIn(page, true, (route) => route.abort('internetdisconnected'));
    await expect(page.getByRole('heading', { name: 'The lessons could not load' })).toBeVisible();
    await page.getByRole('link', { name: 'Add email address' }).click();
    await expect(h1(page)).toHaveText('Your email address');
  });

  // The server takes only ASCII addresses (docs/specs/auth.md section 3.3).
  test('a Telugu address has lang="te" and is refused', async ({ page }) => {
    await signIn(page, false);
    await answer(page, 'email', 422, { error: 'invalid_email' });
    await page.getByRole('link', { name: /^You/ }).click();
    await page.getByRole('link', { name: 'Settings' }).click();
    await page.getByRole('link', { name: 'Add or change email' }).click();
    await fill(page, 'రవి@example.test');
    await expect(address(page)).toHaveAttribute('lang', 'te');
    await submit(page).click();
    await expect(summary(page)).toContainText('Only English letters, numbers and symbols work.');
    await expect(address(page)).toHaveAttribute('lang', 'te');
  });

  test('says what to do for each refusal', async ({ page }) => {
    await signIn(page, false);
    await page.goto('/email');
    await submit(page).click();
    await expect(summary(page)).toContainText('Check 2 fields.');
    await expect(summary(page)).toBeFocused();
    await fill(page);

    for (const [status, error, words] of [
      [422, 'invalid_email', 'Check the email address.'],
      [403, 'step_up_failed', 'That password is not correct.'],
      [429, 'rate_limited', 'Too many tries. Wait 2 minutes, then try again.'],
      [503, 'email_unavailable', 'We cannot send email now. Try again later.'],
      [503, 'busy', 'The server is busy.'],
    ] as const) {
      await page.unroute('**/api/v1/auth/email');
      await answer(page, 'email', status, { error }, { 'Retry-After': '90' });
      await submit(page).click();
      await expect(summary(page)).toContainText(words);
      await expect(h1(page)).toHaveText('Your email address');
    }
  });

  test('asks for a new sign-in after the session ended, and comes back', async ({ page }) => {
    await signIn(page, false);
    await page.getByRole('link', { name: /^You/ }).click();
    await page.getByRole('link', { name: 'Settings' }).click();
    await page.getByRole('link', { name: 'Add or change email' }).click();
    await answer(page, 'email', 401, { error: 'unauthenticated' });
    await page.unroute('**/api/v1/auth/session');
    await answer(page, 'session', 401, { error: 'unauthenticated' });
    await fill(page);
    await submit(page).click();

    await expect(h1(page)).toHaveText('Sign in');
    await expect(page.getByText('Your session ended. Sign in again to continue.')).toBeFocused();
    await page.getByLabel('Password', { exact: true }).fill(PASSWORD);
    await page.getByRole('button', { name: 'Sign in' }).click();
    await expect(h1(page)).toHaveText('Your email address');
    await expect(page).toHaveURL('/email');
    await expect(address(page)).toHaveValue(ADDRESS);
    await expect(password(page)).toHaveValue('');
  });

  test('works with the keyboard alone', async ({ page, browserName }) => {
    // Firefox does not put links in the tab order on every platform.
    test.skip(browserName === 'firefox', 'the tab order of links differs');
    await signIn(page, false);
    await accept(page);
    await page.goto('/email');
    await expect(h1(page)).toHaveText('Your email address');
    await h1(page).focus();
    await tabTo(page, 'Email address');
    await page.keyboard.type(ADDRESS);
    await tabTo(page, 'Current password');
    await page.keyboard.type(PASSWORD);
    await tabTo(page, 'Show password');
    await tabTo(page, 'Send verification link');
    await page.keyboard.press('Enter');
    await expect(page.getByText('We sent an email to')).toBeFocused();
    await tabTo(page, 'Send again or change the address');
    await tabTo(page, 'Back to the app');
    await page.keyboard.press('Enter');
    await expectHome(page);
  });

  test('says when there is no network', async ({ page, context }) => {
    await signIn(page, false);
    await page.goto('/email');
    await expect(submit(page)).toBeVisible();
    await context.setOffline(true);
    await expect(
      page.getByRole('status').filter({
        hasText: 'You are offline. Connect to the internet to add or change your email address.',
      }),
    ).toBeVisible();
  });

  test('a person who is not signed in gets the sign-in page', async ({ page }) => {
    await page.goto('/email');
    await expect(h1(page)).toHaveText('Sign in');
    await expect(page).toHaveURL('/');
  });
});

test.describe('the verification link', () => {
  test.use({ storageState: SIGNED_OUT });

  test('loses its token before the token is sent', async ({ page }) => {
    // The address at the moment of the call. A read in the route handler comes too late.
    await page.addInitScript(() => {
      const send = window.fetch;
      window.fetch = (input, init) => {
        const url = input instanceof Request ? input.url : String(input);
        if (url.endsWith('/email/verify')) document.documentElement.dataset.sentAt = location.href;
        return send(input, init);
      };
    });
    let body: unknown;
    let referrer: string | undefined = 'not sent';
    await page.route('**/api/v1/auth/email/verify', async (route) => {
      body = route.request().postDataJSON();
      referrer = (await route.request().allHeaders())['referer'];
      await route.fulfill({ status: 204 });
    });
    await page.goto('/verify-email#token=abc-DEF_123');
    await expect(verified(page)).toBeFocused();
    await expect(page.locator('html')).toHaveAttribute('data-sent-at', /\/verify-email$/);
    expect(body).toEqual({ token: 'abc-DEF_123' });
    expect(referrer).toBeUndefined();
    await expect(page).toHaveURL('/verify-email');
    await expect(page).toHaveTitle('Verify your email address - Other Tongue');
    await expectNoViolations(page);
    await page.getByRole('link', { name: 'Back to sign in' }).click();
    await expect(h1(page)).toHaveText('Sign in');
    expect(page.url()).not.toContain('token');
  });

  test('is not sent again when the learner comes back to the page', async ({ page }) => {
    let sent = 0;
    await page.route('**/api/v1/auth/email/verify', (route) => {
      sent += 1;
      return route.fulfill({ status: 204 });
    });
    await page.goto('/verify-email#token=abc');
    await expect(verified(page)).toBeVisible();
    await page.getByRole('link', { name: 'Back to sign in' }).click();
    await expect(h1(page)).toHaveText('Sign in');
    await page.goBack();
    await expect(verified(page)).toBeVisible();
    expect(sent).toBe(1);
  });

  test('that does not work says what to do', async ({ page }) => {
    await answer(page, 'email/verify', 400, { error: 'invalid_token' });
    await page.goto('/verify-email#token=old');
    await expect(summary(page)).toBeFocused();
    await expect(badLink(page)).toBeVisible();
    await expect(page.getByText('sign in and add the address again in Settings')).toBeVisible();
    await expect(page.getByRole('button', { name: 'Try again' })).toHaveCount(0);
    await expect(page.getByRole('link', { name: 'Get a new link' })).toHaveCount(0);
    await expectNoViolations(page);
  });

  // The token is in memory only, so a reload would lose it: the page offers none.
  test('that cannot load its page asks to open the link again', async ({ page }) => {
    await page.route('**/assets/VerifyEmail-*.js', (route) => route.abort());
    await page.goto('/verify-email#token=abc');
    await expect(h1(page)).toHaveText('We could not load this page.');
    await expect(h1(page)).toBeFocused();
    await expect(page).toHaveTitle('We could not load this page - Other Tongue');
    await expect(page.getByRole('alert')).toHaveText(
      'Connect to the internet, then open the link in the email again.',
    );
    await expect(page.getByRole('button', { name: 'Try again' })).toHaveCount(0);
    await expectNoViolations(page);
    await page.getByRole('button', { name: 'Back to the path' }).click();
    await expect(h1(page)).toHaveText('Sign in');
  });

  test('that could not load its page works when it is opened again', async ({ page }) => {
    await page.route('**/assets/VerifyEmail-*.js', (route) => route.abort());
    await page.goto('/verify-email#token=abc');
    await expect(h1(page)).toHaveText('We could not load this page.');
    await page.unroute('**/assets/VerifyEmail-*.js');
    await verifies(page);
    // The link opened again in the same tab changes only the fragment.
    await page.evaluate(() => (location.hash = 'token=abc'));
    await expect(verified(page)).toBeVisible();
    await expect(page).toHaveURL('/verify-email');
  });

  test('that the address does not have asks for the link', async ({ page }) => {
    await page.goto('/verify-email');
    await expect(page.getByText('There is nothing to verify')).toBeVisible();
    await expectNoViolations(page);
  });

  test('can be tried again after a failure', async ({ page }) => {
    await answer(page, 'email/verify', 500, { error: 'internal' });
    await page.goto('/verify-email#token=abc');
    await expect(summary(page)).toBeFocused();
    await expect(summary(page)).toContainText('Something went wrong.');
    await expectNoViolations(page);
    await page.unroute('**/api/v1/auth/email/verify');
    await verifies(page);
    await page.getByRole('button', { name: 'Try again' }).click();
    await expect(verified(page)).toBeFocused();
  });

  test('waits for the network, then sends the token', async ({ page, context }) => {
    let online = false;
    await page.route('**/api/v1/auth/email/verify', (route) =>
      online ? route.fulfill({ status: 204 }) : route.abort('internetdisconnected'),
    );
    await page.goto('/verify-email');
    await expect(page.getByText('There is nothing to verify')).toBeVisible();
    await context.setOffline(true);
    // A new fragment in the same tab, which needs no network.
    await page.evaluate(() => (location.hash = 'token=abc'));
    await expect(
      page.getByText('You are offline. Connect to the internet to verify your email address.'),
    ).toBeVisible();
    await expect(page).toHaveURL('/verify-email');
    online = true;
    await context.setOffline(false);
    // The focus was on the box that goes away, so the answer takes it.
    await expect(verified(page)).toBeFocused();
  });

  test('that the network sends later does not take the focus', async ({ page, context }) => {
    let online = false;
    await page.route('**/api/v1/auth/email/verify', (route) =>
      online ? route.fulfill({ status: 204 }) : route.abort('internetdisconnected'),
    );
    await page.goto('/verify-email');
    await expect(page.getByText('There is nothing to verify')).toBeVisible();
    await context.setOffline(true);
    await page.evaluate(() => (location.hash = 'token=abc'));
    await expect(summary(page)).toBeFocused();
    const back = page.getByRole('link', { name: 'Back to sign in' });
    await back.focus();
    online = true;
    await context.setOffline(false);
    await expect(verified(page)).toBeVisible();
    await expect(
      page.getByRole('status').filter({ hasText: 'Done. The address is verified.' }),
    ).toHaveCount(1);
    await expect(back).toBeFocused();
  });

  test('a signed-in person is offered a new link', async ({ page }) => {
    await signIn(page, false);
    await answer(page, 'email/verify', 400, { error: 'invalid_token' });
    await page.goto('/verify-email#token=old');
    await expect(badLink(page)).toBeVisible();
    await page.getByRole('link', { name: 'Get a new link' }).click();
    await expect(h1(page)).toHaveText('Your email address');
  });

  test('that another tab opens ends the deletion notice', async ({ page, context }) => {
    await signIn(page, true);
    // The notice comes with the lessons, and their install can take long on a loaded machine.
    await expect(page.getByText(NOTICE)).toBeVisible({ timeout: 30_000 });
    await page.unroute('**/api/v1/auth/session');
    await answer(page, 'session', 200, SESSION);
    const other = await context.newPage();
    await answer(other, 'session', 200, SESSION);
    await verifies(other);
    await other.goto('/verify-email#token=abc');
    await expect(verified(other)).toBeVisible();
    await expect(page.getByText(NOTICE)).toHaveCount(0);
  });
});

test.describe('the screens', () => {
  for (const colorScheme of ['light', 'dark'] as const) {
    test(`have no axe violations in the ${colorScheme} theme`, async ({ page }) => {
      await page.emulateMedia({ colorScheme });
      await serveCourse(page);
      await answer(page, 'session', 200, SESSION);
      await page.goto('/email');
      await expect(h1(page)).toHaveText('Your email address');
      await expectNoViolations(page);
      await submit(page).click();
      await expect(summary(page)).toBeVisible();
      await expectNoViolations(page);
    });
  }

  test('fit 320 px with 200% text', async ({ page }) => {
    await page.setViewportSize({ width: 320, height: 640 });
    const scrollWidth = () => page.evaluate(() => document.documentElement.scrollWidth);
    const large = () => page.addStyleTag({ content: ':root { font-size: 200%; }' });
    await serveCourse(page);
    await answer(page, 'session', 200, SESSION);
    await accept(page);
    await page.goto('/email');
    await large();
    await submit(page).click();
    await expect(summary(page)).toBeVisible();
    expect(await scrollWidth()).toBe(320);
    await fill(page, 'a-rather-long-address-of-a-learner@subdomain.example.test');
    await submit(page).click();
    await expect(page.getByText('We sent an email to')).toBeVisible();
    expect(await scrollWidth()).toBe(320);

    await answer(page, 'email/verify', 400, { error: 'invalid_token' });
    await page.goto('/verify-email#token=abc');
    await expect(badLink(page)).toBeVisible();
    await large();
    expect(await scrollWidth()).toBe(320);
  });
});
