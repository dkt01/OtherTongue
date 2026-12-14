// The guard and the first-visit notice of /review (docs/specs/review-portal.md section 8, rules 1
// to 3), with a pretend API. The service worker answers no API request, but `page.route` sees none
// of its requests, so most tests block it.
import { expect, test, type Locator, type Page } from '@playwright/test';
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

/** The alerts that say something: some are always in the page, with no text. */
const alerts = (page: Page) => page.getByRole('alert').filter({ hasText: /\S/ });
const h1 = (page: Page) => page.getByRole('heading', { level: 1 });
const agreeButton = (page: Page) => page.getByRole('button', { name: 'Agree and start' });
const box = (page: Page) => page.getByRole('checkbox', { name: /I am 18 or older/ });

/** The two review routes. A test changes the fields to change the next answers. */
async function reviewApi(page: Page, contact: string | null = CONTACT) {
  const api = {
    queue: { status: 200, body: queue(false, contact) as unknown },
    terms: 204,
    termsError: 'internal',
    sent: [] as unknown[],
  };
  await page.route('**/api/v1/review/queue', (route) =>
    route.fulfill({ status: api.queue.status, json: api.queue.body }),
  );
  await page.route('**/api/v1/review/terms', (route) => {
    api.sent.push(route.request().postDataJSON());
    if (api.terms !== 204)
      return route.fulfill({ status: api.terms, json: { error: api.termsError } });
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
    await expect(alerts(page)).toHaveText('Something went wrong. Try again in a moment.');
    await expectNoViolations(page);

    api.queue = { status: 200, body: queue(true) };
    await page.getByRole('button', { name: 'Try again' }).click();
    await expect(h1(page)).toHaveText('Review queue');
    await expect(h1(page)).toBeFocused();
    await expect(page.getByText('There are no questions for you yet.')).toBeVisible();
  });

  test('leaves a refused build to the "Update needed" notice', async ({ page }) => {
    const api = await reviewApi(page);
    api.queue = { status: 400, body: { error: 'update_required' } };
    await page.goto('/review');
    await expect(h1(page)).toHaveText('The queue did not load');
    await expect(page.getByRole('button', { name: 'Load new version' })).toBeVisible();
    await expect(page.getByText('Load the new version of the app to continue.')).toBeVisible();
    await expect(alerts(page)).toHaveCount(0);
  });

  test('shows "Update needed" when the server refuses the build at the agree tap', async ({
    page,
  }) => {
    const api = await reviewApi(page);
    await page.goto('/review');
    await box(page).check();

    api.terms = 400;
    api.termsError = 'update_required';
    await agreeButton(page).click();
    await expect(h1(page)).toHaveText('The queue did not load');
    await expect(h1(page)).toBeFocused();
    await expect(page.getByText('Load the new version of the app to continue.')).toBeVisible();
    await expect(page.getByRole('button', { name: 'Load new version' })).toBeInViewport();
  });

  test('reloads for new terms', async ({ page }) => {
    const api = await reviewApi(page);
    api.queue.body = { ...queue(false), terms: { current_version: 'newer', accepted: false } };
    await page.goto('/review');
    await expect(h1(page)).toHaveText('The terms changed');

    api.queue.body = queue(true);
    await page.getByRole('button', { name: 'Reload' }).click();
    await expect(h1(page)).toHaveText('Review queue');
  });

  test('loads again when the review code is gone', async ({ page }) => {
    await reviewApi(page);
    let gone = true;
    await page.route(/\/assets\/review-[\w-]+\.js$/, (route) =>
      gone ? route.fulfill({ status: 404, body: 'not found' }) : route.fallback(),
    );
    await page.goto('/review');
    await expect(h1(page)).toHaveText('Review did not load');
    await expect(h1(page)).toBeFocused();
    await expect(page.getByRole('alert')).toHaveText('This page did not load. Try again.');

    gone = false;
    await page.getByRole('button', { name: 'Try again' }).click();
    await expect(h1(page)).toHaveText('Before you start');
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
    await expect(h1(page)).toBeFocused();
  });

  test('moves the focus to sign-in when the session ends at the agree tap', async ({ page }) => {
    const api = await reviewApi(page);
    await page.goto('/review');
    await box(page).check();

    api.terms = 401;
    await answer(page, 'session', 401, { error: 'unauthenticated' });
    await agreeButton(page).click();
    await expect(h1(page)).toHaveText('Sign in');
    await expect(h1(page)).toBeFocused();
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
    await expect(alerts(page)).toHaveText(failed);
    await expect(box(page)).toBeChecked();

    await context.setOffline(true);
    await expect(page.getByText('You are offline. Review needs a connection.')).toBeVisible();

    await context.setOffline(false);
    api.terms = 204;
    await agreeButton(page).click();
    await expect(h1(page)).toHaveText('Review queue');
  });

  test('works with the keyboard alone', async ({ page }) => {
    const api = await reviewApi(page);
    await page.goto('/review');
    await expect(h1(page)).toHaveText('Before you start');
    const tabTo = async (target: Locator) => {
      for (let presses = 0; presses < 10; presses += 1) {
        await page.keyboard.press('Tab');
        if (await target.evaluate((node) => node === document.activeElement)) return;
      }
      await expect(target).toBeFocused();
    };

    const link = page.getByRole('link', { name: 'How we keep your data' });
    await tabTo(link);
    await page.keyboard.press('Enter');
    await expect(h1(page)).toHaveText('How we keep your data');

    await tabTo(page.getByRole('button', { name: 'Back' }).first());
    await page.keyboard.press('Enter');
    await expect(link).toBeFocused();

    await tabTo(box(page));
    await page.keyboard.press('Space');
    await expect(box(page)).toBeChecked();
    await tabTo(agreeButton(page));
    await page.keyboard.press('Enter');
    await expect(h1(page)).toHaveText('Review queue');
    expect(api.sent).toHaveLength(1);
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

// The send loop and its screens (section 8, rules 4 to 9 and 13). The cards come with a later
// bead, so these tests make the answers through the outbox of the page.
test.describe('unsent answers', () => {
  test.use({ serviceWorkers: 'block' });

  /** `wait`: no response until the test calls `release`, and then a 500. */
  type Status = number | 'lost' | 'wait';

  /** The queue, and an answer route that takes the next status. With none left, it stores. */
  async function answering(page: Page, ...statuses: [Status, string?][]) {
    const api = await reviewApi(page);
    api.queue.body = queue(true);
    // After a 401, a 403 or a 404, the app reads the session.
    await answer(page, 'session', 200, SESSION);
    const sent: { key: string; body: unknown }[] = [];
    const network = { down: false };
    let release = () => {};
    const released = new Promise<void>((resolve) => (release = resolve));
    await page.route('**/api/v1/review/answers/*', async (route) => {
      if (network.down) return route.abort('internetdisconnected');
      const key = route.request().url().split('/').pop()!;
      sent.push({ key, body: route.request().postDataJSON() });
      const [status, error] = statuses.shift() ?? [201];
      if (status === 'lost') return route.abort('connectionreset');
      if (status === 'wait') {
        await released;
        return route.fulfill({ status: 500, json: { error: 'internal' } });
      }
      if (status >= 400) return route.fulfill({ status, json: { error } });
      const saved = { client_answer_id: key, item_id: 'i1', latest: true };
      return route.fulfill({ status, json: saved });
    });
    await page.goto('/review');
    await expect(h1(page)).toHaveText('Review queue');
    return { api, sent, network, release: () => release() };
  }

  const makeAnswer = (page: Page) =>
    page.evaluate(() =>
      window.otReviewOutbox!.answer({
        assignmentId: 'a1',
        itemId: 'i1',
        kind: 'choice',
        choice: 'yes',
        shown: null,
      }),
    );
  const retrySend = (page: Page) => page.evaluate(() => window.otReviewOutbox!.retry('a1', 'i1'));
  const sendState = (page: Page) =>
    page.evaluate(() => window.otReviewOutbox!.answerState('a1', 'i1')?.state);
  /** True when the browser would ask before the page closes. */
  const asksToClose = (page: Page) =>
    page.evaluate(() => {
      const event = new Event('beforeunload', { cancelable: true });
      window.dispatchEvent(event);
      return event.defaultPrevented;
    });
  /** As the Back button does, with no load of the page. */
  const openSettings = (page: Page) =>
    page.evaluate(() => {
      history.pushState(null, '', '/settings');
      dispatchEvent(new PopStateEvent('popstate'));
    });
  const signOutButton = (page: Page) => page.getByRole('button', { name: 'Sign out', exact: true });

  test('keeps an answer made offline, and sends it on Retry', async ({ page, context }) => {
    const { sent, network } = await answering(page);
    expect(await asksToClose(page)).toBe(false);

    network.down = true;
    await context.setOffline(true);
    await expect(page.getByText('You are offline. Review needs a connection.')).toBeVisible();
    const made = await makeAnswer(page);
    await expect.poll(() => sendState(page)).toBe('notSent');
    expect(await asksToClose(page)).toBe(true);

    network.down = false;
    await context.setOffline(false);
    await retrySend(page);
    await expect.poll(() => sendState(page)).toBe('sent');
    expect(await asksToClose(page)).toBe(false);
    expect(made).toEqual({ ok: true, key: sent.at(-1)!.key });
  });

  test('asks before a sign-out loses them', async ({ page }) => {
    const { sent } = await answering(page, [500], [500], [500]);
    await makeAnswer(page);
    await expect.poll(() => sendState(page)).toBe('notSent');
    await openSettings(page);

    await signOutButton(page).click();
    const dialog = page.getByRole('dialog');
    await expect(dialog.getByRole('heading')).toHaveText('Sign out and lose 1 answer?');
    await expect(dialog).toContainText('1 answer from Review is not sent yet.');
    await expect(dialog.getByRole('button', { name: 'Cancel' })).toBeFocused();
    await expectNoViolations(page);
    // The sign-out tried once more.
    expect(sent).toHaveLength(2);

    await dialog.getByRole('button', { name: 'Cancel' }).click();
    expect(await asksToClose(page)).toBe(true);
    await signOutButton(page).click();
    await dialog.getByRole('button', { name: 'Sign out and lose it' }).click();
    await expect(h1(page)).toHaveText('Sign in');
    expect(await asksToClose(page)).toBe(false);
    expect(sent).toHaveLength(3);
  });

  test('sends them at the sign-out, and then asks nothing', async ({ page }) => {
    const { sent } = await answering(page, [500]);
    await makeAnswer(page);
    await expect.poll(() => sendState(page)).toBe('notSent');
    await openSettings(page);
    await signOutButton(page).click();
    await expect(h1(page)).toHaveText('Sign in');
    await expect(page.getByRole('dialog')).toHaveCount(0);
    expect(sent).toHaveLength(2);
  });

  test('says that it sends, and does not sign out after the person left', async ({ page }) => {
    const { sent, release } = await answering(page, [500], ['wait']);
    await makeAnswer(page);
    await expect.poll(() => sendState(page)).toBe('notSent');
    await openSettings(page);
    const sending = page.getByRole('status').filter({ hasText: 'Sending your Review answers…' });
    await expect(sending).toHaveCount(0);
    await signOutButton(page).click();
    await expect(sending).toBeVisible();

    await page.getByRole('link', { name: 'Lessons' }).click();
    await expect(page).toHaveURL(/\/$/);
    release();
    await expect.poll(() => sendState(page)).toBe('notSent');
    await openSettings(page);
    await expect(signOutButton(page)).toBeVisible();
    await expect(page.getByRole('dialog')).toHaveCount(0);
    expect(sent).toHaveLength(2);
    expect(await asksToClose(page)).toBe(true);
  });

  test('drops them when another account signed in, and says so', async ({ page }) => {
    const other = {
      ...SESSION,
      user_id: '00000000-0000-4000-8000-0000000000e3',
      username: 'Ravi',
    };
    const { sent } = await answering(page, [404, 'not_found']);
    await answer(page, 'session', 200, other);
    await answer(page, 'login', 200, other);
    await makeAnswer(page);

    await expect(h1(page)).toHaveText('Sign in');
    await page.getByLabel('Username').fill('Ravi');
    await page.getByLabel('Password', { exact: true }).fill('correct horse battery');
    await page.getByRole('button', { name: 'Sign in' }).click();
    await expect(alerts(page)).toHaveText(
      'Another account signed in on this device. 1 answer from the earlier account was not sent.',
    );
    await expectNoViolations(page);
    expect(sent).toHaveLength(1);

    await page.getByRole('button', { name: 'Close' }).click();
    await expect(page.getByText('Another account signed in')).toHaveCount(0);
    await expect(h1(page)).toBeFocused();
  });

  test('shows the notice again for new terms, and then sends the answer', async ({ page }) => {
    const { api, sent } = await answering(page, [403, 'terms_required']);
    api.queue.body = queue(false);
    await makeAnswer(page);
    await expect(h1(page)).toHaveText('Before you start');
    await expect(h1(page)).toBeFocused();
    await expect(box(page)).not.toBeChecked();
    await expect(
      page.getByText('We changed our terms. Read them and agree again to continue.'),
    ).toBeVisible();

    await box(page).check();
    await agreeButton(page).click();
    await expect(h1(page)).toHaveText('Review queue');
    await expect.poll(() => sendState(page)).toBe('sent');
    expect(sent).toHaveLength(2);
    expect(sent[1]).toEqual(sent[0]);
  });

  test('sends the answer when the queue says that the terms are accepted', async ({ page }) => {
    const refused: [Status, string] = [403, 'terms_required'];
    const { sent } = await answering(page, refused, refused);
    await makeAnswer(page);
    // Once: two routes that do not agree must not repeat each other with no end.
    await expect.poll(() => sent.length).toBe(2);
    await expect.poll(() => sendState(page)).toBe('notSent');
    await retrySend(page);
    await expect.poll(() => sendState(page)).toBe('sent');
    expect(sent).toHaveLength(3);
  });

  test('says at "Update needed" that the update loses them', async ({ page }) => {
    await answering(page, [400, 'update_required']);
    const alert = page.getByRole('alert').filter({ hasText: 'not sent' });
    await expect(alert).toHaveCount(0);
    await makeAnswer(page);
    await expect(alert).toHaveText(
      '1 answer is not sent. Loading the new version of the app loses it.',
    );
    await expect(page.getByRole('button', { name: 'Load new version' })).toBeVisible();
    await expectNoViolations(page);
  });
});

// With the real service worker.
test('the app downloads no /review file before a visit, and it does not open offline', async ({
  page,
  context,
  browserName,
}) => {
  test.skip(
    browserName === 'firefox',
    'Offline in Firefox, Playwright stops the page load itself.',
  );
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
  expect((await cached()).filter((url) => /\/review-[\w-]+\.(js|css)/.test(url))).toEqual([]);
  const scripts = await page.evaluate(() =>
    performance.getEntriesByType('resource').map((entry) => entry.name),
  );
  expect(scripts.filter((url) => /\/review-[\w-]+\.(js|css)/.test(url))).toEqual([]);

  await context.setOffline(true);
  await page.goto('/review');
  await expect(h1(page)).toHaveText('Review did not load');
  await expect(h1(page)).toBeFocused();
  await expect(page.getByRole('alert')).toHaveText('Connect to the internet, then try again.');
  await expect(page.getByRole('button', { name: 'Try again' })).toBeVisible();
  await expect(page.getByText('You are offline. Review needs a connection.')).toBeVisible();
});
