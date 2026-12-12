// The sign-in, sign-up and sign-out screens (design/OtherTongue-uei.42), with a pretend API.
// The flows against the real API are in api/auth.spec.ts.
import AxeBuilder from '@axe-core/playwright';
import { expect, test, type Page } from '@playwright/test';
import { addEvents, h1, openHome, serveCourse } from './lib/course';
import { E2E_USER, SIGNED_OUT } from './lib/signed-in';

const TAGS = ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa'];

async function expectNoViolations(page: Page) {
  const results = await new AxeBuilder({ page }).withTags(TAGS).analyze();
  const violations = results.violations.flatMap((v) =>
    v.nodes.map((node) => `${v.id}: ${node.target.join(' ')} (${v.helpUrl})`),
  );
  expect(violations).toEqual([]);
}

const SESSION = {
  user_id: E2E_USER.userId,
  username: E2E_USER.username,
  roles: ['student'],
  deletion_notice: false,
};

/** Answers one auth route. `page.route` sees no request of a service worker. */
const answer = (page: Page, path: string, status: number, body: unknown, headers = {}) =>
  page.route(`**/api/v1/auth/${path}`, (route) => route.fulfill({ status, json: body, headers }));

const summary = (page: Page) => page.locator('.error-summary');
const signInButton = (page: Page) => page.getByRole('button', { name: 'Sign in' });

async function fillSignIn(page: Page, username = E2E_USER.username) {
  await page.getByLabel('Username').fill(username);
  await page.getByLabel('Password', { exact: true }).fill('correct horse battery');
}

/** Where the focus is after the next Tab press. */
async function tabTo(page: Page, name: string) {
  await page.keyboard.press('Tab');
  await expect(page.locator(':focus'), name).toHaveAccessibleName(name);
}

test.describe('with nobody signed in', () => {
  test.use({ storageState: SIGNED_OUT, serviceWorkers: 'block' });

  test('a lesson address shows sign-in first, then the lesson', async ({ page }) => {
    await serveCourse(page);
    await answer(page, 'login', 200, SESSION);
    await page.goto('/lesson/te-lesson-1');
    await expect(h1(page)).toHaveText('Sign in');
    await expect(page).toHaveTitle('Sign in - Other Tongue');
    await expect(page.getByRole('link', { name: 'Settings' })).toHaveCount(0);

    await fillSignIn(page);
    await signInButton(page).click();
    await expect(page).toHaveURL('/lesson/te-lesson-1');
    await expect(h1(page)).not.toHaveText('Sign in');
  });

  test('a password manager can fill the forms', async ({ page }) => {
    await page.goto('/sign-in');
    await expect(h1(page)).toHaveText('Sign in');
    const fields = () =>
      page
        .locator('form input:not([type=checkbox])')
        .evaluateAll((inputs) =>
          inputs.map((i) => `${i.getAttribute('name')} ${i.getAttribute('autocomplete')}`),
        );
    expect(await fields()).toEqual(['username username', 'password current-password']);
    await expect(page.locator('form')).toHaveAttribute('method', 'post');

    await page.getByRole('link', { name: 'Create an account' }).click();
    await expect(h1(page)).toBeFocused();
    expect(await fields()).toEqual([
      'invite_code off',
      'username username',
      'password new-password',
      'email email',
    ]);
  });

  test('Telugu text has lang="te"', async ({ page }) => {
    await page.goto('/sign-in');
    await expect(page.getByText('నమస్కారం')).toHaveAttribute('lang', 'te');
    const username = page.getByLabel('Username');
    await username.fill('రవి');
    await expect(username).toHaveAttribute('lang', 'te');
    await username.fill('ravi');
    await expect(username).not.toHaveAttribute('lang');
  });

  test('the keyboard alone signs in', async ({ page }) => {
    await serveCourse(page);
    await answer(page, 'login', 200, SESSION);
    await page.goto('/');
    await expect(h1(page)).toHaveText('Sign in');
    await tabTo(page, 'Username');
    await page.keyboard.type('Asha');
    await tabTo(page, 'Password');
    await page.keyboard.type('correct horse battery');
    await tabTo(page, 'Show password');
    await page.keyboard.press('Space');
    await expect(page.getByLabel('Password', { exact: true })).toHaveAttribute('type', 'text');
    await tabTo(page, 'Sign in');
    await page.keyboard.press('Enter');
    await expect(h1(page)).toHaveText('Welcome');
    await expect(h1(page)).toBeFocused();
  });

  test('a failed submit moves the focus to the summary, which leads to the field', async ({
    page,
  }) => {
    await answer(page, 'signup', 409, { error: 'username_taken' });
    await page.goto('/sign-up');
    const submit = page.getByRole('button', { name: 'Create account' });

    await submit.click();
    await expect(summary(page)).toBeFocused();
    await expect(summary(page)).toContainText('Check 1 field. Enter your invite code.');

    await page.getByLabel('Invite code').fill('ABCD');
    await page.getByLabel('Username').fill('Asha');
    await page.getByLabel('Password', { exact: true }).fill('correct horse battery');
    await submit.click();
    await expect(summary(page)).toContainText('That username is taken. Choose another.');
    const username = page.getByLabel('Username');
    await expect(username).toHaveAttribute('aria-invalid', 'true');
    await expect(username).toHaveAccessibleDescription(/all from one alphabet.*is taken/);
    await summary(page).getByRole('link').click();
    await expect(username).toBeFocused();
    await expect(page).toHaveURL('/sign-up');
  });

  for (const [name, status, body, text] of [
    ['a wrong password', 401, { error: 'invalid_credentials' }, 'Check both and try again.'],
    ['a rate limit', 429, { error: 'rate_limited' }, 'Too many tries. Wait 2 minutes'],
    ['a busy server', 503, { error: 'busy' }, 'The server is busy.'],
    ['an old build', 400, { error: 'update_required' }, 'Update needed.'],
  ] as const) {
    test(`sign-in says what to do after ${name}`, async ({ page }) => {
      await answer(page, 'login', status, body, { 'Retry-After': '90' });
      await page.goto('/sign-in');
      await fillSignIn(page);
      await signInButton(page).click();
      await expect(summary(page)).toContainText(text);
      await expect(summary(page)).toBeFocused();
      await expect(h1(page)).toHaveText('Sign in');
    });
  }

  test('with no network, sign-in says so', async ({ page, context }) => {
    await page.goto('/sign-in');
    await expect(h1(page)).toHaveText('Sign in');
    await context.setOffline(true);
    const offline = 'You are offline. Connect to the internet to sign in.';
    await expect(page.getByRole('status').filter({ hasText: offline })).toBeVisible();
    await fillSignIn(page);
    await signInButton(page).click();
    await expect(summary(page)).toContainText(offline);
  });

  for (const colorScheme of ['light', 'dark'] as const) {
    test(`the forms have no axe violations in the ${colorScheme} theme`, async ({ page }) => {
      await page.emulateMedia({ colorScheme });
      for (const path of ['/sign-in', '/sign-up']) {
        await page.goto(path);
        await expect(h1(page)).toBeVisible();
        await expectNoViolations(page);
        // With an error.
        await page.locator('form button').click();
        await expect(summary(page)).toBeVisible();
        await expectNoViolations(page);
      }
    });
  }

  test('the forms fit 320 px with 200% text', async ({ page }) => {
    await page.setViewportSize({ width: 320, height: 640 });
    for (const path of ['/sign-in', '/sign-up']) {
      await page.goto(path);
      await page.addStyleTag({ content: ':root { font-size: 200%; }' });
      await page.locator('form button').click();
      await expect(summary(page)).toBeVisible();
      expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(320);
    }
  });
});

test.describe('sign-out', () => {
  const signOut = (page: Page) => page.getByRole('button', { name: 'Sign out', exact: true });
  const dialog = (page: Page) => page.getByRole('dialog');
  const events = [{ type: 'lesson.started', payload: { lessonId: 'te-lesson-1' } }];

  async function openSettings(page: Page) {
    await page.getByRole('link', { name: 'Settings' }).click();
    await expect(h1(page)).toHaveText('Settings');
    await expect(h1(page)).toBeFocused();
  }

  test('asks before it deletes unsynced events, and "Cancel" keeps them', async ({ page }) => {
    await openHome(page);
    await addEvents(page, events);
    await openSettings(page);
    await expect(page.getByText(`Signed in as ${E2E_USER.username}`)).toBeVisible();

    // With the keyboard only.
    await signOut(page).focus();
    await page.keyboard.press('Enter');
    await expect(dialog(page)).toHaveAccessibleName('Sign out and lose 1 change?');
    await expect(dialog(page).getByRole('button', { name: 'Cancel' })).toBeFocused();
    await page.keyboard.press('Escape');
    await expect(dialog(page)).toHaveCount(0);
    await expect(signOut(page)).toBeFocused();
    expect(await page.evaluate(async () => (await window.otEventLog!.events()).length)).toBe(1);
  });

  test('the keyboard alone confirms the loss', async ({ page }) => {
    await openHome(page);
    await addEvents(page, events);
    await openSettings(page);
    await signOut(page).focus();
    await page.keyboard.press('Enter');
    await expect(dialog(page).getByRole('button', { name: 'Cancel' })).toBeFocused();
    await tabTo(page, 'Sign out and lose it');
    await page.keyboard.press('Enter');
    await expect(h1(page)).toHaveText('Sign in');
    await expect(h1(page)).toBeFocused();
  });

  test('does not ask with nothing to lose', async ({ page }) => {
    await openHome(page);
    await openSettings(page);
    await signOut(page).click();
    await expect(h1(page)).toHaveText('Sign in');
    await expect(dialog(page)).toHaveCount(0);
  });

  test('a Telugu username has lang="te"', async ({ page }) => {
    await openHome(page);
    await page.evaluate(async (userId) => {
      const open = indexedDB.open(`ot-user-${userId}`);
      await new Promise((resolve) => (open.onsuccess = resolve));
      const write = open.result.transaction('kv', 'readwrite');
      write.objectStore('kv').put({ key: 'username', value: 'రవి' });
      await new Promise((resolve) => (write.oncomplete = resolve));
      open.result.close();
    }, E2E_USER.userId);
    await page.reload();
    await openSettings(page);
    await expect(page.getByText('రవి')).toHaveAttribute('lang', 'te');
  });

  for (const colorScheme of ['light', 'dark'] as const) {
    test(`Settings has no axe violations in the ${colorScheme} theme`, async ({ page }) => {
      await page.emulateMedia({ colorScheme });
      await openHome(page);
      await addEvents(page, events);
      await openSettings(page);
      await expectNoViolations(page);
      await signOut(page).click();
      await expect(dialog(page)).toBeVisible();
      await expectNoViolations(page);
    });
  }
});
