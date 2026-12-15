// The focus rules of design/OtherTongue-6l7.32, "Focus order", and keyboard-only use, on the phone
// and the wide layout. These tests run in Chromium and in Firefox (build requirement 11).
import { expect, test, type Locator, type Page } from '@playwright/test';
import { addEvents, completed, DESKTOP, h1, link, openHome, PHONE, row, tab } from './lib/course';
import { storedSetting } from './lib/lesson';

const lessonHeading = (page: Page, level: 1 | 2, name: string) =>
  page.getByRole('heading', { level, name, exact: true });
const button = (page: Page, name: string) => page.getByRole('button', { name, exact: true });

/** Presses Tab until `target` has the focus. Fails if the keyboard cannot reach it. */
async function tabTo(page: Page, target: Locator) {
  for (let i = 0; i < 40; i++) {
    await page.keyboard.press('Tab');
    if (await target.evaluate((el) => el === document.activeElement)) return;
  }
  await expect(target).toBeFocused();
}

const tabsAreFirst = (page: Page) =>
  page.evaluate(() => {
    const nav = document.querySelector('nav')!;
    const main = document.querySelector('main')!;
    return !!(nav.compareDocumentPosition(main) & Node.DOCUMENT_POSITION_FOLLOWING);
  });

/** Runs in the page after a failed test. It gives the address, the load times and the script loads. */
function readLoadTimes() {
  return {
    url: location.href,
    timeOrigin: Math.round(performance.timeOrigin),
    msSinceNavigation: Math.round(performance.now()),
    scripts: performance
      .getEntriesByType('resource')
      .filter((entry) => entry.name.endsWith('.js'))
      .map((entry) => ({
        file: entry.name.split('/').pop(),
        start: Math.round(entry.startTime),
        duration: Math.round(entry.duration),
      })),
  };
}

/** Runs in the page after a failed test. It gives the rows of the settings database. It does not create it. */
async function readDatabase() {
  const wait = <R>(request: IDBRequest<R>) =>
    new Promise<R>((resolve, reject) => {
      request.onsuccess = () => resolve(request.result);
      request.onerror = () => reject(request.error);
    });
  const databases = await indexedDB.databases();
  let settings: unknown = 'no ot-settings database';
  if (databases.some((db) => db.name === 'ot-settings')) {
    const db = await wait(indexedDB.open('ot-settings'));
    const stores = [...db.objectStoreNames];
    const rows: unknown = stores.includes('kv')
      ? await wait(db.transaction('kv').objectStore('kv').getAll())
      : 'no kv store';
    settings = { version: db.version, rows };
    db.close();
  }
  return { databases, settings };
}

// A trace of a failure, in test-results/ (bead OtherTongue-zodj). Local runs only: CI does not upload
// that folder, and a trace there would change the timing of the race under study. No screenshots, to
// add less load.
test.use(
  process.env.CI
    ? {}
    : { trace: { mode: 'retain-on-failure', screenshots: false, snapshots: true } },
);

test.describe('phone', () => {
  test.use({ viewport: PHONE });

  test('a lesson opens as its own page, and "Back to list" returns to its row', async ({
    page,
  }) => {
    await openHome(page);
    // The first load moves no focus.
    await expect(page.locator('body')).toBeFocused();

    await tabTo(page, row(page, 'Older sister'));
    await page.keyboard.press('Enter');
    await expect(lessonHeading(page, 1, 'Older sister')).toBeFocused();
    await expect(page).toHaveTitle('Older sister - Other Tongue');
    await expect(row(page, 'Older sister')).toHaveCount(0);
    await expect(button(page, 'English')).toBeVisible();

    await tabTo(page, button(page, 'Back to list'));
    await page.keyboard.press('Tab');
    await page.keyboard.press('Shift+Tab');
    await page.keyboard.press('Enter');
    await expect(row(page, 'Older sister')).toBeFocused();
    await expect(page).toHaveURL('/');

    // The browser "Back" works like the button.
    await page.keyboard.press('Enter');
    await expect(lessonHeading(page, 1, 'Older sister')).toBeFocused();
    await page.goBack();
    await expect(row(page, 'Older sister')).toBeFocused();
  });

  test('the tabs are last, and the keyboard reaches them', async ({ page }) => {
    await openHome(page);
    expect(await tabsAreFirst(page)).toBe(false);
    await tabTo(page, tab(page, 'Script'));
    await page.keyboard.press('Enter');
    await expect(h1(page)).toHaveText('Script');
    await expect(h1(page)).toBeFocused();
  });

  test('a lesson address opens the lesson page, and "Back to list" works', async ({ page }) => {
    await openHome(page, '/lessons/te-lesson-3');
    await expect(lessonHeading(page, 1, 'Older sister')).toBeVisible();
    await button(page, 'Back to list').click();
    await expect(row(page, 'Older sister')).toBeFocused();
    await expect(page).toHaveURL('/');
  });
});

test.describe('wide', () => {
  test.use({ viewport: DESKTOP });

  test('the tabs are first, and the skip link goes past the list', async ({ page }) => {
    await openHome(page);
    expect(await tabsAreFirst(page)).toBe(true);
    const skip = link(page, 'Skip to lesson');
    await tabTo(page, skip);
    await expect(skip).toBeInViewport();
    await page.keyboard.press('Enter');
    await expect(lessonHeading(page, 2, 'Mother')).toBeFocused();
    await expect(page).toHaveURL('/');
  });

  test('a row moves the focus to the lesson, and "Back to the list" returns', async ({ page }) => {
    await openHome(page);
    await tabTo(page, row(page, 'Older sister'));
    await page.keyboard.press('Enter');
    await expect(lessonHeading(page, 2, 'Older sister')).toBeFocused();
    await expect(h1(page)).toHaveText('Welcome');
    await tabTo(page, button(page, 'Back to the list'));
    await page.keyboard.press('Enter');
    await expect(row(page, 'Older sister')).toBeFocused();
    // The chosen row again.
    await page.keyboard.press('Enter');
    await expect(lessonHeading(page, 2, 'Older sister')).toBeFocused();
  });

  test('a unit row and a switch keep the focus', async ({ page }) => {
    await openHome(page);
    const unit = page.getByRole('button', { name: /Unit 2\./ });
    await tabTo(page, unit);
    await expect(unit).toHaveAttribute('aria-expanded', 'false');
    await page.keyboard.press('Enter');
    await expect(unit).toHaveAttribute('aria-expanded', 'true');
    await expect(unit).toBeFocused();

    const english = button(page, 'English');
    await english.focus();
    await page.keyboard.press('Space');
    await expect(english).toHaveAttribute('aria-pressed', 'false');
    await expect(english).toBeFocused();
  });

  // Diagnostics only, for a failure in Firefox with no known cause (bead OtherTongue-zodj). The
  // hooks listen while the test runs, and read the page only after a failure.
  test.describe(() => {
    let messages: string[];

    test.beforeEach(({ page }) => {
      messages = [];
      // The epoch time compares with `timeOrigin` of the page state, the start of the last page load.
      const note = (text: string) => messages.push(`epoch ${Date.now()} ${text}`);
      page.on('console', (message) => {
        if (message.type() === 'warning' || message.type() === 'error') {
          note(`console.${message.type()}: ${message.text()}`);
        }
      });
      page.on('pageerror', (error) => note(`page error: ${error.stack ?? error.message}`));
    });

    test.afterEach(async ({ page }, testInfo) => {
      if (testInfo.status === testInfo.expectedStatus) return;
      const print = (label: string, value: unknown) =>
        console.log(`[zodj] ${testInfo.project.name}: ${label}: ${JSON.stringify(value, null, 2)}`);
      print('console warnings, console errors and page errors', messages);
      // An error here must not hide the failure of the test. The load times print first, so a stuck
      // database loses nothing else.
      const limited = async (read: () => Promise<unknown>) => {
        let timer: NodeJS.Timeout | undefined;
        const limit = new Promise((resolve) => {
          timer = setTimeout(() => resolve('no answer in 5 s'), 5000);
        });
        const state = read().catch((error: unknown) => String(error));
        try {
          return await Promise.race([state, limit]);
        } finally {
          clearTimeout(timer);
        }
      };
      print('page load times', await limited(() => page.evaluate(readLoadTimes)));
      print('settings database', await limited(() => page.evaluate(readDatabase)));
    });

    test('"Got it" moves the focus to the first lesson, and the tip stays away', async ({
      page,
    }) => {
      await openHome(page);
      await tabTo(page, button(page, 'Got it'));
      await page.keyboard.press('Enter');
      await expect(link(page, 'Open next lesson')).toBeFocused();
      await expect(h1(page)).toHaveText('Lessons');
      // The write ends a moment after the key press. A reload before that can lose it.
      await expect.poll(() => storedSetting(page, 'homeTipSeen')).toBe(true);
      await page.reload();
      // The heading is "Lessons" while the page loads. Wait for the list first.
      await expect(button(page, 'Romanization')).toBeVisible();
      await expect(h1(page)).toHaveText('Lessons');
      await expect(button(page, 'Got it')).toHaveCount(0);
    });
  });

  test('the keyboard alone opens the next lesson', async ({ page }) => {
    await openHome(page);
    await addEvents(page, completed('te-lesson-1'));
    await expect(link(page, 'Open next lesson')).toBeVisible();
    await tabTo(page, link(page, 'Open next lesson'));
    await page.keyboard.press('Enter');
    await expect(page).toHaveURL('/lesson/te-lesson-2');
  });
});

test('a change of layout keeps the focus on the same control or lesson', async ({ page }) => {
  await page.setViewportSize(DESKTOP);
  await openHome(page);
  await button(page, 'English').focus();
  await page.setViewportSize(PHONE);
  await expect(button(page, 'English')).toBeFocused();

  await tab(page, 'Script').focus();
  await page.setViewportSize(DESKTOP);
  await expect(tab(page, 'Script')).toBeFocused();

  await tab(page, 'Lessons').click();
  await row(page, 'Older sister').click();
  await expect(lessonHeading(page, 2, 'Older sister')).toBeFocused();
  await page.setViewportSize(PHONE);
  await expect(lessonHeading(page, 1, 'Older sister')).toBeFocused();
  await page.setViewportSize(DESKTOP);
  await expect(lessonHeading(page, 2, 'Older sister')).toBeFocused();

  // A row that the phone page does not have: the focus goes to the lesson.
  await row(page, 'Older sister').focus();
  await page.setViewportSize(PHONE);
  await expect(lessonHeading(page, 1, 'Older sister')).toBeFocused();
});
