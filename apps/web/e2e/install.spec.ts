// The install prompt (design/OtherTongue-6l7.36, option C, screens 8 to 13; bead 6l7.1).
import { expect, test, type Page } from '@playwright/test';
import { waitForServiceWorker } from './lib/service-worker';
import { button, finishLesson, heading, openLesson } from './lib/lesson';

const IPHONE_UA =
  'Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X) AppleWebKit/605.1.15 Version/17.0 Mobile/15E148 Safari/604.1';

/** The browser sends its install event, as Chrome does on Android and on the desktop. */
async function sendInstallEvent(page: Page) {
  await page.evaluate(() => {
    const event = Object.assign(new Event('beforeinstallprompt', { cancelable: true }), {
      prompt: async () => {
        (window as unknown as { installDialog: number }).installDialog = 1;
      },
      userChoice: Promise.resolve({ outcome: 'dismissed' as const }),
    });
    window.dispatchEvent(event);
  });
}

const box = (page: Page) => page.getByRole('region', { name: 'Install Other Tongue' });

type PathButtonEvents = { pathButtonEvents: string[] };

/** The page records each press and each key release of "Back to the path", in their order. */
async function recordPathButton(page: Page) {
  await button(page, 'Back to the path').evaluate((element) => {
    const events: string[] = [];
    (window as unknown as PathButtonEvents).pathButtonEvents = events;
    for (const type of ['click', 'keyup']) {
      element.addEventListener(type, () => events.push(type));
    }
  });
}

/** The record stays after the app goes to the path, because the page does not load again. */
const pathButtonEvents = (page: Page) =>
  page.evaluate(() => (window as unknown as PathButtonEvents).pathButtonEvents);

test.describe('with an install button', () => {
  test('shows once after the lesson, and "Not now" is remembered', async ({ page }) => {
    await openLesson(page);
    await expect(button(page, 'Start lesson')).toBeVisible();
    await sendInstallEvent(page);
    await finishLesson(page);
    await expect(box(page)).toBeVisible();
    await expect(box(page)).toContainText('It is not a guarantee');
    await expect(box(page)).toContainText('You can install later from Help or Settings.');

    await button(page, 'Not now').click();
    await expect(box(page)).toHaveCount(0);
    // The heading is above the table of words, so the focus goes to the button after the box.
    await expect(button(page, 'Back to the path')).toBeFocused();

    // Remembered: a new load of the app and a new lesson end show no box.
    await page.reload();
    await expect(button(page, 'Start lesson')).toBeVisible();
    await sendInstallEvent(page);
    await finishLesson(page);
    await expect(box(page)).toHaveCount(0);
  });

  test('a held Enter on "Not now" does not press "Back to the path"', async ({ page }) => {
    await openLesson(page);
    await expect(button(page, 'Start lesson')).toBeVisible();
    await sendInstallEvent(page);
    await finishLesson(page);
    await recordPathButton(page);
    await button(page, 'Not now').focus();
    await page.keyboard.down('Enter');
    await expect(box(page)).toHaveCount(0);
    await expect(button(page, 'Back to the path')).toBeFocused();
    // A second `down` with no `up` between is a key repeat.
    await page.keyboard.down('Enter');
    await page.keyboard.up('Enter');
    // The button leaves the lesson some time after its press, so the screen does not show a press
    // at once. The record does. The release comes after the repeat: when the record has it, the
    // page has handled the repeat.
    await expect.poll(() => pathButtonEvents(page)).toEqual(['keyup']);
    await expect(heading(page)).toHaveText('Lesson complete');
    await expect(button(page, 'Back to the path')).toBeFocused();

    // A new press of the key presses the button.
    await page.keyboard.press('Enter');
    await expect
      .poll(async () => (await pathButtonEvents(page)).filter((type) => type === 'click'))
      .toHaveLength(1);
    await expect(heading(page)).not.toHaveText('Lesson complete');
  });

  test('"Install" opens the browser dialog and moves the focus to "Back to the path"', async ({
    page,
  }) => {
    await openLesson(page);
    await expect(button(page, 'Start lesson')).toBeVisible();
    await sendInstallEvent(page);
    await finishLesson(page);
    await button(page, 'Install').click();
    await expect(box(page)).toHaveCount(0);
    expect(
      await page.evaluate(() => (window as unknown as { installDialog?: number }).installDialog),
    ).toBe(1);
    await expect(button(page, 'Back to the path')).toBeFocused();
  });

  test('is not shown when the event came after the end screen, and Settings can install', async ({
    page,
  }) => {
    await openLesson(page);
    await finishLesson(page);
    await expect(box(page)).toHaveCount(0);
    await sendInstallEvent(page);
    // In the app, not a new load: a new load drops the event.
    await button(page, 'Back to the path').click();
    await page.getByRole('link', { name: /^You/ }).click();
    await page.getByRole('link', { name: 'Settings' }).click();
    await expect(page.getByText('Not installed', { exact: true })).toBeVisible();
    await expect(button(page, 'Install')).toBeVisible();
  });
});

test.describe('with no install button', () => {
  test('shows no box, and Help and Settings have the words', async ({ page }) => {
    await openLesson(page);
    await finishLesson(page);
    await expect(box(page)).toHaveCount(0);

    await page.goto('/help');
    await expect(page.getByRole('heading', { name: 'Install the app' })).toBeVisible();
    await expect(page.getByText('This page has no install button now.')).toBeVisible();

    await page.goto('/settings');
    await button(page, 'Show install steps').click();
    await expect(page).toHaveURL('/help');
  });

  test('the install words work offline', async ({ page, context }) => {
    await openLesson(page);
    await finishLesson(page);
    await waitForServiceWorker(page);
    await context.setOffline(true);
    await page.goto('/help').catch(() => {});
    await expect(page.getByText('This page has no install button now.')).toBeVisible();
  });
});

test.describe('on an iPhone', () => {
  test.use({ userAgent: IPHONE_UA, hasTouch: true });

  test('shows the Share steps with the sync box, and Help has them again', async ({ page }) => {
    await openLesson(page);
    await finishLesson(page);
    await expect(box(page)).toBeVisible();
    await expect(box(page)).toContainText('Open the Share menu');
    await expect(box(page)).toContainText('Choose “Add to Home Screen”');
    const status = box(page).getByRole('status');
    await expect(status).toBeVisible();
    // The e2e app has no server for the sync: the changes never leave the outbox.
    await expect(status).toContainText(
      /Syncing your progress|have not synced yet|Your changes synced/,
    );

    await button(page, 'Not now').click();
    await expect(box(page)).toHaveCount(0);
    await expect(button(page, 'Back to the path')).toBeFocused();

    await page.goto('/help');
    await expect(page.getByText('Open the Share menu')).toBeVisible();
    await expect(
      page
        .getByRole('status')
        .filter({ hasText: /sync|offline/i })
        .first(),
    ).toBeVisible();
  });

  test('shows no box when offline, and Help says that the changes wait', async ({
    page,
    context,
  }) => {
    await openLesson(page);
    await expect(button(page, 'Start lesson')).toBeVisible();
    await waitForServiceWorker(page);
    await context.setOffline(true);
    await finishLesson(page);
    await expect(box(page)).toHaveCount(0);
    await page.goto('/help').catch(() => {});
    await expect(page.getByText(/You are offline\./)).toBeVisible();
  });
});

test('the installed app asks the browser to keep the data, and overwrites an earlier refusal', async ({
  page,
}) => {
  await page.addInitScript(() => {
    Object.defineProperty(navigator, 'storage', {
      configurable: true,
      value: { persist: async () => true },
    });
  });
  await openLesson(page);
  await expect(button(page, 'Start lesson')).toBeVisible();
  await page.evaluate(async () => {
    const db = await window.otEventLog!.database();
    await db.kv.put({
      key: 'persist',
      value: { result: 'denied', installed: false, at: '2026-12-01T00:00:00.000Z' },
    });
  });
  // The next start runs as an installed app.
  await page.addInitScript(() => {
    const real = window.matchMedia.bind(window);
    window.matchMedia = (query: string) =>
      query.includes('display-mode: standalone')
        ? ({
            matches: true,
            addEventListener() {},
            removeEventListener() {},
          } as unknown as MediaQueryList)
        : real(query);
  });
  await page.reload();
  await expect(button(page, 'Start lesson')).toBeVisible();
  await expect
    .poll(() =>
      page.evaluate(async () => {
        const db = await window.otEventLog!.database();
        return (await db.kv.get('persist'))?.value;
      }),
    )
    .toMatchObject({ result: 'granted', installed: true });
  await page.goto('/settings');
  await expect(page.getByText('Installed', { exact: true })).toBeVisible();
  await expect(page.getByText(/The browser agreed to keep this app’s data/)).toBeVisible();
});
