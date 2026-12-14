// The Alpha 1 privacy note and the link to it on the sign-up screen (bead OtherTongue-6l7.162.3).
import { expect, test, type Page } from '@playwright/test';
import { answer, expectNoViolations, tabTo } from './lib/account';
import { h1, openHome } from './lib/course';
import { waitForServiceWorker } from './lib/service-worker';
import { SIGNED_OUT } from './lib/signed-in';

const TITLE = 'Your data in Alpha 1';
const link = (page: Page) =>
  page.getByRole('link', { name: 'How we keep your data (privacy note)' });
const back = (page: Page, name = 'Back to create account') =>
  page.getByRole('link', { name }).first();

const DRAFT = [
  ['Invite code', 'ABCD'],
  ['Username', 'రవి'],
  ['Password', 'correct horse battery'],
  ['Email (optional)', 'ravi@example.org'],
] as const;
const field = (page: Page, name: string) => page.getByLabel(name, { exact: true });

async function fill(page: Page) {
  for (const [name, value] of DRAFT) await field(page, name).fill(value);
}

async function expectDraft(page: Page) {
  await expect(h1(page)).toHaveText('Create your account');
  for (const [name, value] of DRAFT) await expect(field(page, name)).toHaveValue(value);
}

async function expectEmpty(page: Page) {
  await expect(h1(page)).toHaveText('Create your account');
  for (const [name] of DRAFT) await expect(field(page, name)).toHaveValue('');
}

test.describe('with nobody signed in', () => {
  test.use({ storageState: SIGNED_OUT, serviceWorkers: 'block' });

  test('sign-up links the note before the button, and the link opens it', async ({ page }) => {
    await page.goto('/sign-up');
    await expect(link(page)).toHaveAttribute('href', '/privacy');
    const beforeButton = await link(page).evaluate(
      (a) =>
        !!(
          a.compareDocumentPosition(a.closest('form')!.querySelector('button[type=submit]')!) &
          Node.DOCUMENT_POSITION_FOLLOWING
        ),
    );
    expect(beforeButton).toBe(true);

    await link(page).click();
    await expect(page).toHaveURL('/privacy');
    await expect(h1(page)).toHaveText(TITLE);
    await expect(h1(page)).toBeFocused();
    await expect(h1(page)).toBeInViewport();
    await expect(page).toHaveTitle(`${TITLE} - Other Tongue`);
    await expect(page.getByRole('heading', { level: 2 }).first()).toHaveText('In short');
    await expect(page.getByText('your user name', { exact: true })).toBeVisible();
    await expect(page.getByText('The contact address is not available now.')).toBeVisible();
    await expectNoViolations(page);
  });

  test('what the learner typed is still there after the note', async ({ page }) => {
    await page.goto('/sign-up');
    await fill(page);

    // With the link on the page.
    await link(page).click();
    await back(page).click();
    await expect(page).toHaveURL('/sign-up');
    await expectDraft(page);
    await expect(h1(page)).toBeFocused();

    // With the Back and Forward buttons of the browser.
    await link(page).click();
    await expect(h1(page)).toHaveText(TITLE);
    await page.goBack();
    await expectDraft(page);
    await page.goForward();
    await expect(h1(page)).toHaveText(TITLE);
    await page.goBack();
    await expectDraft(page);

    // Not in any storage of the browser.
    const stored = await page.evaluate(() =>
      JSON.stringify([{ ...localStorage }, { ...sessionStorage }, history.state]),
    );
    expect(stored).not.toContain('horse');
  });

  test('another account form clears what the learner typed', async ({ page }) => {
    await page.goto('/sign-up');
    await fill(page);
    await page.getByRole('link', { name: 'Sign in' }).click();
    await expect(h1(page)).toHaveText('Sign in');
    await page.getByRole('link', { name: 'Create an account' }).click();
    await expectEmpty(page);
  });

  test('the address opens the note, with a way to sign in', async ({ page }) => {
    await page.goto('/privacy');
    await expect(h1(page)).toHaveText(TITLE);
    await back(page, 'Back to sign in').click();
    await expect(h1(page)).toHaveText('Sign in');
  });

  test('the keyboard alone reaches the link, opens the note and comes back', async ({ page }) => {
    await page.goto('/sign-up');
    await field(page, 'Email (optional)').focus();
    await tabTo(page, 'How we keep your data (privacy note)');
    await page.keyboard.press('Enter');
    await expect(h1(page)).toHaveText(TITLE);
    await expect(h1(page)).toBeFocused();
    // The link above the title.
    await page.keyboard.press('Shift+Tab');
    await expect(page.locator(':focus')).toHaveAccessibleName('Back to create account');
    await page.keyboard.press('Enter');
    await expect(h1(page)).toHaveText('Create your account');
  });

  for (const colorScheme of ['light', 'dark'] as const) {
    test(`fits 320 px with 200% text, with no violations (${colorScheme})`, async ({ page }) => {
      await page.emulateMedia({ colorScheme });
      await page.setViewportSize({ width: 320, height: 640 });
      for (const [path, title] of [
        ['/sign-up', 'Create your account'],
        ['/privacy', TITLE],
      ] as const) {
        await page.goto(path);
        await expect(h1(page)).toHaveText(title);
        await expectNoViolations(page);
        await page.addStyleTag({ content: ':root { font-size: 200%; }' });
        expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(320);
      }
    });
  }
});

test.describe('signed in', () => {
  // So that `page.route` sees the session request.
  test.use({ serviceWorkers: 'block' });

  test('a signed-in person can read the note, also after the session ended', async ({ page }) => {
    await openHome(page);
    await page.goto('/privacy');
    await expect(h1(page)).toHaveText(TITLE);
    await back(page, 'Back to the app').click();
    await expect(h1(page)).toHaveText('Welcome');

    await answer(page, 'session', 401, { error: 'unauthenticated' });
    await page.goto('/privacy');
    await expect(h1(page)).toHaveText(TITLE);
    await expect(back(page, 'Back to sign in')).toBeVisible();
  });
});

test.describe('offline', () => {
  test.use({ storageState: SIGNED_OUT });

  test('the note opens with no network, from the sign-up page and by its address', async ({
    page,
    context,
  }) => {
    await page.goto('/sign-up');
    await waitForServiceWorker(page);
    await context.setOffline(true);
    // The service worker has no API answers. A success would show that the network still works.
    const reaches = await page.evaluate(() =>
      fetch('/api/v1/health').then(
        () => true,
        () => false,
      ),
    );
    expect(reaches).toBe(false);

    await link(page).click();
    await expect(h1(page)).toHaveText(TITLE);
    await page.reload();
    await expect(h1(page)).toHaveText(TITLE);
  });
});
