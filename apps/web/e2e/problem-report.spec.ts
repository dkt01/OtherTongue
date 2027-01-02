// The problem report form (docs/specs/problem-report.md section 5; design/OtherTongue-6l7.38,
// option B), with a pretend API.
import AxeBuilder from '@axe-core/playwright';
import { expect, test, type Locator, type Page, type Route } from '@playwright/test';
import { DESKTOP, h1, openHome, PHONE } from './lib/course';
import {
  button,
  expectStep,
  heading,
  LESSON_ID,
  openLesson,
  passWords,
  press,
  storedEvents,
} from './lib/lesson';
import { atRest } from './lib/motion';
import { waitForServiceWorker } from './lib/service-worker';
import { E2E_USER, SIGNED_OUT } from './lib/signed-in';

const TAGS = ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa'];
const API = '**/api/v1/problem-reports';
const TEXT = 'The English for “కొంచెం నెమ్మదిగా” sounds too formal.';
const OFFLINE = 'Connect to the internet to send this report.';
const UNCONFIRMED = 'We could not confirm that your report was sent.';

const entry = (page: Page) => page.getByRole('button', { name: 'Report a problem' });
const sheet = (page: Page) => page.getByRole('dialog', { name: 'Report a problem' });
const field = (page: Page) => sheet(page).getByLabel('What happened?');
const category = (page: Page, name = 'Mistake in lessons or words') =>
  sheet(page).getByRole('radio', { name });
const send = (page: Page) => sheet(page).getByRole('button', { name: 'Send public report' });
const check = (page: Page) => sheet(page).getByRole('button', { name: 'Check or send report' });

/** Presses Tab until the control has the focus, which proves that the keyboard reaches it. */
async function tabUntil(page: Page, control: Locator) {
  for (let presses = 0; presses < 60; presses++) {
    await page.keyboard.press('Tab');
    if (await control.evaluate((el) => el === document.activeElement)) return;
  }
  await expect(control).toBeFocused();
}

async function violations(page: Page) {
  const found = await new AxeBuilder({ page: await atRest(page) }).withTags(TAGS).analyze();
  return found.violations.flatMap((v) => v.nodes.map((n) => `${v.id}: ${n.target.join(' ')}`));
}

interface Reply {
  status: number;
  json?: unknown;
  headers?: Record<string, string>;
}

/** Answers the report route with these replies in turn. Gives the bodies that arrived. */
async function mock(page: Page, ...replies: (Reply | 'lost')[]) {
  const bodies: Record<string, string>[] = [];
  await page.route(API, async (route: Route) => {
    bodies.push(route.request().postDataJSON() as Record<string, string>);
    const reply = replies.shift() ?? { status: 201, json: { issue_number: 42 } };
    if (reply === 'lost') await route.abort('connectionreset');
    else await route.fulfill(reply);
  });
  return bodies;
}

const refusal = (status: number, error: string, headers?: Record<string, string>): Reply => ({
  status,
  json: { error },
  headers,
});

async function openForm(page: Page, path = '/settings') {
  await openHome(page);
  if (path !== '/') await page.goto(path);
  await entry(page).click();
  await expect(sheet(page)).toBeVisible();
}

async function fill(page: Page, text = TEXT) {
  await category(page).check();
  await field(page).fill(text);
}

test.describe('with nobody signed in', () => {
  test.use({ storageState: SIGNED_OUT, serviceWorkers: 'block' });

  test('no screen offers a report', async ({ page }) => {
    for (const path of ['/help', '/welcome', '/dictionary']) {
      await page.goto(path);
      await expect(h1(page)).toBeVisible();
      await expect(entry(page)).toHaveCount(0);
    }
  });
});

// `page.route` sees no request of a service worker.
test.describe('with the pretend API', () => {
  test.use({ serviceWorkers: 'block', viewport: PHONE });

  test('a report from a lesson reaches the API and links to the issue', async ({ page }) => {
    const bodies = await mock(page);
    await openHome(page);
    await page.getByRole('link', { name: 'Open lesson 1' }).click();
    await expect(page).toHaveURL(/\/lesson\//);
    const lessonId = new URL(page.url()).pathname.split('/')[2]!;
    const title = await h1(page).innerText();
    await entry(page).click();

    await expect(sheet(page).getByRole('heading', { name: 'Report a problem' })).toBeFocused();
    await expect(sheet(page)).toContainText(`You were on: ${title} (${lessonId})`);
    await expect(sheet(page)).toContainText('Your report goes to GitHub, where anyone can read');
    await expect(sheet(page).getByRole('link', { name: /^Privacy note/ })).toHaveAttribute(
      'target',
      '_blank',
    );
    await expect(
      sheet(page).getByRole('link', { name: /^Report a security problem/ }),
    ).toHaveAttribute('href', /SECURITY\.md#report-a-vulnerability$/);
    expect(await violations(page)).toEqual([]);

    await fill(page);
    // What is sent shows before Send.
    const sent = sheet(page).locator('dl');
    await expect(sent).toContainText('Mistake in lessons or words');
    await expect(sent).toContainText(lessonId);
    await expect(sent).toContainText(/App build\s*\d+/);
    expect(bodies).toEqual([]);
    await send(page).click();

    const done = sheet(page).getByRole('heading', { name: 'Report sent' });
    await expect(done).toBeFocused();
    await expect(sheet(page).getByRole('link', { name: /issue 42/ })).toHaveAttribute(
      'href',
      'https://github.com/dkt01/OtherTongue/issues/42',
    );
    expect(bodies).toEqual([
      {
        submission_id: expect.stringMatching(/^[0-9a-f]{8}-[0-9a-f]{4}-7/),
        category: 'content_error',
        text: TEXT,
        screen: 'lesson',
        lesson_id: lessonId,
      },
    ]);
    expect(await violations(page)).toEqual([]);

    await sheet(page).getByRole('button', { name: 'Back to the lesson' }).click();
    await expect(sheet(page)).toHaveCount(0);
    await expect(entry(page)).toBeFocused();
    await expect(h1(page)).toHaveText(title);
  });

  test('the keyboard alone sends a report, and Escape discards the draft', async ({ page }) => {
    const bodies = await mock(page);
    await openHome(page);
    await tabUntil(page, entry(page));
    await page.keyboard.press('Enter');
    await expect(sheet(page)).toBeVisible();
    await tabUntil(page, field(page));
    await page.keyboard.type('A draft');
    await page.keyboard.press('Escape');
    await expect(sheet(page)).toHaveCount(0);
    await expect(entry(page)).toBeFocused();

    await page.keyboard.press('Enter');
    await expect(field(page)).toHaveValue('');
    await tabUntil(page, category(page, 'App problem'));
    await page.keyboard.press('Space');
    await page.keyboard.press('ArrowDown');
    await expect(category(page)).toBeChecked();
    await page.keyboard.press('Tab');
    await expect(field(page)).toBeFocused();
    await page.keyboard.type('Wrong word');
    await page.keyboard.press('Tab');
    await expect(send(page)).toBeFocused();
    await page.keyboard.press('Enter');
    await expect(sheet(page).getByRole('heading', { name: 'Report sent' })).toBeFocused();
    expect(bodies).toMatchObject([{ screen: 'lessons', text: 'Wrong word' }]);
  });

  test('a missing field takes the focus and sends nothing', async ({ page }) => {
    const bodies = await mock(page);
    await openForm(page);
    await send(page).click();
    await expect(category(page, 'App problem')).toBeFocused();
    await expect(sheet(page)).toContainText('Choose what kind of problem it is.');
    // Each error text has the alert icon, which is a decoration.
    const icon = (id: string) => sheet(page).locator(`#${id} svg[aria-hidden="true"]`);
    await expect(icon('report-category-error')).toHaveCount(1);
    await category(page).check();
    await send(page).click();
    await expect(field(page)).toBeFocused();
    await expect(icon('report-text-error')).toHaveCount(1);
    await expect(field(page)).toHaveAttribute('aria-invalid', 'true');
    await expect(field(page)).toHaveAccessibleDescription(/Write a message of 1 to 2,000/);
    expect(await violations(page)).toEqual([]);
    expect(bodies).toEqual([]);
  });

  test('a Telugu message has lang="te"', async ({ page }) => {
    await openForm(page);
    await field(page).fill('కొంచెం నెమ్మదిగా మాట్లాడండి');
    await expect(field(page)).toHaveAttribute('lang', 'te');
    await field(page).fill(TEXT);
    await expect(field(page)).not.toHaveAttribute('lang');
  });

  test('offline, the draft stays in memory and only Send sends it', async ({ page, context }) => {
    const bodies = await mock(page);
    await openForm(page);
    await fill(page);
    await context.setOffline(true);
    await expect(sheet(page)).toContainText(OFFLINE);
    await expect(send(page)).toHaveAttribute('aria-disabled', 'true');
    await expect(send(page)).toHaveAccessibleDescription(new RegExp(OFFLINE));
    await field(page).fill(`${TEXT} Secret draft words.`);
    // A press on the unavailable button sends nothing.
    await send(page).click({ force: true });
    expect(await violations(page)).toEqual([]);

    const stored = await page.evaluate(async () => {
      const found = [JSON.stringify(localStorage), JSON.stringify(sessionStorage)];
      for (const { name } of await indexedDB.databases()) {
        const db = await new Promise<IDBDatabase>((done, fail) => {
          const request = indexedDB.open(name!);
          request.onsuccess = () => done(request.result);
          request.onerror = () => fail(request.error);
        });
        for (const store of db.objectStoreNames) {
          const rows = db.transaction(store).objectStore(store).getAll();
          await new Promise((done) => (rows.onsuccess = done));
          found.push(JSON.stringify(rows.result));
        }
        db.close();
      }
      return found.join('\n');
    });
    expect(stored).not.toContain('Secret draft words');

    await context.setOffline(false);
    await expect(sheet(page)).not.toContainText(OFFLINE);
    await expect(field(page)).toHaveValue(`${TEXT} Secret draft words.`);
    expect(bodies).toEqual([]);
    await send(page).click();
    await expect(sheet(page).getByRole('heading', { name: 'Report sent' })).toBeVisible();
    expect(bodies).toHaveLength(1);
  });

  test('refused private text and a service refusal keep the draft', async ({ page }) => {
    const bodies = await mock(
      page,
      refusal(422, 'private_report_text'),
      refusal(503, 'report_unavailable'),
    );
    await openForm(page);
    await fill(page);
    await send(page).click();
    const message = sheet(page).locator('#report-message');
    await expect(message).toContainText('Your message seems to have private details');
    await expect(message).toBeFocused();
    await expect(field(page)).toHaveAttribute('aria-invalid', 'true');
    await expect(field(page)).toHaveAccessibleDescription(/private details/);
    await expect(field(page)).toBeEditable();
    expect(await violations(page)).toEqual([]);

    await send(page).click();
    await expect(message).toContainText('We could not send your report. Try again later.');
    await expect(field(page)).toHaveValue(TEXT);
    await send(page).click();
    await expect(sheet(page).getByRole('heading', { name: 'Report sent' })).toBeVisible();
    expect(new Set(bodies.map((body) => body.submission_id)).size).toBe(3);
  });

  test('a request limit keeps the draft and the ID for after the wait', async ({ page }) => {
    const bodies = await mock(page, refusal(429, 'rate_limited', { 'Retry-After': '2' }));
    await openForm(page);
    await fill(page);
    await send(page).click();
    await expect(sheet(page)).toContainText('The report limit is reached. Try again in 2 seconds.');
    await expect(send(page)).toHaveAttribute('aria-disabled', 'true');
    await expect(sheet(page).getByRole('status').getByText('You can try again now.')).toBeVisible();
    await expect(sheet(page)).not.toContainText('The report limit is reached.');
    await send(page).click();
    await expect(sheet(page).getByRole('heading', { name: 'Report sent' })).toBeVisible();
    expect(bodies[1]).toEqual(bodies[0]);
  });

  test('a lost connection and a pending request give a check with the same ID', async ({
    page,
  }) => {
    const bodies = await mock(page, 'lost', refusal(409, 'report_pending'));
    await openForm(page);
    await fill(page);
    await send(page).click();
    await expect(sheet(page)).toContainText(UNCONFIRMED);
    await expect(field(page)).not.toBeEditable();
    await expect(category(page)).toBeDisabled();
    expect(await violations(page)).toEqual([]);
    await check(page).click();
    await expect(sheet(page)).toContainText('Your report is still being sent. Check again soon.');
    await check(page).click();
    await expect(sheet(page).getByRole('heading', { name: 'Report sent' })).toBeVisible();
    expect(bodies).toHaveLength(3);
    expect(bodies[1]).toEqual(bodies[0]);
    expect(bodies[2]).toEqual(bodies[0]);
  });

  test('an unknown outcome offers no new send', async ({ page }) => {
    await mock(page, refusal(503, 'report_outcome_unknown'));
    await openForm(page);
    await fill(page);
    await send(page).click();
    await expect(sheet(page)).toContainText(
      'Check the public issue list before you create a new report.',
    );
    await expect(sheet(page).getByRole('link', { name: /public issue list/ })).toBeVisible();
    await expect(sheet(page).getByRole('button', { name: /send/i })).toHaveCount(0);
    expect(await violations(page)).toEqual([]);
  });

  test('an ended session clears the draft and leads to sign-in', async ({ page }) => {
    await mock(page, refusal(401, 'unauthenticated'));
    await openForm(page);
    await fill(page);
    await page.route('**/api/v1/auth/session', (route) =>
      route.fulfill({ status: 401, json: { error: 'unauthenticated' } }),
    );
    await send(page).click();
    await expect(sheet(page)).toContainText(
      'Sign in again to send a report. Your draft will be cleared.',
    );
    await expect(field(page)).toHaveCount(0);
    await sheet(page).getByRole('button', { name: 'Sign in' }).click();
    await expect(page).toHaveURL('/sign-in');
    await expect(sheet(page)).toHaveCount(0);
    await expect(h1(page)).toHaveText(/Sign in/);
  });

  test('a sign-in check that finds a good session or no answer says so', async ({ page }) => {
    await mock(page, refusal(401, 'unauthenticated'));
    await openForm(page);
    await fill(page);
    await send(page).click();
    await page.route('**/api/v1/auth/session', (route) => route.abort('connectionreset'));
    const signIn = sheet(page).getByRole('button', { name: 'Sign in' });
    await signIn.click();
    await expect(sheet(page).getByRole('status').first()).toContainText(
      'We could not check your sign-in. Try again.',
    );
    await page.unroute('**/api/v1/auth/session');
    await page.route('**/api/v1/auth/session', (route) =>
      route.fulfill({
        status: 200,
        json: { user_id: E2E_USER.userId, username: E2E_USER.username },
      }),
    );
    await signIn.click();
    await expect(sheet(page)).toContainText('You are still signed in.');
    await expect(field(page)).toHaveValue('');
    await expect(send(page)).toBeVisible();
  });

  test('a sign-out in another tab closes the form', async ({ page, context }) => {
    await openForm(page);
    await fill(page);
    const other = await context.newPage();
    await openHome(other);
    await other.goto('/settings');
    // The sync state loads late and moves the button (bead OtherTongue-bgpc).
    await expect(other.locator('.syncpanel')).toBeVisible();
    await other.getByRole('button', { name: 'Sign out' }).click();
    await expect(h1(other)).toHaveText('Sign in');
    await expect(sheet(page)).toHaveCount(0);
    await expect(entry(page)).toHaveCount(0);
  });

  test('in a lesson, "Back" closes the form and keeps the step', async ({ page }) => {
    await openLesson(page);
    const closes = async () => {
      await entry(page).click();
      await expect(sheet(page)).toBeVisible();
      await page.goBack();
      await expect(sheet(page)).toHaveCount(0);
      await expect(entry(page)).toBeFocused();
    };
    await press(page, 'Start lesson');
    await closes();
    await expect(page.getByRole('dialog')).toHaveCount(0);
    await expectStep(page, 1, 'New words');
    // "Back" still asks on step 1.
    await page.goBack();
    await expect(page.getByRole('dialog', { name: 'Leave this lesson?' })).toBeVisible();
    await press(page, 'Keep learning');

    await passWords(page);
    await press(page, 'Continue');
    await expectStep(page, 3, 'Choose the meaning');
    const events = (await storedEvents(page)).length;
    await closes();
    await expectStep(page, 3, 'Choose the meaning');
    // Not a hint: the step was not left.
    await expect(button(page, 'Back')).toHaveAccessibleDescription(
      'Back before you answer counts as a hint.',
    );
    expect(await storedEvents(page)).toHaveLength(events);
  });

  test('on the start screen of a lesson, "Back" leaves and ends the form', async ({ page }) => {
    await openLesson(page);
    // Go to the lesson from home inside the app, so that "Back" is not a load of another page.
    await page.goto('/');
    await page.getByRole('link', { name: 'Open lesson 1' }).click();
    await expect(page).toHaveURL(`/lesson/${LESSON_ID}`);
    await entry(page).click();
    await expect(sheet(page)).toBeVisible();
    await page.goBack();
    await expect(heading(page)).toHaveText('Learn');
    await expect(sheet(page)).toHaveCount(0);
    await page.goForward();
    await expect(page).toHaveURL(`/lesson/${LESSON_ID}`);
    await expect(sheet(page)).toHaveCount(0);
  });

  /**
   * Keeps the lesson player in its loading screen until the returned function runs: an open write
   * transaction on the active-pack pointer makes the read of the lesson wait.
   */
  async function holdLesson(page: Page) {
    await page.evaluate(async () => {
      const request = indexedDB.open('ot-content');
      const db = await new Promise<IDBDatabase>((done) => {
        request.onsuccess = () => done(request.result);
      });
      const store = db.transaction('activePacks', 'readwrite').objectStore('activePacks');
      let held = true;
      // A transaction stays open while it has a request.
      const again = () => {
        if (held) store.count().onsuccess = again;
        else db.close();
      };
      again();
      Object.assign(window, { otRelease: () => (held = false) });
    });
    return () => page.evaluate(() => (window as unknown as { otRelease(): void }).otRelease());
  }

  /** Goes from home into the lesson, which then stays in its loading screen. */
  async function openLoadingLesson(page: Page) {
    await openLesson(page);
    await page.goto('/');
    // The home screen reads the same pack, so the hold starts after it.
    const link = page.getByRole('link', { name: 'Open lesson 1' });
    await expect(link).toBeVisible();
    const release = await holdLesson(page);
    await link.click();
    await expect(page.getByText('Loading lesson…')).toBeVisible();
    return release;
  }

  test('a form opened while the lesson loads stays, with its draft', async ({ page }) => {
    const release = await openLoadingLesson(page);
    await entry(page).click();
    await fill(page);
    await release();
    await expect(page.locator('button', { hasText: 'Start lesson' })).toBeVisible();
    await expect(sheet(page)).toBeVisible();
    await expect(field(page)).toHaveValue(TEXT);
    await expect(category(page)).toBeChecked();
    // The focus goes back to the button of the start screen.
    await sheet(page).getByRole('button', { name: 'Close' }).click();
    await expect(sheet(page)).toHaveCount(0);
    await expect(entry(page)).toBeFocused();
  });

  test('a press while the lesson loads opens the form on the next screen', async ({ page }) => {
    const release = await openLoadingLesson(page);
    // The form does not arrive before the start screen shows.
    let arrive = () => {};
    const arrived = new Promise<void>((done) => (arrive = done));
    await page.route('**/ReportSheet*.js', async (route) => {
      await arrived;
      await route.continue();
    });
    const asked = page.waitForRequest('**/ReportSheet*.js');
    await entry(page).click();
    await asked;
    await release();
    await expect(page.getByRole('button', { name: 'Start lesson' })).toBeVisible();
    const title = await h1(page).innerText();
    arrive();
    // The place is the screen at the time the form arrives, with the lesson.
    await expect(sheet(page)).toContainText(`You were on: ${title} (${LESSON_ID})`);
  });

  const notOpened = (page: Page) =>
    page.getByRole('alert').filter({ hasText: 'We could not open the form. Try again.' });

  test('the alert of a form that did not load ends with its screen', async ({ page }) => {
    await openLesson(page);
    await page.route('**/ReportSheet*.js', (route) => route.abort('connectionreset'));
    await entry(page).click();
    await expect(notOpened(page)).toBeVisible();
    await press(page, 'Start lesson');
    await expectStep(page, 1, 'New words');
    await expect(entry(page)).toBeVisible();
    await expect(notOpened(page)).toHaveCount(0);
  });

  test('a form that fails to load after the screen changed says so there', async ({ page }) => {
    const release = await openLoadingLesson(page);
    let fail = () => {};
    const failed = new Promise<void>((done) => (fail = done));
    await page.route('**/ReportSheet*.js', async (route) => {
      await failed;
      await route.abort('connectionreset');
    });
    const asked = page.waitForRequest('**/ReportSheet*.js');
    await entry(page).click();
    await asked;
    await release();
    await expect(page.getByRole('button', { name: 'Start lesson' })).toBeVisible();
    fail();
    await expect(notOpened(page)).toBeVisible();
  });

  for (const [width, height, keyboard] of [
    [320, 640, 300],
    [640, 320, 0],
    [320, 256, 0],
  ] as const) {
    test(`at 200% text, the form is usable at ${width}x${height}, keyboard ${keyboard}`, async ({
      page,
    }) => {
      await page.setViewportSize({ width, height });
      await openForm(page);
      await page.addStyleTag({ content: 'html { font-size: 200% }' });
      await sheet(page).evaluate(
        (dialog, px) => dialog.style.setProperty('--keyboard', `${px}px`),
        keyboard,
      );
      const title = (await sheet(page).getByRole('heading', { level: 2 }).boundingBox())!;
      const close = (await sheet(page).getByRole('button', { name: 'Close' }).boundingBox())!;
      expect(close.x).toBeGreaterThanOrEqual(title.x + title.width);
      expect(close.y).toBeLessThan(title.y + title.height);
      // The header does not cover the control: a point at its middle hits the control.
      for (const control of [category(page), field(page), send(page)]) {
        await control.focus();
        await control.evaluate((el) => el.scrollIntoView({ block: 'nearest' }));
        await expect(control).toBeInViewport();
        expect(
          await control.evaluate((el) => {
            const box = el.getBoundingClientRect();
            const sheetBox = el.closest('dialog')!.getBoundingClientRect();
            const top = Math.max(box.top, sheetBox.top);
            const bottom = Math.min(box.bottom, sheetBox.bottom);
            return el.contains(
              document.elementFromPoint(box.left + box.width / 2, (top + bottom) / 2),
            );
          }),
        ).toBe(true);
      }
      // At the end of the form, the header is gone.
      await sheet(page).evaluate((dialog) => (dialog.scrollTop = dialog.scrollHeight));
      await expect(sheet(page).getByRole('heading', { level: 2 })).not.toBeInViewport();
    });
  }

  test('in a tall sheet, the header stays while the form scrolls', async ({ page }) => {
    await openForm(page);
    await sheet(page).evaluate((dialog) => (dialog.scrollTop = dialog.scrollHeight));
    await expect(sheet(page).getByRole('button', { name: 'Close' })).toBeInViewport({ ratio: 1 });
    // A choice that takes the focus comes into view with its whole box below the header. A
    // browser can bring a control that takes the focus only to the nearest edge. This scroll
    // does the same.
    await category(page, 'App problem').evaluate((el) => {
      el.focus({ preventScroll: true });
      el.scrollIntoView({ block: 'nearest' });
    });
    const bar = (await sheet(page).locator('.bar').boundingBox())!;
    const box = (await sheet(page).locator('label.option').first().boundingBox())!;
    expect(box.y).toBeGreaterThanOrEqual(bar.y + bar.height);
  });

  test('each signed-in screen has the entry, with its screen name', async ({ page }) => {
    await openHome(page);
    for (const [path, screen] of [
      ['/', 'Lessons'],
      ['/script', 'Script'],
      ['/you', 'Other'],
      ['/progress', 'Other'],
      ['/settings', 'Settings'],
      ['/help', 'Other'],
      ['/dictionary', 'Dictionary'],
      ['/email', 'Other'],
    ]) {
      await page.goto(path!);
      await entry(page).click();
      await expect(sheet(page)).toContainText(`You were on: ${screen}`);
      await sheet(page).getByRole('button', { name: 'Close' }).click();
    }
  });

  test('on a wide screen, the form is a panel on the right', async ({ page }) => {
    await page.setViewportSize(DESKTOP);
    await openForm(page);
    const box = (await sheet(page).boundingBox())!;
    expect(box.x + box.width).toBeCloseTo(DESKTOP.width, 0);
    expect(box.width).toBeLessThanOrEqual(26 * 16 + 2);
    expect(box.height).toBeCloseTo(DESKTOP.height, 0);
    // A side panel has an edge at its left and no round corner.
    await expect(sheet(page)).toHaveCSS('border-left-width', '2px');
    await expect(sheet(page)).toHaveCSS('border-top-width', '0px');
    await expect(sheet(page)).toHaveCSS('border-top-left-radius', '0px');
    expect(await violations(page)).toEqual([]);
  });

  // docs/design-standard/components/feedback.md, "Sheet and side panel".
  test('on a phone, the form is a sheet at the bottom edge with round top corners', async ({
    page,
  }) => {
    await openForm(page);
    const box = (await sheet(page).boundingBox())!;
    expect(box.x).toBe(0);
    expect(box.width).toBe(PHONE.width);
    expect(box.y + box.height).toBeCloseTo(PHONE.height, 0);
    expect(box.height).toBeLessThanOrEqual(PHONE.height * 0.94 + 1);
    await expect(sheet(page)).toHaveCSS('border-top-width', '2px');
    await expect(sheet(page)).toHaveCSS('border-left-width', '0px');
    await expect(sheet(page)).toHaveCSS('border-top-left-radius', '22px');
    await expect(sheet(page)).toHaveCSS('border-top-right-radius', '22px');
    await expect(sheet(page)).toHaveCSS('border-bottom-left-radius', '0px');
    // A choice is a round box, and the box is the target. Only the chosen box has the edge of the
    // main color, and bold text.
    await category(page).check();
    const chosen = sheet(page).locator('label', { hasText: 'Mistake in lessons or words' });
    const other = sheet(page).locator('label', { hasText: 'App problem' });
    for (const choice of [chosen, other]) {
      await expect(choice).toHaveCSS('border-top-left-radius', '14px');
      await expect(choice).toHaveCSS('border-top-width', '2px');
      expect((await choice.boundingBox())!.height).toBeGreaterThanOrEqual(44);
    }
    const edge = (choice: Locator) =>
      choice.evaluate((label) => getComputedStyle(label).borderTopColor);
    expect(await edge(chosen)).not.toBe(await edge(other));
    await expect(chosen).toHaveCSS('font-weight', '700');
    await expect(other).toHaveCSS('font-weight', '400');
    // The main button is large, and as wide as the form.
    const button = (await send(page).boundingBox())!;
    const text = (await field(page).boundingBox())!;
    expect(button.height).toBeGreaterThanOrEqual(56);
    expect(button.width).toBeCloseTo(text.width, 0);
    await expect(sheet(page).getByRole('button', { name: 'Close' })).toHaveCSS(
      'border-top-left-radius',
      '999px',
    );
  });

  // A main page (`.path`) and a lesson (`.lesson`) have different rules for a dialog and its parts.
  test('the form has one look in a main page and in a lesson', async ({ page }) => {
    const look = () =>
      sheet(page).evaluate((dialog) => {
        const read = (element: Element, ...properties: string[]) =>
          properties.map((property) => getComputedStyle(element).getPropertyValue(property));
        const part = (selector: string) => dialog.querySelector(selector)!;
        return {
          sheet: read(dialog, 'display', 'padding-top', 'border-top-width', 'max-width'),
          title: read(part('h2'), 'font-size', 'font-weight', 'margin-top', 'line-height'),
          close: read(part('.bar button'), 'min-height', 'border-top-width', 'font-weight'),
          text: read(part('form > p'), 'margin-top', 'font-size'),
          field: read(part('textarea'), 'border-top-width', 'line-height', 'padding-left'),
          send: read(part('button[type="submit"]'), 'min-height', 'font-size', 'margin-top'),
          link: read(part('.links a'), 'min-height', 'text-underline-offset'),
          icon: read(part('.error .icon'), 'width', 'fill', 'stroke-width'),
        };
      });
    await openForm(page);
    // A send with no category shows an error text, which has an icon.
    await send(page).click();
    const inPage = await look();
    expect(inPage.sheet).toEqual(['block', '0px', '2px', '100%']);
    expect(inPage.title).toEqual(['18px', '700', '8px', '23.4px']);
    await page.goto('/');
    await page.getByRole('link', { name: 'Open lesson 1' }).click();
    await expect(page).toHaveURL(/\/lesson\//);
    // While the lesson loads, the page has another entry, which the start screen replaces.
    await expect(page.getByRole('button', { name: 'Start lesson' })).toBeVisible();
    await entry(page).click();
    await expect(sheet(page)).toBeVisible();
    await send(page).click();
    expect(await look()).toEqual(inPage);
  });

  for (const colorScheme of ['light', 'dark'] as const) {
    test(`the form has no axe violations in the ${colorScheme} theme`, async ({ page }) => {
      await page.emulateMedia({ colorScheme });
      await openForm(page);
      // The error of a field, then a chosen category and a message.
      await send(page).click();
      await expect(sheet(page)).toContainText('Choose what kind of problem it is.');
      expect(await violations(page)).toEqual([]);
      await fill(page);
      expect(await violations(page)).toEqual([]);
    });
  }

  test('with 200% text on a narrow phone, nothing is cut off at the side', async ({ page }) => {
    await page.setViewportSize({ width: 320, height: 640 });
    await openForm(page);
    await page.addStyleTag({ content: 'html { font-size: 200% }' });
    await fill(page);
    const over = await sheet(page).evaluate((dialog) =>
      [...dialog.querySelectorAll('*')]
        .filter((el) => el.getBoundingClientRect().right > dialog.getBoundingClientRect().right + 1)
        .map((el) => el.tagName),
    );
    expect(over).toEqual([]);
    await send(page).scrollIntoViewIfNeeded();
    await expect(send(page)).toBeInViewport();
  });
});

test('after a start offline, the form opens and Send is not available', async ({
  page,
  context,
}) => {
  await page.setViewportSize(PHONE);
  await openHome(page);
  await waitForServiceWorker(page);
  await context.setOffline(true);
  await page.goto('/settings');
  await entry(page).click();
  await expect(sheet(page)).toContainText(OFFLINE);
  await fill(page);
  await expect(send(page)).toHaveAttribute('aria-disabled', 'true');
});
