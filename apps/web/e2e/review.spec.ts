// The guard and the first-visit notice of /review (docs/specs/review-portal.md section 8, rules 1
// to 3), with a pretend API. The service worker answers no API request, but `page.route` sees none
// of its requests, so most tests block it.
import { expect, test, type Page } from '@playwright/test';
import { answer, expectNoViolations, SESSION } from './lib/account';
import { openHome } from './lib/course';
import { E2E_USER, SIGNED_OUT } from './lib/signed-in';

const TERMS_VERSION = 'reviewer-terms-2026-12-11-1';
const CONTACT = 'reviews@example.net';

const queue = (accepted: boolean, contact: string | null = CONTACT) => ({
  terms: { current_version: TERMS_VERSION, accepted },
  contact_email: contact,
  assignments: [],
});

const h1 = (page: Page) => page.getByRole('heading', { level: 1 });
const agreeButton = (page: Page) => page.getByRole('button', { name: 'Agree and start' });
const box = (page: Page) => page.getByRole('checkbox', { name: /I am 18 or older/ });

/** The two review routes. A test changes the fields to change the next answers. */
async function reviewApi(page: Page, contact: string | null = CONTACT) {
  const api = {
    queue: { status: 200, body: queue(false, contact) as unknown },
    terms: 204,
    sent: [] as unknown[],
  };
  await page.route('**/api/v1/review/queue', (route) =>
    route.fulfill({ status: api.queue.status, json: api.queue.body }),
  );
  await page.route('**/api/v1/review/terms', (route) => {
    api.sent.push(route.request().postDataJSON());
    if (api.terms !== 204) return route.fulfill({ status: api.terms, json: { error: 'internal' } });
    api.queue.body = queue(true, contact);
    return route.fulfill({ status: 204 });
  });
  return api;
}

test.describe('the guard', () => {
  test.use({ serviceWorkers: 'block' });

  test.describe('with nobody signed in', () => {
    test.use({ storageState: SIGNED_OUT });

    test('shows the sign-in page, and comes back to /review', async ({ page }) => {
      await reviewApi(page);
      await answer(page, 'login', 200, SESSION);
      await page.goto('/review');
      await expect(h1(page)).toHaveText('Sign in');

      await page.getByLabel('Username').fill(E2E_USER.username);
      await page.getByLabel('Password', { exact: true }).fill('correct horse battery');
      await page.getByRole('button', { name: 'Sign in' }).click();
      await expect(h1(page)).toHaveText('Before you start');
      await expect(h1(page)).toBeFocused();
      await expect(page).toHaveURL('/review');
      await expect(page).toHaveTitle('Before you start - Other Tongue');
    });
  });

  test('asks for a new sign-in when the session ended', async ({ page }) => {
    const api = await reviewApi(page);
    api.queue = { status: 401, body: { error: 'unauthenticated' } };
    await answer(page, 'session', 401, { error: 'unauthenticated' });
    await answer(page, 'login', 200, SESSION);
    await page.goto('/review');
    await expect(h1(page)).toHaveText('Sign in');

    api.queue = { status: 200, body: queue(true) };
    await page.getByLabel('Password', { exact: true }).fill('correct horse battery');
    await page.getByRole('button', { name: 'Sign in' }).click();
    await expect(h1(page)).toHaveText('Review queue');
    await expect(page).toHaveURL('/review');
  });

  test('shows "not a reviewer" without the role', async ({ page }) => {
    const api = await reviewApi(page);
    api.queue = { status: 403, body: { error: 'forbidden' } };
    await page.goto('/review');
    await expect(h1(page)).toHaveText('You are not a reviewer');
    await expect(agreeButton(page)).toHaveCount(0);
    await expectNoViolations(page);
  });

  test('shows a load error, and loads again on "Try again"', async ({ page }) => {
    const api = await reviewApi(page);
    api.queue = { status: 500, body: { error: 'internal' } };
    await page.goto('/review');
    await expect(h1(page)).toHaveText('The queue did not load');
    await expect(page.getByRole('alert')).toHaveText('We could not reach the server.');
    await expectNoViolations(page);

    api.queue = { status: 200, body: queue(true) };
    await page.getByRole('button', { name: 'Try again' }).click();
    await expect(h1(page)).toHaveText('Review queue');
    await expect(h1(page)).toBeFocused();
    await expect(page.getByText('There are no questions for you yet.')).toBeVisible();
  });

  test('says "offline", and loads when the connection comes back', async ({ page, context }) => {
    let lost = true;
    await page.route('**/api/v1/review/queue', async (route) => {
      if (!lost) return route.fulfill({ json: queue(true) });
      await context.setOffline(true);
      return route.abort('internetdisconnected');
    });
    await page.goto('/review');
    await expect(h1(page)).toHaveText('You are offline');
    await expect(page.getByText('Review needs a connection.').first()).toBeVisible();

    lost = false;
    await context.setOffline(false);
    await expect(h1(page)).toHaveText('Review queue');
  });
});

test.describe('the first visit', () => {
  test.use({ serviceWorkers: 'block' });

  test('needs the tick, then sends the agreement', async ({ page }) => {
    const api = await reviewApi(page);
    await page.goto('/review');
    await expect(h1(page)).toHaveText('Before you start');
    await expect(box(page)).not.toBeChecked();
    await expect(agreeButton(page)).toHaveAttribute('aria-disabled', 'true');
    await expect(agreeButton(page)).toHaveAccessibleDescription('Tick the box to continue.');

    await agreeButton(page).click({ force: true });
    await expect(box(page)).toBeFocused();
    expect(api.sent).toEqual([]);

    await box(page).check();
    await expect(page.getByText('Tick the box to continue.')).toHaveCount(0);
    await agreeButton(page).click();
    await expect(h1(page)).toHaveText('Review queue');
    await expect(h1(page)).toBeFocused();
    expect(api.sent).toEqual([{ terms_version: TERMS_VERSION }]);

    // The next visit has no notice.
    await page.reload();
    await expect(h1(page)).toHaveText('Review queue');
  });

  test('keeps the notice when the save fails, also offline', async ({ page, context }) => {
    const api = await reviewApi(page);
    await page.goto('/review');
    await box(page).check();

    api.terms = 500;
    await agreeButton(page).click();
    const failed = 'We could not save your agreement. Check your connection and try again.';
    await expect(page.getByRole('alert')).toHaveText(failed);
    await expect(box(page)).toBeChecked();

    await context.setOffline(true);
    await expect(page.getByText('You are offline. Review needs a connection.')).toBeVisible();

    await context.setOffline(false);
    api.terms = 204;
    await agreeButton(page).click();
    await expect(h1(page)).toHaveText('Review queue');
  });

  test('says that the terms changed to a reviewer who answered before', async ({ page }) => {
    const api = await reviewApi(page);
    api.queue.body = { ...queue(false), assignments: [{ answered: 2, skipped: 0, exported: 0 }] };
    await page.goto('/review');
    await expect(
      page.getByText('We changed our terms. Read them and agree again to continue.'),
    ).toBeVisible();
  });

  for (const colorScheme of ['light', 'dark'] as const) {
    test(`has no axe violations in the ${colorScheme} theme`, async ({ page }) => {
      await page.emulateMedia({ colorScheme });
      await reviewApi(page);
      await page.goto('/review');
      await expect(h1(page)).toHaveText('Before you start');
      await expectNoViolations(page);

      await page.getByRole('link', { name: 'How we keep your data' }).click();
      await expect(h1(page)).toHaveText('How we keep your data');
      await expectNoViolations(page);
    });
  }

  test('opens Part 2 with the contact address, and comes back', async ({ page }) => {
    await reviewApi(page);
    await page.goto('/review');
    await box(page).check();
    const link = page.getByRole('link', { name: 'How we keep your data' });
    await link.click();

    await expect(h1(page)).toBeFocused();
    await expect(page).toHaveTitle('How we keep your data - Other Tongue');
    await expect(page.getByRole('link', { name: CONTACT })).toHaveAttribute(
      'href',
      `mailto:${CONTACT}`,
    );
    await expect(page.getByRole('table')).toHaveCount(4);

    await page.getByRole('button', { name: 'Back' }).first().click();
    await expect(h1(page)).toHaveText('Before you start');
    await expect(link).toBeFocused();
    await expect(box(page)).toBeChecked();

    // The Back button of the browser does the same.
    await link.click();
    await expect(h1(page)).toHaveText('How we keep your data');
    await page.goBack();
    await expect(h1(page)).toHaveText('Before you start');
    await expect(box(page)).toBeChecked();
  });

  test('shows no address when the server has none', async ({ page }) => {
    await reviewApi(page, null);
    await page.goto('/review#how-we-keep-your-data');
    await expect(h1(page)).toHaveText('How we keep your data');
    await expect(page.getByText('Contact address:')).toHaveCount(0);
    await expect(page.locator('a[href^="mailto:"]')).toHaveCount(0);
  });

  test('reflows at 320 px, and the tables keep their headers', async ({ page }) => {
    await page.setViewportSize({ width: 320, height: 640 });
    await reviewApi(page);
    const wide = () => page.evaluate(() => document.documentElement.scrollWidth);
    await page.goto('/review');
    await expect(h1(page)).toHaveText('Before you start');
    expect(await wide()).toBeLessThanOrEqual(320);

    await page.getByRole('link', { name: 'How we keep your data' }).click();
    const table = page.getByRole('table').nth(1);
    await expect(table.getByRole('columnheader')).toHaveText(['Purpose', 'Data', 'Basis']);
    await expect(table.getByRole('rowheader').first()).toHaveText(
      'Let you sign in and keep your answers safe',
    );
    expect(await wide()).toBeLessThanOrEqual(320);
  });
});

// With the real service worker.
test('a learner never downloads /review, and it does not open offline', async ({
  page,
  context,
}) => {
  await openHome(page);
  await page.evaluate(async () => void (await navigator.serviceWorker.ready));
  const cached = () =>
    page.evaluate(async () => {
      const urls: string[] = [];
      for (const name of await caches.keys()) {
        for (const request of await (await caches.open(name)).keys()) urls.push(request.url);
      }
      return urls;
    });
  await expect
    .poll(async () => (await cached()).some((url) => /index-.*\.js/.test(url)))
    .toBe(true);
  expect((await cached()).filter((url) => /\/review-[\w-]+\.js/.test(url))).toEqual([]);
  const scripts = await page.evaluate(() =>
    performance.getEntriesByType('resource').map((entry) => entry.name),
  );
  expect(scripts.filter((url) => /\/review-[\w-]+\.js/.test(url))).toEqual([]);

  await context.setOffline(true);
  await page.goto('/review');
  await expect(h1(page)).toHaveText('Review did not load');
  await expect(h1(page)).toBeFocused();
  await expect(page.getByRole('button', { name: 'Try again' })).toBeVisible();
  await expect(page.getByText('You are offline. Review needs a connection.')).toBeVisible();
});
