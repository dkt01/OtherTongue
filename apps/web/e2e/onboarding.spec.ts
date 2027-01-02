// The first-run tour and Help (design/OtherTongue-6l7.36, option C; bead 6l7.76).
import AxeBuilder from '@axe-core/playwright';
import { expect, test, type Page } from '@playwright/test';
import { DESKTOP, h1, link, openHome, PHONE, place, serveCourse } from './lib/course';
import { atRest } from './lib/motion';
import { waitForServiceWorker } from './lib/service-worker';

const TAGS = ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa'];
const button = (page: Page, name: string) => page.getByRole('button', { name, exact: true });

/**
 * Marks the account as synced, as a first pull that ran to its end does. The tour waits for the
 * data of the account (design, "A message is decided once"), and the stub API has no sync.
 */
async function markSynced(page: Page) {
  await page.evaluate(async () => {
    const db = await window.otEventLog!.database();
    await db.kv.put({ key: 'lastSuccessAt', value: new Date().toISOString() });
  });
}

/** Opens the app, marks the account as synced, and loads the page again for the tour. */
async function openFirstRun(page: Page) {
  await openHome(page);
  await markSynced(page);
  await page.reload();
  await expect(h1(page)).toHaveText('Before you start');
}

test.use({ viewport: PHONE });

test.describe('the first run', () => {
  test('shows the welcome page once, and "Skip to lessons" ends it', async ({ page }) => {
    await openFirstRun(page);
    await expect(page).toHaveTitle('Welcome - Other Tongue');
    // The first load moves no focus.
    await expect(page.locator('body')).toBeFocused();
    // The logo tile of the top bar also has a letter of the script.
    await expect(page.getByRole('main').locator('[lang="te"]').first()).toHaveText('నమస్కారం');
    await expect(page.locator('[lang="te-Latn"]').first()).toHaveText('namaskaaram');

    await button(page, 'Skip to lessons').click();
    await expect(h1(page)).toHaveText('Learn');
    await expect(h1(page)).toBeFocused();
    await expect(page.getByRole('link', { name: 'Open lesson 1' })).toBeVisible();

    await page.reload();
    await expect(page.getByRole('button', { name: 'Romanization' })).toBeVisible();
    await expect(h1(page)).toHaveText('Learn');
  });

  test('"Start lesson 1" opens the first lesson and ends the tour', async ({ page }) => {
    await openFirstRun(page);
    await button(page, 'Start lesson 1').click();
    await expect(page).toHaveURL('/lesson/te-lesson-1');

    await page.goto('/');
    await expect(page.getByRole('button', { name: 'Romanization' })).toBeVisible();
    await expect(h1(page)).toHaveText('Learn');
  });

  test('the keyboard alone ends the tour', async ({ page }) => {
    await openFirstRun(page);
    for (let i = 0; i < 12; i++) {
      await page.keyboard.press('Tab');
      if (await button(page, 'Skip to lessons').evaluate((el) => el === document.activeElement))
        break;
    }
    await expect(button(page, 'Skip to lessons')).toBeFocused();
    await page.keyboard.press('Enter');
    await expect(h1(page)).toHaveText('Learn');
    await expect(h1(page)).toBeFocused();
  });

  test('the first Tab stop is "Skip to content", which moves the focus to the page', async ({
    page,
  }) => {
    await openFirstRun(page);
    await page.keyboard.press('Tab');
    await expect(link(page, 'Skip to content')).toBeFocused();
    await page.keyboard.press('Enter');
    await expect(page.locator('main')).toBeFocused();
  });

  test('works with no network, also after a reload', async ({ page, context }) => {
    await serveCourse(page);
    await page.goto('/');
    await waitForServiceWorker(page);
    await expect(h1(page)).toBeVisible();
    await markSynced(page);
    await context.setOffline(true);
    await page.reload();
    await expect(h1(page)).toHaveText('Before you start');
    await button(page, 'Skip to lessons').click();
    await expect(h1(page)).toHaveText('Learn');
    await page.reload();
    await expect(page.getByRole('button', { name: 'Romanization' })).toBeVisible();
    await expect(h1(page)).toHaveText('Learn');
  });

  test('shows no tour before the data of the account is there', async ({ page }) => {
    await openHome(page);
    await expect(h1(page)).toHaveText('Learn');
    await expect(button(page, 'Skip to lessons')).toHaveCount(0);
  });

  test('shows no tour over data that was read before the first sync ended', async ({ page }) => {
    await openHome(page);
    // Help, so that Learn then opens a new home screen.
    await link(page, 'Help').click();
    await expect(h1(page)).toHaveText('Help');
    // The first sync ends just after home reads the events. Its events can have the tour as done.
    // The top bar of Help reads the events too, and that read can come late. A sync that ends
    // there ends before home asks for the sync state, and then the tour is right. Home asks first,
    // then reads the course rows, then the events. So the patch waits for a transaction with
    // packItems. The course-row read makes one. Each open of the content database makes one too.
    await page.evaluate(() => {
      const transaction = IDBDatabase.prototype.transaction;
      let homeReads = false;
      IDBDatabase.prototype.transaction = function (...args) {
        if ([args[0]].flat().includes('packItems')) homeReads = true;
        return transaction.apply(this, args);
      };
      const getAll = IDBObjectStore.prototype.getAll;
      let done = false;
      IDBObjectStore.prototype.getAll = function (...args) {
        const request = getAll.apply(this, args);
        if (this.name === 'events' && homeReads && !done) {
          done = true;
          const { db } = this.transaction;
          request.addEventListener('success', () => {
            const row = { key: 'lastSuccessAt', value: new Date().toISOString() };
            db.transaction('kv', 'readwrite').objectStore('kv').put(row);
          });
        }
        return request;
      };
    });
    await place(page, 'Learn').click();
    // The loading page also has this heading and no tour button. The helper switches show only
    // after home read the events and decided about the tour.
    await expect(button(page, 'Romanization')).toBeVisible();
    await expect(h1(page)).toHaveText('Learn');
    await expect(button(page, 'Skip to lessons')).toHaveCount(0);
    // The patch ran: the first sync has ended now. Its write can end after the page shows.
    await expect
      .poll(() =>
        page.evaluate(async () => (await window.otEventLog!.database()).kv.get('lastSuccessAt')),
      )
      .toBeDefined();
  });

  for (const colorScheme of ['light', 'dark'] as const) {
    test(`the welcome page has no axe violations in the ${colorScheme} theme`, async ({ page }) => {
      await page.emulateMedia({ colorScheme });
      await openFirstRun(page);
      const results = await new AxeBuilder({ page: await atRest(page) }).withTags(TAGS).analyze();
      const violations = results.violations.flatMap((v) =>
        v.nodes.map((node) => `${v.id}: ${node.target.join(' ')} (${v.helpUrl})`),
      );
      expect(violations).toEqual([]);
    });
  }
});

test.describe('Help', () => {
  test('shows the welcome page again, and "Close" returns to the button', async ({ page }) => {
    await openHome(page);
    await page.getByRole('link', { name: 'Help', exact: true }).click();
    await expect(page).toHaveURL('/help');
    await expect(h1(page)).toHaveText('Help');
    await expect(page.getByRole('link', { name: 'Help', exact: true })).toHaveAttribute(
      'aria-current',
      'page',
    );

    await button(page, 'Show the welcome page again').click();
    await expect(page).toHaveURL('/welcome');
    await expect(h1(page)).toHaveText('Before you start');
    await expect(h1(page)).toBeFocused();
    // Opened again: no first-run buttons, and no event.
    await expect(button(page, 'Skip to lessons')).toHaveCount(0);

    await button(page, 'Close').click();
    await expect(page).toHaveURL('/help');
    await expect(button(page, 'Show the welcome page again')).toBeFocused();
    const done = await page.evaluate(async () =>
      (await window.otEventLog!.events()).some((e) => e.type === 'onboarding.done'),
    );
    expect(done).toBe(false);
  });

  test('has the skip link first, and the Help link keeps the focus on the heading', async ({
    page,
  }) => {
    await openHome(page);
    await page.goto('/help');
    await expect(h1(page)).toHaveText('Help');
    await page.keyboard.press('Tab');
    await expect(link(page, 'Skip to content')).toBeFocused();
    await page.keyboard.press('Enter');
    await expect(page.locator('main')).toBeFocused();
    await link(page, 'Help').click();
    await expect(h1(page)).toBeFocused();
  });

  test('goes to the lessons by the places', async ({ page }) => {
    await openHome(page);
    await link(page, 'Help').click();
    await expect(h1(page)).toHaveText('Help');
    await place(page, 'Learn').click();
    await expect(page).toHaveURL('/');
    await expect(h1(page)).toHaveText('Learn');
  });

  test('has no axe violations in the dark theme, and works with the keyboard', async ({ page }) => {
    await page.emulateMedia({ colorScheme: 'dark' });
    await openHome(page, '/');
    await page.getByRole('link', { name: 'Help', exact: true }).focus();
    await page.keyboard.press('Enter');
    await expect(h1(page)).toHaveText('Help');
    const results = await new AxeBuilder({ page: await atRest(page) }).withTags(TAGS).analyze();
    expect(results.violations.map((v) => v.id)).toEqual([]);
  });

  test('Help and the welcome page open with no network', async ({ page, context }) => {
    await serveCourse(page);
    await page.goto('/');
    await waitForServiceWorker(page);
    await expect(page.getByRole('button', { name: 'Romanization' })).toBeVisible();
    await context.setOffline(true);
    await page.goto('/help');
    await expect(h1(page)).toHaveText('Help');
    await button(page, 'Show the welcome page again').click();
    await expect(h1(page)).toHaveText('Before you start');
    await expect(page.locator('[lang="te"]').first()).toBeVisible();
    await button(page, 'Close').click();
    await expect(h1(page)).toHaveText('Help');
  });
});

test.describe('on a wide screen', () => {
  test.use({ viewport: DESKTOP });
  for (const colorScheme of ['light', 'dark'] as const) {
    test(`the welcome page and Help have no axe violations in the ${colorScheme} theme`, async ({
      page,
    }) => {
      await page.emulateMedia({ colorScheme });
      await openFirstRun(page);
      const scan = async () =>
        (
          await new AxeBuilder({ page: await atRest(page) }).withTags(TAGS).analyze()
        ).violations.flatMap((v) => v.nodes.map((node) => `${v.id}: ${node.target.join(' ')}`));
      expect(await scan()).toEqual([]);
      await button(page, 'Skip to lessons').click();
      await expect(h1(page)).toHaveText('Learn');
      await link(page, 'Help').click();
      await expect(h1(page)).toHaveText('Help');
      // The places are in the rail here.
      await expect(place(page, 'Learn')).toBeVisible();
      expect(await scan()).toEqual([]);
      await place(page, 'Learn').click();
      await expect(h1(page)).toHaveText('Learn');
    });
  }
});
