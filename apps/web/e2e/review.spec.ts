// The guard and the first-visit notice of /review (docs/specs/review-portal.md section 8, rules 1
// to 3), with a pretend API. The service worker has no route for /api, so it does not hide API
// requests from `page.route`. Most tests still block it: they test the page without its precache.
import { expect, test, type Locator, type Page } from '@playwright/test';
import { answer, expectNoViolations, SESSION } from './lib/account';
import { openHome } from './lib/course';
import { items, moreItems, reviewSet, SET_ID, setQueue } from './lib/review-set';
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

    await page.getByRole('link', { name: 'Learn' }).click();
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

// The queue and the item cards (section 6, design option B), on a phone.
test.describe('the item cards', () => {
  test.use({ serviceWorkers: 'block', viewport: { width: 360, height: 800 } });

  type Sent = { item: string; kind: string; choice: string | null; text: string | null };

  /** A set of five rows on four cards. `refuse` answers the next saves with an error. */
  async function cards(page: Page, set = reviewSet()) {
    const api = await reviewApi(page);
    api.queue.body = setQueue();
    const stub = {
      set: { status: 200, body: set as unknown },
      sent: [] as Sent[],
      replaces: [] as (string | null)[],
      refuse: [] as [number, string][],
      reads: 0,
    };
    await page.route('**/api/v1/review/assignments/*/items', (route) => {
      stub.reads += 1;
      return route.fulfill({ status: stub.set.status, json: stub.set.body });
    });
    await page.route('**/api/v1/review/answers/*', (route) => {
      const body = route.request().postDataJSON();
      const { item_id, kind, choice, text, replaces } = body;
      stub.sent.push({ item: item_id.at(-1), kind, choice, text });
      stub.replaces.push(replaces);
      const [status, error] = stub.refuse.shift() ?? [201];
      if (error) return route.fulfill({ status, json: { error } });
      const key = route.request().url().split('/').pop()!;
      return route.fulfill({ status, json: { client_answer_id: key, item_id, latest: true } });
    });
    await page.goto('/review');
    await expect(h1(page)).toHaveText('Review queue');
    return stub;
  }

  /** What the outbox of the page did with an item. Null: the page made no answer for it. */
  const sentState = (page: Page, item: number) =>
    page.evaluate(
      ([set, id]) => window.otReviewOutbox!.answerState(set!, id!)?.state ?? null,
      [SET_ID, `00000000-0000-4000-8000-00000000000${item}`],
    );

  const card = (page: Page, at: number) =>
    page.getByRole('button', { name: new RegExp(`Card ${at} of 4`) });
  const radio = (page: Page, name: string) => page.getByRole('radio', { name, exact: true });
  const meaning = (page: Page) => page.getByRole('group', { name: /younger brother/ });
  const context = (page: Page) => page.getByRole('region', { name: 'Context' });
  const said = (page: Page) => page.getByRole('status').filter({ hasText: /^Card / });
  const button = (page: Page, name: string) => page.getByRole('button', { name, exact: true });

  /** Presses Tab until the control has the focus. */
  async function tab(page: Page, target: Locator) {
    for (let presses = 0; presses < 25; presses += 1) {
      if (await target.evaluate((node) => node === document.activeElement)) return;
      await page.keyboard.press('Tab');
    }
    await expect(target).toBeFocused();
  }

  test('opens the first card, with nothing chosen and no hint', async ({ page }) => {
    await cards(page);
    await expect(card(page, 1)).toHaveAttribute('aria-expanded', 'true');
    await expect(card(page, 2)).toHaveAttribute('aria-expanded', 'false');
    await expect(page.getByRole('radio')).toHaveCount(7);
    await expect(page.getByRole('radio', { checked: true })).toHaveCount(0);
    await expect(context(page).locator('.word')).toHaveText('తమ్ముడు');
    await expect(context(page).locator('.word')).toHaveAttribute('lang', 'te');
    await expect(context(page).getByText('thammudu, tammudu')).toHaveAttribute('lang', 'te-Latn');
    // The card asks about the meaning and the register.
    await expect(context(page).getByText('younger brother')).toHaveCount(0);
    await expect(context(page).getByText('How formal it is now')).toHaveCount(0);
    // Only the context has English here, and the card hides it.
    await expect(button(page, 'Show English')).toHaveCount(0);
    await expect(context(page).getByText('Example:')).toHaveCount(0);
    await expect(page.getByText('Why we ask: Two lists give two meanings.')).toBeVisible();
    // The name of a script card must not give the spelling away.
    await expect(card(page, 2)).toHaveAccessibleName('Card 2 of 4 · Telugu spelling');
    await expect(page.getByText('Not in this version of the app yet')).toBeVisible();
    // The fill of the head follows the round top corners of the open card, inside its edge.
    const corners = await page.locator('li.open').evaluate((open) => {
      const px = (element: Element, property: string) =>
        parseFloat(getComputedStyle(element).getPropertyValue(property));
      const head = open.querySelector('.head')!;
      return {
        card: px(open, 'border-top-left-radius'),
        edge: px(open, 'border-top-width'),
        head: [px(head, 'border-top-left-radius'), px(head, 'border-top-right-radius')],
        foot: px(head, 'border-bottom-left-radius'),
      };
    });
    expect(corners.card).toBeGreaterThan(corners.edge);
    expect(corners.head).toEqual([corners.card - corners.edge, corners.card - corners.edge]);
    expect(corners.foot).toBe(0);
  });

  // The look of the design standard (components/content.md, "Review portal card"). The list of the
  // portal has the class `cards` and a list entry of its text has the class `entry`: the main pages
  // and the dictionary have rules for classes with these names, and the portal does not take them.
  test('shows round cards, and keeps its text when the styles of the dictionary are there', async ({
    page,
  }) => {
    const text = 'One row is one question.';
    await cards(page, reviewSet({ intro: [...reviewSet().intro, { kind: 'li', text }] }));
    // The styles of the dictionary load at idle time, also here (App.svelte).
    await page.waitForFunction(() =>
      [...document.styleSheets].some((sheet) =>
        [...sheet.cssRules].some((rule) => rule.cssText.includes('.entry-list')),
      ),
    );
    // A closed card is a round card with a thin edge. The gap is the gap of the portal (8 px), not
    // the gap of the cards of a main page (16 px).
    const list = page.locator('ul.cards');
    await expect(list).toHaveCSS('display', 'grid');
    await expect(list).toHaveCSS('row-gap', '8px');
    const closed = list.locator('> li:not(.open)').first();
    await expect(closed).toHaveCSS('border-top-left-radius', '22px');
    await expect(closed).toHaveCSS('border-bottom-right-radius', '22px');
    await expect(closed).toHaveCSS('border-top-width', '1px');
    // No card clips its content, so the focus ring of its row is fully in view.
    await expect(closed).toHaveCSS('overflow', 'visible');
    await expect(list.locator('> li.open')).toHaveCSS('overflow', 'visible');
    await expect(list.locator('> li.open')).toHaveCSS('border-top-width', '3px');
    const entry = page.locator('main p.entry').filter({ hasText: text });
    await expect(entry).toHaveCSS('display', 'list-item');
    await expect(entry).toHaveCSS('margin-left', '20px');
    // The bar for the cards with an answer is a pill.
    const progress = page.getByRole('progressbar', { name: 'Cards answered' });
    await expect(progress).toHaveCSS('height', '12px');
    await expect(progress).toHaveCSS('border-top-left-radius', '999px');

    // The blocks of a set that loads are the loading block of the main pages.
    let release = () => {};
    const held = new Promise<void>((resolve) => (release = resolve));
    await page.route('**/api/v1/review/assignments/*/items', async (route) => {
      await held;
      await route.fallback();
    });
    // The tests run with reduced motion, and a block then does not change.
    await page.emulateMedia({ reducedMotion: 'no-preference' });
    await page.reload();
    const block = page.locator('main .skeleton').first();
    await expect(block).toHaveCSS('height', '60px');
    await expect(block).toHaveCSS('border-top-style', 'solid');
    await expect(block).toHaveCSS('animation-name', 'breathe');
    await page.emulateMedia({ reducedMotion: 'reduce' });
    release();
    await expect(card(page, 1)).toBeVisible();
    await expect(page.locator('main .skeleton')).toHaveCount(0);
  });

  test('has the logo tile, "Review" and the way back in its top bar', async ({ page }) => {
    await cards(page);
    const bar = page.getByRole('banner');
    await expect(bar).toHaveText(/Other Tongue\s*Review\s*Back to lessons/);
    // The letter of the tile is a decoration. The app name is the text.
    const tile = bar.locator('.tile');
    await expect(tile).toHaveAttribute('aria-hidden', 'true');
    await expect(tile.locator('[lang="te"]')).toHaveCount(1);
    // The tile has the slot of the festival badge. The review portal never shows a festival part
    // (festival-pages.spec.ts), so no drawing shows in the bar.
    await expect(bar.locator('svg').locator('visible=true')).toHaveCount(0);
    await expect(bar).toHaveCSS('border-bottom-width', '0px');
    // On a wide screen, the way back is at the end of the row.
    await page.setViewportSize({ width: 1280, height: 800 });
    const name = (await bar.getByText('Review', { exact: true }).boundingBox())!;
    const link = (await bar.getByRole('link').boundingBox())!;
    const row = (await bar.boundingBox())!;
    expect(link.y).toBeLessThan(name.y + name.height);
    expect(link.x + link.width).toBeGreaterThan(row.x + row.width - 40);
  });

  test('gives each control a target of 48 px or more', async ({ page }) => {
    await cards(page);
    // Card 1 has choices and the context switches. Card 3 has a text field with its button.
    const small = () =>
      page.evaluate(() =>
        [
          ...document.querySelectorAll(
            'header a, main :is(a, button, textarea, label.choice, label.check)',
          ),
        ]
          .map((control) => ({ control, box: control.getBoundingClientRect() }))
          .filter(({ box }) => box.width > 0 && (box.width < 48 || box.height < 48))
          .map(({ control }) => control.textContent!.trim() || control.tagName),
      );
    await expect(button(page, 'Show romanization')).toBeVisible();
    expect(await small()).toEqual([]);
    await button(page, 'Skip').click();
    await expect(page.getByRole('button', { name: /^Undo card 1/ })).toBeVisible();
    expect(await small()).toEqual([]);
    await card(page, 3).click();
    await expect(page.getByLabel('Your answer')).toBeVisible();
    expect(await small()).toEqual([]);
    await button(page, 'My answers').click();
    expect(await small()).toEqual([]);
  });

  test('shows "Done" in the color of a done state, as a pill', async ({ page }) => {
    await cards(page);
    await radio(page, 'yes').click();
    await radio(page, 'casual').click();
    await expect(card(page, 2)).toHaveAttribute('aria-expanded', 'true');
    const tag = card(page, 1).locator('.tag');
    await expect(tag).toHaveText('Done');
    const ok = await page.evaluate(() => {
      const probe = document.body.appendChild(document.createElement('i'));
      probe.style.cssText = 'color: var(--c-color-ok); background: var(--c-color-ok-fill)';
      const { color, backgroundColor } = getComputedStyle(probe);
      probe.remove();
      return { color, backgroundColor };
    });
    await expect(tag).toHaveCSS('color', ok.color);
    await expect(tag).toHaveCSS('background-color', ok.backgroundColor);
    await expect(tag).toHaveCSS('border-top-color', ok.color);
    await expect(tag).toHaveCSS('border-top-left-radius', '999px');
    await expect(tag.locator('svg')).toHaveCount(1);
  });

  test('saves each part with a tap, and opens the next card', async ({ page }) => {
    const stub = await cards(page);
    await meaning(page).getByText('yes', { exact: true }).click();
    await expect(said(page)).toHaveText('Card 1: part 1 answered. More context shows now.');
    await expect(context(page).getByText('younger brother')).toBeVisible();
    await expect(card(page, 1)).toHaveAttribute('aria-expanded', 'true');
    const english = button(page, 'Show English');
    await expect(english).toHaveAttribute('aria-pressed', 'true');
    await expect(english.locator('svg')).toHaveCount(1);
    // A second change of the same part is said too.
    await meaning(page).getByText('no', { exact: true }).click();
    await expect(said(page)).toHaveText('Card 1: part 1 changed.');
    await meaning(page).getByText('yes', { exact: true }).click();

    await page.getByText('neutral', { exact: true }).click();
    await expect(card(page, 2)).toHaveAttribute('aria-expanded', 'true');
    await expect(card(page, 2)).toBeFocused();
    await expect(card(page, 2)).toBeInViewport();
    await expect(card(page, 1)).toContainText('Done');
    await expect(said(page)).toHaveText('Card 1: answered. Card 2 of 4 is open.');
    await expect.poll(() => stub.sent.length).toBe(4);
    expect(stub.sent.map((s) => [s.item, s.choice])).toEqual([
      ['1', 'yes'],
      ['1', 'no'],
      ['1', 'yes'],
      ['2', 'neutral'],
    ]);
    expect([stub.replaces[0], stub.replaces[3]]).toEqual([null, null]);
    expect(stub.reads).toBe(1);

    // The answer shows when the card opens again, and a change replaces it.
    await card(page, 1).click();
    await expect(meaning(page).getByRole('radio', { name: 'yes' })).toBeChecked();
    await meaning(page).getByText('no', { exact: true }).click();
    await expect.poll(() => stub.sent.length).toBe(5);
    expect(stub.replaces[4]).not.toBeNull();
  });

  test('sends the text of "Other" and of a part with no choices', async ({ page }) => {
    const stub = await cards(page);
    await card(page, 2).click();
    await page.getByText('Other. I will write it.').click();
    const field = page.getByLabel('Other: write it here');
    await expect(field).not.toHaveAttribute('lang', /./);
    await button(page, 'Send this answer').click({ force: true });
    await expect(field).toBeFocused();
    await expect(field).toHaveAttribute('aria-invalid', 'true');
    await field.fill('?');
    await expect(page.getByText('Write your text here.')).toBeVisible();
    await expect(button(page, 'Send this answer')).toHaveAttribute('aria-disabled', 'true');
    expect(await sentState(page, 3)).toBeNull();

    await field.fill('తాతగారు');
    await button(page, 'Send this answer').click();
    await expect(card(page, 3)).toBeFocused();
    await page.getByLabel('Your answer').fill('mava');
    await button(page, 'Send this answer').click();
    await expect.poll(() => stub.sent.length).toBe(2);
    expect(stub.sent).toEqual([
      { item: '3', kind: 'other', choice: null, text: 'తాతగారు' },
      { item: '4', kind: 'text', choice: null, text: 'mava' },
    ]);
  });

  test('takes back "Not sure" with Undo, and sends nothing', async ({ page }) => {
    const stub = await cards(page);
    await button(page, 'Not sure').click();
    await expect(card(page, 2)).toBeFocused();
    await expect(card(page, 1)).toContainText('Not sure');
    await expect(said(page)).toHaveText(
      'Card 1: not sure. Undo is available. Card 2 of 4 is open.',
    );
    await button(page, 'Undo card 1: Word').click();
    await expect(card(page, 1)).toBeFocused();
    await expect(card(page, 1)).toHaveAttribute('aria-expanded', 'true');
    await expect(page.getByRole('button', { name: /^Undo/ })).toHaveCount(0);
    for (const item of [1, 2]) expect(await sentState(page, item)).toBeNull();
    // The next action would send a held answer first, so only the choice goes.
    await card(page, 2).click();
    await page.getByText('తాతయ్య', { exact: true }).last().click();
    await expect.poll(() => stub.sent.map((s) => s.item)).toEqual(['3']);
  });

  test('keeps the card with the Undo in view', async ({ page }) => {
    await page.setViewportSize({ width: 360, height: 600 });
    await cards(page);
    await button(page, 'Not sure').click();
    await expect(card(page, 2)).toBeFocused();
    await expect(card(page, 2)).toBeInViewport();
    await expect(button(page, 'Undo card 1: Word')).toBeInViewport({ ratio: 1 });
  });

  test('keeps a skipped card held until "Not sure" replaces it', async ({ page }) => {
    const stub = await cards(page);
    await button(page, 'Skip').click();
    await expect(card(page, 2)).toBeFocused();
    await card(page, 1).click();
    await button(page, 'Not sure').click();
    await expect(card(page, 2)).toBeFocused();
    await page.getByText('తాతయ్య', { exact: true }).last().click();
    await expect.poll(() => stub.sent.length).toBe(3);
    expect(stub.sent.map((s) => [s.item, s.kind])).toEqual([
      ['1', 'not_sure'],
      ['2', 'not_sure'],
      ['3', 'choice'],
    ]);
  });

  test('sends nothing for "Skip" on an answered card', async ({ page }) => {
    const stub = await cards(page);
    await card(page, 2).click();
    await page.getByText('తాతయ్య', { exact: true }).last().click();
    await expect.poll(() => stub.sent.length).toBe(1);
    await card(page, 2).click();
    await button(page, 'Skip').click();
    await expect(said(page)).toHaveText('Card 2: not changed. Card 3 of 4 is open.');
    await expect(card(page, 3)).toBeFocused();
    await expect(card(page, 2)).toContainText('Done');
    await expect(page.getByRole('button', { name: /^Undo/ })).toHaveCount(0);
    expect(await sentState(page, 3)).toBe('sent');
    expect(stub.sent).toHaveLength(1);
  });

  test('sends a skip at the next action, and comes back to it at the end', async ({ page }) => {
    const stub = await cards(page);
    await button(page, 'Skip').click();
    await expect(card(page, 2)).toBeFocused();
    for (const item of [1, 2]) expect(await sentState(page, item)).toBe('held');

    await page.getByText('తాతయ్య', { exact: true }).last().click();
    await expect.poll(() => stub.sent.length).toBe(3);
    expect(stub.sent.map((s) => [s.item, s.kind])).toEqual([
      ['1', 'skipped'],
      ['2', 'skipped'],
      ['3', 'choice'],
    ]);
    await expect(page.getByRole('button', { name: /^Undo/ })).toHaveCount(0);

    await button(page, 'Not sure').click();
    // Card 4 has no card, so the skipped one comes back.
    await expect(card(page, 1)).toBeFocused();
    await expect(card(page, 1)).toContainText('Skipped');
    await button(page, 'Not sure').click();
    await expect(page.getByRole('heading', { name: /all the questions/ })).toBeFocused();
    await expect(page.getByRole('heading', { level: 2 }).last()).toHaveText(
      'You answered all the questions that this version can show',
    );
  });

  test('works with the keyboard alone, and no arrow key sends', async ({ page }) => {
    const stub = await cards(page);
    const first = meaning(page).getByRole('radio').first();
    await tab(page, first);
    await page.keyboard.press('Space');
    await expect(first).toBeChecked();
    await page.keyboard.press('ArrowDown');
    await expect(meaning(page).getByRole('radio').nth(1)).toBeChecked();
    await expect(button(page, 'Save answer')).toBeVisible();
    expect(await sentState(page, 1)).toBeNull();

    // The button goes with the save, and the focus goes back to the chosen radio.
    await tab(page, button(page, 'Save answer'));
    await page.keyboard.press('Enter');
    await expect.poll(() => stub.sent.length).toBe(1);
    await expect(button(page, 'Save answer')).toHaveCount(0);
    await expect(meaning(page).getByRole('radio').nth(1)).toBeFocused();

    await tab(page, page.getByRole('radio').nth(3));
    await page.keyboard.press('Space');
    await tab(page, button(page, 'Save answer'));
    await page.keyboard.press('Enter');
    await expect(card(page, 2)).toBeFocused();
    await expect.poll(() => stub.sent.length).toBe(2);

    await page.keyboard.press('Enter');
    await expect(card(page, 2)).toHaveAttribute('aria-expanded', 'false');
  });

  for (const size of ['100%', '200%']) {
    test(`keeps each focused control below the sticky row on Shift+Tab, ${size} text`, async ({
      page,
    }) => {
      await page.setViewportSize({ width: 360, height: 600 });
      await cards(page);
      await page.evaluate((value) => (document.documentElement.style.fontSize = value), size);
      await meaning(page).getByRole('radio').first().focus();
      await page.keyboard.press('Space');
      await page.getByRole('radio').last().focus();
      const covered = () =>
        page.evaluate(() => {
          const row = document.querySelector('.card-actions')!.getBoundingClientRect();
          const active = document.activeElement!;
          return active.closest('.body') && !active.closest('.card-actions')
            ? row.bottom - active.getBoundingClientRect().top
            : null;
        });
      let save = false;
      for (let presses = 0; presses < 15; presses += 1) {
        await page.keyboard.press('Shift+Tab');
        const over = await covered();
        if (over !== null) expect(over).toBeLessThanOrEqual(0);
        save ||= await button(page, 'Save answer').evaluate((n) => n === document.activeElement);
      }
      expect(save).toBe(true);
    });
  }

  test('keeps "Not sure" and "Skip" in view', async ({ page }) => {
    await page.setViewportSize({ width: 360, height: 600 });
    await cards(page);
    await page.getByText('Other. I will write it.').last().scrollIntoViewIfNeeded();
    await expect(button(page, 'Skip')).toBeInViewport();
    await expect(button(page, 'Not sure')).toBeInViewport();
  });

  test('shows a closed set and a collected answer as read-only', async ({ page }) => {
    const rows = items();
    rows[2] = {
      ...rows[2]!,
      state: 'exported',
      answer: { client_answer_id: 'k', kind: 'choice', choice: 'తాతయ్య', text: null },
    };
    await cards(page, reviewSet({ items: rows }));
    await expect(card(page, 2)).toContainText('Final');
    await card(page, 2).click();
    await expect(page.getByText('This answer is final. You cannot change it.')).toBeVisible();
    await expect(page.getByRole('radio', { name: 'తాతయ్య', exact: true })).toBeDisabled();
    await expect(button(page, 'Skip')).toHaveCount(0);
  });

  test('takes no answer for a closed set', async ({ page }) => {
    await cards(page, reviewSet({ closed: true }));
    await expect(
      page.getByText('This question set is closed. You cannot change the answers.'),
    ).toBeVisible();
    await expect(radio(page, 'neutral')).toBeDisabled();
    await expect(button(page, 'Not sure')).toHaveCount(0);
    await card(page, 3).click();
    await expect(page.getByLabel('Your answer')).toBeDisabled();
    await expect(button(page, 'Send this answer')).toHaveCount(0);
    // The field has the fill and the text color of a control that is off.
    const off = await page.evaluate(() => {
      const probe = document.body.appendChild(document.createElement('i'));
      probe.style.cssText = 'color: var(--s-color-text-muted); background: var(--s-color-surface)';
      const { color, backgroundColor } = getComputedStyle(probe);
      probe.remove();
      return { color, backgroundColor };
    });
    await expect(page.getByLabel('Your answer')).toHaveCSS('color', off.color);
    await expect(page.getByLabel('Your answer')).toHaveCSS('background-color', off.backgroundColor);
  });

  test('reads the items again after a refused choice, and forgets it', async ({ page }) => {
    const stub = await cards(page);
    stub.refuse.push([422, 'invalid_choice']);
    await answer(page, 'session', 200, SESSION);
    await meaning(page).getByText('yes', { exact: true }).click();
    await expect.poll(() => stub.reads).toBe(2);
    await expect(page.getByRole('radio', { checked: true })).toHaveCount(0);
    await expect(context(page).getByText('younger brother')).toHaveCount(0);
  });

  test('keeps a text that the server did not take, at its field', async ({ page }) => {
    const stub = await cards(page);
    stub.refuse.push([422, 'invalid_text']);
    await card(page, 3).click();
    await page.getByLabel('Your answer').fill('mava');
    await button(page, 'Send this answer').click();
    await expect(card(page, 3)).toContainText('Check your text');
    await card(page, 3).click();
    await expect(page.getByLabel('Your answer')).toHaveValue('mava');
    const problem = page.getByText('This text was not saved.');
    await expect(problem).toBeVisible();
    // The alert icon is a decoration.
    await expect(problem.locator('svg[aria-hidden="true"]')).toHaveCount(1);
    await expect(button(page, 'Send this answer')).toHaveAttribute('aria-disabled', 'true');
  });

  test('closes the intro, and hides romanization until the next visit too', async ({ page }) => {
    await cards(page);
    const intro = page.getByRole('region', { name: 'About these questions' });
    await expect(intro).toContainText('How to answer:');
    await intro.getByRole('button', { name: 'Close' }).click();
    await expect(intro).toHaveCount(0);
    await expect(card(page, 1)).toBeFocused();

    await button(page, 'Show romanization').click();
    await expect(context(page).getByText('thammudu, tammudu')).toHaveCount(0);
    // The write to the settings database can end after the screen changes.
    await expect
      .poll(() =>
        page.evaluate(
          () =>
            new Promise((resolve) => {
              const open = indexedDB.open('ot-settings');
              open.onsuccess = () => {
                const get = open.result
                  .transaction('kv')
                  .objectStore('kv')
                  .get('setting:showRomanization');
                get.onsuccess = () => resolve(get.result?.value);
              };
            }),
        ),
      )
      .toBe(false);
    await page.reload();
    await expect(button(page, 'Show romanization')).toHaveAttribute('aria-pressed', 'false');
  });

  test('answers offline, and keeps the answer on the page', async ({ page, context: browser }) => {
    await cards(page);
    await page.route('**/api/v1/review/answers/*', (route) => route.abort('internetdisconnected'));
    await browser.setOffline(true);
    await expect(page.getByText('You are offline. Review needs a connection.')).toBeVisible();
    await button(page, 'Not sure').click();
    await expect(card(page, 2)).toBeFocused();
    await page.getByText('తాతయ్య', { exact: true }).click();
    await expect(card(page, 3)).toBeFocused();
    await expect.poll(() => page.evaluate(() => window.otReviewOutbox!.unsent.answers)).toBe(3);
  });

  test('loads the items again when the connection comes back', async ({ page, context }) => {
    const api = await reviewApi(page);
    api.queue.body = setQueue();
    let lost = true;
    await page.route('**/api/v1/review/assignments/*/items', async (route) => {
      if (!lost) return route.fulfill({ json: reviewSet() });
      await context.setOffline(true);
      return route.abort('internetdisconnected');
    });
    await page.goto('/review');
    await expect(page.getByRole('heading', { level: 2, name: 'You are offline' })).toBeVisible();
    lost = false;
    await context.setOffline(false);
    await expect(card(page, 1)).toBeFocused();
  });

  test('shows a load error, and an empty set', async ({ page }) => {
    const api = await reviewApi(page);
    api.queue.body = setQueue();
    const next = { status: 500, body: { error: 'internal' } as unknown };
    await page.route('**/api/v1/review/assignments/*/items', (route) =>
      route.fulfill({ status: next.status, json: next.body }),
    );
    await page.goto('/review');
    await expect(
      page.getByRole('heading', { level: 2, name: 'The questions did not load' }),
    ).toBeVisible();
    await expectNoViolations(page);

    // A failed second try keeps the button and its focus.
    await button(page, 'Try again').click();
    await expect(page.getByRole('alert').filter({ hasText: 'Something went wrong' })).toBeVisible();
    await expect(button(page, 'Try again')).toBeFocused();

    Object.assign(next, { status: 200, body: reviewSet({ items: [], intro: [] }) });
    await button(page, 'Try again').click();
    await expect(page.getByText('There are no questions in this set.')).toBeVisible();
  });

  for (const colorScheme of ['light', 'dark'] as const) {
    test(`has no axe violations on a card, ${colorScheme}`, async ({ page }) => {
      await page.emulateMedia({ colorScheme });
      await cards(page);
      await expect(card(page, 1)).toHaveAttribute('aria-expanded', 'true');
      await expectNoViolations(page);
      await button(page, 'Skip').click();
      await card(page, 3).click();
      await page.getByLabel('Your answer').fill('-');
      await expectNoViolations(page);
    });
  }

  test('opens another question set, and sends a held skip', async ({ page }) => {
    const stub = await cards(page);
    const second = 'a2';
    const queue = setQueue();
    queue.assignments.push({
      ...queue.assignments[0]!,
      assignment_id: second,
      batch_number: '901',
    });
    await page.route('**/api/v1/review/queue', (route) => route.fulfill({ json: queue }));
    await page.route(`**/api/v1/review/assignments/${second}/items`, (route) =>
      route.fulfill({ json: reviewSet({ assignment_id: second, items: [], intro: [] }) }),
    );
    await page.reload();
    await expect(button(page, 'Set 900')).toHaveAttribute('aria-current', 'true');
    await button(page, 'Skip').click();
    expect(await sentState(page, 1)).toBe('held');

    await button(page, 'Set 901').click();
    await expect(page.getByText('There are no questions in this set.')).toBeVisible();
    await expect.poll(() => stub.sent.map((s) => s.kind)).toEqual(['skipped', 'skipped']);
  });

  /** The cards of the other categories: spelling, phrase, confirm list, open question. */
  const moreCards = (page: Page, over: Partial<ReturnType<typeof reviewSet>> = {}) =>
    cards(page, reviewSet({ items: moreItems(), ...over }));
  const group = (page: Page, name: RegExp) => page.getByRole('group', { name });
  const pick = (page: Page, name: RegExp, choice: string) =>
    group(page, name).getByText(choice, { exact: true }).click();

  test('checks each spelling, then the main spelling, with no romanization hint', async ({
    page,
  }) => {
    const stub = await moreCards(page);
    await expect(card(page, 1)).toHaveAccessibleName(
      'Card 1 of 4 · Spelling in English letters కొడుకు',
    );
    await expect(context(page).locator('.word')).toHaveText('కొడుకు');
    await expect(context(page).getByText('koduku, kodukhu')).toHaveCount(0);
    await expect(button(page, 'Show romanization')).toHaveCount(0);
    // The two rows share their heading, so it shows one time.
    await expect(page.locator('.kicker', { hasText: 'Spelling in English letters' })).toHaveCount(
      1,
    );
    await expect(page.locator('.kicker', { hasText: 'Part 2 of 3' })).toBeVisible();

    const first = group(page, /as koduku\?/);
    const yes = (await first.locator('label', { hasText: 'yes' }).boundingBox())!;
    const no = (await first.locator('label', { hasText: 'no' }).boundingBox())!;
    expect(yes.y).toBe(no.y);
    for (const box of [yes, no]) expect(box.height).toBeGreaterThanOrEqual(48);
    await expectNoViolations(page);

    const main = group(page, /do you type most often/);
    await expect(main.locator('[lang="te-Latn"]')).toHaveCount(2);
    await pick(page, /as koduku\?/, 'yes');
    await pick(page, /as kodukhu\?/, 'no');
    await pick(page, /do you type most often/, 'koduku');
    await expect(card(page, 2)).toBeFocused();
    await expect
      .poll(() => stub.sent.map((s) => [s.item, s.choice]))
      .toEqual([
        ['1', 'yes'],
        ['2', 'no'],
        ['3', 'koduku'],
      ]);
  });

  test('keeps the choices of all list rows in one order', async ({ page }) => {
    // Each shuffle of two choices turns the order of the one before it around.
    await page.addInitScript(() => {
      let calls = 0;
      Math.random = () => (calls++ % 2 ? 0.99 : 0);
    });
    await moreCards(page);
    const orders = async () =>
      Promise.all(
        (await page.getByRole('group', { name: /Do people type|mean "/ }).all()).map((row) =>
          row.locator('label').allInnerTexts(),
        ),
      );
    for (const [at, rows] of [
      [1, 2],
      [3, 3],
    ] as const) {
      if (at > 1) await card(page, at).click();
      await expect(page.getByRole('group', { name: /Do people type|mean "/ })).toHaveCount(rows);
      const [first, ...rest] = await orders();
      for (const order of rest) expect(order).toEqual(first);
    }
  });

  test('saves "no" of a phrase with what the reviewer says instead', async ({ page }) => {
    const stub = await moreCards(page);
    await card(page, 2).click();
    const field = page.getByLabel('What do you say instead? You can leave this empty.');
    const unsaved = page.getByRole('status').filter({ hasText: 'is not saved yet' });
    await expect(field).toBeHidden();
    await expect(unsaved).toHaveCount(0);

    await pick(page, /natural way/, 'no');
    await expect(field).toBeVisible();
    await expect(field).not.toHaveAttribute('lang', /./);
    expect(await sentState(page, 4)).toBeNull();
    await expect(unsaved).toHaveText('"no" is not saved yet. Press "Save answer".');
    await expectNoViolations(page);

    // What the reviewer typed stays when the selection leaves "no" and comes back.
    await field.fill('sare');
    await radio(page, 'Other. I will write it.').check();
    await expect(field).toBeHidden();
    await expect(unsaved).toHaveCount(0);
    await pick(page, /natural way/, 'no');
    await expect(field).toHaveValue('sare');

    await field.fill('?');
    await expect(button(page, 'Save answer')).toHaveAttribute('aria-disabled', 'true');
    await field.fill('మళ్ళీ చూద్దాం');
    await button(page, 'Save answer').click();
    await expect(card(page, 3)).toBeFocused();
    await expect
      .poll(() => stub.sent)
      .toEqual([{ item: '4', kind: 'choice', choice: 'no', text: 'మళ్ళీ చూద్దాం' }]);

    // The saved text shows again, and an empty field saves a plain "no".
    await card(page, 2).click();
    await expect(field).toHaveValue('మళ్ళీ చూద్దాం');
    await field.fill('');
    await button(page, 'Save answer').click();
    await expect
      .poll(() => stub.sent.at(-1))
      .toEqual({
        item: '4',
        kind: 'choice',
        choice: 'no',
        text: null,
      });
  });

  test('saves "yes" of a phrase with a tap', async ({ page }) => {
    const stub = await moreCards(page);
    await card(page, 2).click();
    await pick(page, /natural way/, 'yes');
    await expect(card(page, 3)).toBeFocused();
    await expect.poll(() => stub.sent.map((s) => [s.choice, s.text])).toEqual([['yes', null]]);
  });

  test('keeps a refused alternative of a phrase at its field', async ({ page }) => {
    const stub = await moreCards(page);
    stub.refuse.push([422, 'invalid_text']);
    await card(page, 2).click();
    await pick(page, /natural way/, 'no');
    await page.getByLabel(/What do you say instead/).fill('bye');
    await button(page, 'Save answer').click();
    await expect(card(page, 2)).toContainText('Check your text');
    await card(page, 2).click();
    await expect(radio(page, 'no')).toBeChecked();
    await expect(page.getByLabel(/What do you say instead/)).toHaveValue('bye');
    await expect(page.getByText('This text was not saved.')).toBeVisible();
    await expect(page.getByText('"no" is not saved yet.')).toHaveText(
      '"no" is not saved yet. Change the text, then press "Save answer".',
    );
    // The refused text belongs to this field only.
    await radio(page, 'Other. I will write it.').check();
    await expect(page.getByLabel('Other: write it here')).toHaveValue('');
  });

  test('takes each item of a confirm list on its own', async ({ page }) => {
    const stub = await moreCards(page);
    await card(page, 3).click();
    await expect(card(page, 3)).toHaveAccessibleName('Card 3 of 4 · Check a list');
    await expect(context(page).locator('.word')).toHaveText(['అమ్మ', 'నాన్న', 'ఇల్లు']);
    await expect(page.getByRole('button', { name: /all/i })).toHaveCount(0);
    await expect(page.getByRole('radio', { checked: true })).toHaveCount(0);
    await expectNoViolations(page);

    await pick(page, /mean "mother"/, 'yes');
    await pick(page, /mean "father"/, 'yes');
    await expect(card(page, 3)).toHaveAttribute('aria-expanded', 'true');
    await pick(page, /mean "house"/, 'no');
    await expect(card(page, 4)).toBeFocused();
    await expect
      .poll(() => stub.sent.map((s) => [s.item, s.choice]))
      .toEqual([
        ['5', 'yes'],
        ['6', 'yes'],
        ['7', 'no'],
      ]);
  });

  test('takes the free text of an open question', async ({ page }) => {
    const stub = await moreCards(page);
    await card(page, 4).click();
    await expect(page.getByText('There is no wrong answer.')).toBeVisible();
    await expect(page.getByRole('radio')).toHaveCount(0);
    await expectNoViolations(page);
    await page.getByLabel('Your answer').fill('నమస్తే అండి');
    await button(page, 'Send this answer').click();
    await expect
      .poll(() => stub.sent)
      .toEqual([{ item: '8', kind: 'text', choice: null, text: 'నమస్తే అండి' }]);
  });

  test('answers the new cards with the keyboard alone', async ({ page }) => {
    const stub = await moreCards(page);

    // The spelling card opens first.
    for (const name of [/as koduku\?/, /as kodukhu\?/, /do you type most often/]) {
      await tab(page, group(page, name).getByRole('radio').first());
      await page.keyboard.press('Space');
      await page.keyboard.press('Enter');
    }
    await expect(card(page, 2)).toBeFocused();

    const radios = group(page, /natural way/).getByRole('radio');
    const at =
      (await radios.first().evaluate((n) => n.closest('label')!.textContent!.trim())) === 'no'
        ? 0
        : 1;
    await tab(page, radios.first());
    await page.keyboard.press('Space');
    if (at === 1) await page.keyboard.press('ArrowDown');
    await expect(radios.nth(at)).toBeChecked();
    // Enter on "no" goes to its field, and sends nothing.
    await page.keyboard.press('Enter');
    await expect(page.getByLabel(/What do you say instead/)).toBeFocused();
    expect(await sentState(page, 4)).toBeNull();
    await page.keyboard.type('sare');
    await tab(page, button(page, 'Save answer'));
    await page.keyboard.press('Enter');
    await expect(card(page, 3)).toBeFocused();

    for (const name of [/mean "mother"/, /mean "father"/, /mean "house"/]) {
      const first = group(page, name).getByRole('radio').first();
      await tab(page, first);
      await page.keyboard.press('Space');
      await page.keyboard.press('Enter');
    }
    await expect(card(page, 4)).toBeFocused();

    await tab(page, page.getByLabel('Your answer'));
    await page.keyboard.type('namaste');
    await tab(page, button(page, 'Send this answer'));
    await page.keyboard.press('Enter');
    await expect.poll(() => stub.sent.length).toBe(8);
  });

  test('keeps the answers of the new cards made offline', async ({ page, context: browser }) => {
    await moreCards(page);
    await page.route('**/api/v1/review/answers/*', (route) => route.abort('internetdisconnected'));
    await browser.setOffline(true);
    await pick(page, /as koduku\?/, 'yes');
    await card(page, 4).click();
    await page.getByLabel('Your answer').fill('namaste');
    await button(page, 'Send this answer').click();
    await expect.poll(() => page.evaluate(() => window.otReviewOutbox!.unsent.answers)).toBe(2);
  });

  test('reflows the new cards at 320 px', async ({ page }) => {
    await page.setViewportSize({ width: 320, height: 640 });
    await moreCards(page);
    const wide = () => page.evaluate(() => document.documentElement.scrollWidth);
    for (const at of [2, 3, 4]) {
      expect(await wide()).toBeLessThanOrEqual(320);
      await card(page, at).click();
    }
    expect(await wide()).toBeLessThanOrEqual(320);
  });

  const failedAlert = (page: Page) => alerts(page).filter({ hasText: /^Card / });
  const tab_ = (page: Page, name: 'Queue' | 'My answers') =>
    page.getByRole('navigation', { name: 'Views' }).getByRole('button', { name, exact: true });
  const unsentAnswers = (page: Page) => page.evaluate(() => window.otReviewOutbox!.unsent.answers);
  const tryAgain = (page: Page, name: string) => button(page, `Try again: ${name}`);

  test('goes offline in the middle, takes 3 answers, and sends all when back', async ({
    page,
    context: browser,
  }) => {
    const stub = await cards(page);
    let down = false;
    await page.route('**/api/v1/review/answers/*', (route) =>
      down ? route.abort('internetdisconnected') : route.fallback(),
    );
    await meaning(page).getByText('yes', { exact: true }).click();
    await expect.poll(() => stub.sent.length).toBe(1);
    await expect(page.getByText('Sent', { exact: true })).toBeVisible();

    down = true;
    await browser.setOffline(true);
    await expect(page.getByText('You are offline. Review needs a connection.')).toBeVisible();
    await page.getByText('casual', { exact: true }).click();
    await expect(card(page, 2)).toBeFocused();
    await page.getByText('తాతయ్య', { exact: true }).last().click();
    await expect(card(page, 3)).toBeFocused();
    await page.getByLabel('Your answer').fill('mava');
    await button(page, 'Send this answer').click();
    await expect.poll(() => unsentAnswers(page)).toBe(3);
    await expect(card(page, 1)).toContainText('Not sent');
    await expect(failedAlert(page)).toContainText('Not sent. No connection.');
    await expect(tryAgain(page, 'card 1')).toBeVisible();
    await expectNoViolations(page);

    down = false;
    await browser.setOffline(false);
    await expect.poll(() => unsentAnswers(page)).toBe(0);
    await expect(page.getByText('Not sent')).toHaveCount(0);
    await expect(failedAlert(page)).toHaveCount(0);
    expect(stub.sent.map((each) => each.item)).toEqual(['1', '2', '3', '4']);
  });

  test('says at the part that the answer was not sent, and sends it on "Try again"', async ({
    page,
  }) => {
    const stub = await cards(page);
    stub.refuse.push([503, 'internal']);
    await meaning(page).getByText('yes', { exact: true }).click();
    await expect(failedAlert(page)).toHaveText('Card 1: Not sent. The server did not answer.');
    await expect(page.getByText('Not sent. The server did not answer.').last()).toBeVisible();
    await expect(card(page, 1)).toContainText('Not sent');
    await expectNoViolations(page);

    await tryAgain(page, 'this answer').click();
    await expect(page.getByText('Sent', { exact: true })).toBeVisible();
    await expect(tryAgain(page, 'this answer')).toHaveCount(0);
    await expect(card(page, 1)).not.toContainText('Not sent');
    expect(stub.sent).toHaveLength(2);
    expect(stub.replaces).toEqual([null, null]);
  });

  test('tries again from the line of a closed card, and keeps the focus', async ({ page }) => {
    const stub = await cards(page);
    stub.refuse.push([503, 'internal']);
    await card(page, 2).click();
    await page.getByText('తాతయ్య', { exact: true }).last().click();
    await expect(card(page, 2)).toContainText('Not sent');
    await tryAgain(page, 'card 2').click();
    await expect(card(page, 2)).toBeFocused();
    await expect(card(page, 2)).toContainText('Done');
    expect(stub.sent).toHaveLength(2);
  });

  test('shows the progress and the time left', async ({ page }) => {
    await cards(page);
    const bar = page.getByRole('progressbar', { name: 'Cards answered' });
    await expect(page.getByText('0 of 3 cards answered. About 1 min left.')).toBeVisible();
    await expect(bar).toHaveAttribute('value', '0');
    await card(page, 2).click();
    await page.getByText('తాతయ్య', { exact: true }).last().click();
    await expect(page.getByText('1 of 3 cards answered. About 1 min left.')).toBeVisible();
    await expect(bar).toHaveAttribute('value', '1');
  });

  test('resumes on a second device at the first card with no answer', async ({ page, browser }) => {
    // Both devices read one set, which the answers change as the server does.
    const rows = items();
    const server = reviewSet({ items: rows });
    const open = async (device: Page) => {
      await cards(device, server);
      await device.route('**/api/v1/review/answers/*', (route) => {
        const { item_id, kind, choice, text } = route.request().postDataJSON();
        const key = route.request().url().split('/').pop()!;
        const row = rows.find((each) => each.item_id === item_id)!;
        row.state = 'sent';
        row.answer = { client_answer_id: key, kind, choice, text };
        return route.fallback();
      });
    };
    await open(page);
    await meaning(page).getByText('yes', { exact: true }).click();
    await page.getByText('casual', { exact: true }).click();
    await expect.poll(() => unsentAnswers(page)).toBe(0);

    const second = await browser.newContext();
    const device = await second.newPage();
    await open(device);
    await expect(card(device, 2)).toBeFocused();
    await expect(card(device, 2)).toHaveAttribute('aria-expanded', 'true');
    await expect(card(device, 1)).toContainText('Done');
    await second.close();
  });

  /** Card 2 has an answer that the team has not collected, and card 3 one that it has. */
  const answered = () => {
    const rows = items();
    rows[2] = {
      ...rows[2]!,
      state: 'sent',
      answer: { client_answer_id: 'k3', kind: 'choice', choice: 'తాతయ్య', text: null },
    };
    rows[3] = {
      ...rows[3]!,
      state: 'exported',
      answer: { client_answer_id: 'k4', kind: 'text', choice: null, text: 'mava' },
      comments: [{ client_comment_id: 'c1', text: 'also *maama*', exported: true }],
    };
    return reviewSet({ items: rows });
  };

  test('changes an answer in "My answers" before the export', async ({ page }) => {
    const stub = await cards(page, answered());
    await tab_(page, 'My answers').click();
    await expect(h1(page)).toHaveText('My answers');
    await expect(page).toHaveTitle('My answers - Other Tongue');
    await expect(tab_(page, 'My answers')).toHaveAttribute('aria-current', 'page');
    await expect(page.getByRole('listitem').filter({ hasText: 'Card' })).toHaveCount(2);
    await expect(card(page, 2)).toContainText('Your answer: తాతయ్య');
    await expect(card(page, 2)).toContainText('Change');
    await expect(card(page, 3)).toContainText('Final');
    await expectNoViolations(page);

    await card(page, 2).click();
    await expect(button(page, 'Skip')).toHaveCount(0);
    await page.getByText('తాతాయ్య', { exact: true }).click();
    await expect.poll(() => stub.sent.length).toBe(1);
    expect(stub.sent[0]!.choice).toBe('తాతాయ్య');
    expect(stub.replaces).toEqual(['k3']);
    // The card stays open: nothing else opens in "My answers".
    await expect(card(page, 2)).toHaveAttribute('aria-expanded', 'true');
    await expect(card(page, 2)).toContainText('Your answer: తాతాయ్య');
    await expect(page.getByText('Sent', { exact: true }).last()).toBeVisible();

    await tab_(page, 'Queue').click();
    await expect(h1(page)).toHaveText('Review queue');
    await expect(card(page, 1)).toHaveAttribute('aria-expanded', 'true');
  });

  test('adds a comment to a collected answer, which stays as it is', async ({ page }) => {
    await cards(page, answered());
    const comments: unknown[] = [];
    let status = 503;
    await page.route('**/api/v1/review/comments/*', (route) => {
      comments.push(route.request().postDataJSON());
      if (status >= 400) return route.fulfill({ status, json: { error: 'internal' } });
      const key = route.request().url().split('/').pop()!;
      return route.fulfill({ status, json: { client_comment_id: key, item_id: 'i4' } });
    });
    await tab_(page, 'My answers').click();
    await expect(card(page, 3)).toContainText('Add a comment');
    await card(page, 3).click();
    await expect(page.getByText('This answer is final. You cannot change it.')).toBeVisible();
    await expect(page.getByLabel('Your answer')).toBeDisabled();
    const list = page.getByRole('list', { name: 'Your comments' });
    await expect(list).toContainText('also *maama*');

    const field = page.getByLabel('Comment for the team (optional)');
    await field.fill('పెద్ద mama too');
    await button(page, 'Save comment').click();
    await expect(field).toHaveValue('');
    await expect(list).toContainText('Not sent. The server did not answer.');
    await expect(failedAlert(page)).toHaveText('Card 3: Not sent. The server did not answer.');
    await expect(list.locator('[lang="te"]')).toHaveText('పెద్ద');
    await expectNoViolations(page);

    status = 201;
    await tryAgain(page, 'this comment').click();
    await expect(list).not.toContainText('Not sent');
    expect(comments).toHaveLength(2);
    expect(comments[1]).toEqual(comments[0]);
  });

  test('says when there is no answer yet', async ({ page }) => {
    await cards(page);
    await tab_(page, 'My answers').click();
    await expect(page.getByText('You have no answers in this set yet.')).toBeVisible();
    await expectNoViolations(page);
  });

  test('puts an Undo by the focus when the skipped card is out of view', async ({ page }) => {
    await page.setViewportSize({ width: 360, height: 600 });
    await cards(page);
    await card(page, 3).click();
    await button(page, 'Skip').click();
    // The next card with no answer is above the skipped one.
    await expect(card(page, 1)).toBeFocused();
    await expect(button(page, 'Undo card 3')).toBeInViewport({ ratio: 1 });
    await button(page, 'Undo card 3').click();
    await expect(card(page, 3)).toBeFocused();
    await expect(page.getByRole('button', { name: /^Undo/ })).toHaveCount(0);
  });

  test('says that the set closed, and keeps the focus', async ({ page }) => {
    const stub = await cards(page);
    stub.refuse.push([409, 'set_closed']);
    await page.route('**/api/v1/review/answers/*', (route) => {
      stub.set.body = reviewSet({ closed: true });
      return route.fallback();
    });
    await meaning(page).getByRole('radio').first().focus();
    await page.keyboard.press('Space');
    await page.keyboard.press('Enter');
    await expect(
      page.getByRole('status').filter({ hasText: 'This question set is closed.' }).first(),
    ).toBeVisible();
    await expect(page.getByText('Not sent. This question set is closed.').last()).toBeVisible();
    await expect(card(page, 1)).toBeFocused();
    await expectNoViolations(page);
  });

  test('reflows at 320 px', async ({ page }) => {
    await page.setViewportSize({ width: 320, height: 640 });
    await cards(page);
    await expect(card(page, 1)).toBeVisible();
    await page.getByText('Other. I will write it.').last().click();
    const wide = await page.evaluate(() => document.documentElement.scrollWidth);
    expect(wide).toBeLessThanOrEqual(320);
  });
});
