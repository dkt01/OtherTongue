// The sign-in, sign-up and sign-out screens (design/OtherTongue-uei.42), with a pretend API.
// The flows against the real API are in api/auth.spec.ts.
import { expect, test, type Page } from '@playwright/test';
import { answer, expectNoViolations, SESSION, summary, tabTo } from './lib/account';
import { addEvents, h1, openHome, serveCourse } from './lib/course';
import { E2E_USER, SIGNED_OUT } from './lib/signed-in';

const signInButton = (page: Page) => page.getByRole('button', { name: 'Sign in' });

/**
 * Waits for the sync state on Settings. It loads after the page and is above "Sign out", so it
 * moves the button down. A click during that move is lost (bead OtherTongue-bgpc).
 */
const syncShown = (page: Page) => expect(page.locator('.syncpanel')).toBeVisible();

async function fillSignIn(page: Page, username = E2E_USER.username) {
  await page.getByLabel('Username').fill(username);
  await page.getByLabel('Password', { exact: true }).fill('correct horse battery');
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

  test('a first visit makes no database, and requests the pack when the learner starts', async ({
    page,
  }) => {
    const packRequests: string[] = [];
    page.on('request', (request) => {
      if (request.url().includes('/packs/')) packRequests.push(request.url());
    });
    await serveCourse(page);
    await page.goto('/');
    await expect(h1(page)).toHaveText('Sign in');
    await page.waitForLoadState('networkidle');
    expect(await page.evaluate(async () => (await indexedDB.databases()).length)).toBe(0);
    expect(packRequests).toEqual([]);

    await page.getByLabel('Username').fill(E2E_USER.username);
    await expect.poll(() => packRequests.length).toBeGreaterThan(0);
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

  test('the deletion notice comes after the page heading', async ({ page }) => {
    await serveCourse(page);
    await answer(page, 'login', 200, { ...SESSION, deletion_notice: true });
    await page.goto('/');
    await fillSignIn(page);
    await signInButton(page).click();
    const notice = page.getByText('Your account has no verified email address.');
    // The notice comes with the lessons, and their install can take long on a loaded machine.
    await expect(notice).toBeVisible({ timeout: 30_000 });
    // One evaluate call reads both elements from the same page state.
    const after = await page.evaluate(
      () =>
        !!(
          document
            .querySelector('h1')!
            .compareDocumentPosition(document.querySelector('.notice')!) &
          Node.DOCUMENT_POSITION_FOLLOWING
        ),
    );
    expect(after).toBe(true);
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
    await expect(h1(page)).toHaveText('Learn');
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
    await expect(summary(page)).toHaveAccessibleName('There is a problem');
    // All the empty fields at once.
    await expect(summary(page)).toContainText(
      /Check 3 fields\. Enter your invite code\.\s*Enter a username\.\s*Enter a password\./,
    );
    for (const name of ['Invite code', 'Username', 'Password']) {
      const field = page.getByLabel(name, { exact: true });
      await expect(field).toHaveAttribute('required');
      await expect(field).toHaveAttribute('aria-invalid', 'true');
    }

    await page.getByLabel('Invite code').fill('ABCD');
    await page.getByLabel('Username').fill('Asha');
    await page.getByLabel('Password', { exact: true }).fill('correct horse battery');
    await submit.click();
    await expect(summary(page)).toContainText('Check 1 field. That username is taken.');
    const username = page.getByLabel('Username');
    await expect(username).toHaveAttribute('aria-invalid', 'true');
    await expect(username).toHaveAccessibleDescription(/all from one alphabet.*is taken/);
    await summary(page)
      .getByRole('link', { name: /is taken/ })
      .click();
    await expect(username).toBeFocused();
    await expect(page).toHaveURL('/sign-up');
  });

  // ADR-0004 section 9: the account can be there, made by a sign-up whose answer got lost.
  test('a taken username offers a sign-in with that name', async ({ page }) => {
    await answer(page, 'signup', 409, { error: 'username_taken' });
    await page.goto('/sign-up');
    await page.getByLabel('Invite code').fill('ABCD');
    await page.getByLabel('Username').fill('రవి');
    await page.getByLabel('Password', { exact: true }).fill('correct horse battery');
    await page.getByRole('button', { name: 'Create account' }).click();
    await expect(summary(page)).toContainText('If you just made this account, sign in.');

    const offer = summary(page).getByRole('link', { name: 'Sign in as రవి' });
    await expect(offer.locator('span')).toHaveAttribute('lang', 'te');
    await offer.click();
    await expect(page).toHaveURL('/sign-in');
    await expect(h1(page)).toBeFocused();
    await expect(page.getByLabel('Username')).toHaveValue('రవి');
  });

  test('a Telugu username in a field has the Telugu size', async ({ page }) => {
    await page.goto('/sign-in');
    const username = page.getByLabel('Username');
    await username.fill('రవి');
    await expect(username).toHaveCSS('font-size', '22px');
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
    const box = page.getByRole('status').filter({ hasText: offline });
    await expect(box).toBeVisible();
    await fillSignIn(page);
    await signInButton(page).click();
    // The words show once: the box takes the focus in place of an error summary.
    await expect(box).toBeFocused();
    await expect(page.getByText(offline)).toHaveCount(1);
  });

  test('the button and the status say that a request runs', async ({ page }) => {
    let release = () => {};
    const held = new Promise<void>((resolve) => (release = resolve));
    await page.route('**/api/v1/auth/login', async (route) => {
      await held;
      await route.fulfill({ status: 503, json: { error: 'busy' } });
    });
    await page.goto('/sign-in');
    await fillSignIn(page);
    await signInButton(page).click();
    const button = page.locator('form button');
    await expect(button).toHaveText('Signing in…');
    await expect(button).toHaveAttribute('aria-disabled', 'true');
    await expect(button).toBeFocused();
    await expect(page.getByRole('status').filter({ hasText: 'Signing in…' })).toHaveCount(1);
    release();
    await expect(button).toHaveText('Sign in');
  });

  test('forced colors keep the mark of a field with an error', async ({ page, browserName }) => {
    test.skip(browserName !== 'chromium', 'Playwright emulates forced colors in Chromium only');
    await page.emulateMedia({ forcedColors: 'active' });
    await page.goto('/sign-up');
    await page.getByRole('button', { name: 'Create account' }).click();
    await expect(page.getByLabel('Invite code')).toHaveCSS('border-top-width', '3px');
    await expect(page.getByLabel('Email (optional)')).toHaveCSS('border-top-width', '2px');
    await expect(summary(page)).toHaveCSS('border-top-width', '2px');
    await expectNoViolations(page);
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

test.describe('Settings', () => {
  // So that `page.route` sees the session request.
  test.use({ serviceWorkers: 'block' });

  const scrollWidth = (page: Page) => page.evaluate(() => document.documentElement.scrollWidth);

  test('fits 320 px with 200% text, and the dialog starts at its warning', async ({ page }) => {
    await page.setViewportSize({ width: 320, height: 640 });
    // With the "Sign in again to sync" panel too.
    await answer(page, 'session', 401, { error: 'unauthenticated' });
    await openHome(page);
    await addEvents(page, [{ type: 'lesson.started', payload: { lessonId: 'te-lesson-1' } }]);
    await page.goto('/settings');
    // The count arrives after the first words of this panel, and can add a line.
    await expect(page.getByText('1 change is saved on this device.')).toBeVisible();
    await page.addStyleTag({ content: ':root { font-size: 200%; }' });
    expect(await scrollWidth(page)).toBe(320);

    await page.getByRole('button', { name: 'Sign out', exact: true }).click();
    const dialog = page.getByRole('dialog');
    await expect(dialog.getByRole('button', { name: 'Cancel' })).toBeFocused();
    await expect(dialog.getByRole('heading')).toBeInViewport();
    await expect(dialog.getByRole('button', { name: 'Cancel' })).toBeInViewport();
    expect(await scrollWidth(page)).toBe(320);
  });

  test('after a direct load, a sign-out moves the focus to the sign-in page', async ({ page }) => {
    await openHome(page);
    await page.goto('/settings');
    await expect(h1(page)).toHaveText('Settings');
    await syncShown(page);
    await page.getByRole('button', { name: 'Sign out', exact: true }).click();
    await expect(h1(page)).toHaveText('Sign in');
    await expect(h1(page)).toBeFocused();
  });

  test('a sign-out that fails leaves the focus on "Sign out"', async ({ page }) => {
    await openHome(page);
    await page.goto('/settings');
    await expect(h1(page)).toHaveText('Settings');
    await addEvents(page, [{ type: 'lesson.started', payload: { lessonId: 'te-lesson-1' } }]);
    await syncShown(page);
    // The device cannot save the sign-out.
    await page.evaluate(() => {
      const put = IDBObjectStore.prototype.put;
      IDBObjectStore.prototype.put = function (...args: Parameters<typeof put>) {
        if (this.name === 'device') throw new DOMException('full', 'QuotaExceededError');
        return put.apply(this, args);
      };
    });
    const button = page.getByRole('button', { name: 'Sign out', exact: true });
    await button.click();
    await page.getByRole('dialog').getByRole('button', { name: 'Sign out and lose it' }).click();
    await expect(page.getByRole('alert')).toHaveText('We could not sign you out. Try again.');
    await expect(button).toBeFocused();
  });

  test('a change of the layout keeps the focus on a tab', async ({ page }) => {
    await page.setViewportSize({ width: 360, height: 740 });
    await openHome(page);
    await page.goto('/settings');
    // The frame of the loading state goes away when the page arrives, with a focus in it.
    await expect(h1(page)).toHaveText('Settings');
    const script = page.getByRole('link', { name: 'Script' });
    await script.focus();
    await page.setViewportSize({ width: 1280, height: 800 });
    await expect(script).toBeFocused();
    await page.setViewportSize({ width: 360, height: 740 });
    await expect(script).toBeFocused();
  });
});

test.describe('sign-out', () => {
  const signOut = (page: Page) => page.getByRole('button', { name: 'Sign out', exact: true });
  const dialog = (page: Page) => page.getByRole('dialog');
  const events = [{ type: 'lesson.started', payload: { lessonId: 'te-lesson-1' } }];

  async function openSettings(page: Page) {
    await page.getByRole('link', { name: /^You/ }).click();
    await page.getByRole('link', { name: 'Settings' }).click();
    await expect(h1(page)).toHaveText('Settings');
    await expect(h1(page)).toBeFocused();
    await syncShown(page);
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

  // The e2e build takes the pretend user from localStorage (e2e/lib/signed-in.ts). It must sign
  // that user in one time only.
  test('a reload after it stays signed out', async ({ page }) => {
    await openHome(page);
    await openSettings(page);
    await signOut(page).click();
    await expect(h1(page)).toHaveText('Sign in');
    await page.reload();
    await expect(h1(page)).toHaveText('Sign in');
  });

  // The same for a user that the test writes again at each load (signInDevice, real-api.ts).
  test('a reload stays signed out when each load writes the pretend user', async ({
    context,
    page,
  }) => {
    await context.addInitScript(
      (value) => localStorage.setItem('otE2eUser', value),
      JSON.stringify(E2E_USER),
    );
    await openHome(page);
    await openSettings(page);
    await signOut(page).click();
    await expect(h1(page)).toHaveText('Sign in');
    await page.reload();
    await expect(h1(page)).toHaveText('Sign in');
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
    test(`Settings has no axe violations in the ${colorScheme} theme`, async ({
      page,
      browserName,
    }) => {
      // A fault of the test browser: the page crashes when a dialog opens after an axe scan.
      test.skip(browserName === 'firefox', 'Firefox crashes after an axe scan');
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
