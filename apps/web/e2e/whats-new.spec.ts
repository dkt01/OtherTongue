// The popup "What's new" (docs/specs/whats-new.md; docs/design-standard/components/feedback.md,
// "What's new"). The build of the other tests has no release text, so each test here serves a
// second build with its own texts (lib/releases.ts).
import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { expect, test as base, type Page } from '@playwright/test';
import { answer, expectNoViolations, SESSION } from './lib/account';
import { openHome, PHONE, place, serveCourse } from './lib/course';
import { RELEASE_TEXTS } from './lib/release-texts';
import { buildSecondRelease, MARK, pastLatePress, serveReleases } from './lib/releases';
import { waitForServiceWorker } from './lib/service-worker';
import { E2E_USER, signedIn, SIGNED_OUT } from './lib/signed-in';
import { serveSync } from './lib/sync';
import { BUILD_TIMEOUT_MS } from './lib/timeouts';

type Site = Awaited<ReturnType<typeof serveReleases>>;

const test = base.extend<{ site: Site }, { secondRelease: string }>({
  secondRelease: [
    // eslint-disable-next-line no-empty-pattern -- Playwright needs the object pattern.
    async ({}, use) => {
      const folder = await mkdtemp(join(tmpdir(), 'ot-whats-new-'));
      await buildSecondRelease(folder, RELEASE_TEXTS);
      await use(folder);
      await rm(folder, { recursive: true, force: true });
    },
    { scope: 'worker', timeout: BUILD_TIMEOUT_MS },
  ],
  // The server starts with the build that has no release text.
  site: async ({ secondRelease }, use) => {
    const site = await serveReleases(secondRelease);
    await use(site);
    await site.close();
  },
  baseURL: async ({ site }, use) => use(site.url),
  storageState: async ({ site }, use) => use(signedIn(new URL(site.url).origin)),
});

/** In Firefox, only the tests with this mark run. */
const BOTH = '@firefox';
test.beforeEach(({ browserName }, info) => {
  test.skip(browserName !== 'chromium' && !info.title.includes(BOTH), 'Chromium only');
});

const popup = (page: Page) => page.getByRole('dialog', { name: "What's new" });
const title = (page: Page) => popup(page).getByRole('heading', { level: 2 });
const closeButtons = (page: Page) => popup(page).getByRole('button', { name: 'Close' });
const barClose = (page: Page) => closeButtons(page).first();
const mainClose = (page: Page) => closeButtons(page).last();
const versions = (page: Page) => popup(page).getByRole('heading', { level: 3 });
const learn = (page: Page) => page.getByRole('heading', { level: 1, name: 'Learn' });

const DONE = { type: 'onboarding.done', payload: {} };
const seen = (version: string) => ({ type: 'release.seen', payload: { version } });
type SeedEvent = { type: string; payload: object };

/**
 * Puts events into the log, and marks the account as synced before this page load: the stub API
 * has no sync.
 */
async function seed(page: Page, events: SeedEvent[], synced = true) {
  await page.evaluate(
    async ({ events, synced }) => {
      for (const event of events) await window.otEventLog!.appendEvent(event as never);
      if (!synced) return;
      const db = await window.otEventLog!.database();
      await db.kv.put({ key: 'lastSuccessAt', value: '2026-01-01T00:00:00.000Z' });
    },
    { events, synced },
  );
}

/** The versions of the `release.seen` events in the log. */
const stored = (page: Page) =>
  page.evaluate(async () =>
    (await window.otEventLog!.events())
      .filter((event) => event.type === 'release.seen')
      .map((event) => (event.payload as { version: string }).version),
  );

/**
 * An old account on the build with the texts, ready for the next load. It does not load again:
 * each test does that itself.
 */
async function oldAccount(page: Page, site: Site, ...events: SeedEvent[]) {
  site.deploy();
  await openHome(page);
  await seed(page, [DONE, ...events]);
}

/**
 * The clock of the page stands still from the time the popup is open, so that each press of a
 * pointer is a late one, on each machine. An `ot-unfreeze` event lets the clock go on.
 */
const freezeClockAtPopup = (page: Page) =>
  page.addInitScript(() => {
    const now = performance.now.bind(performance);
    let frozen: number | undefined;
    performance.now = () => frozen ?? now();
    new MutationObserver((_, observer) => {
      if (!document.querySelector('dialog[open]')) return;
      frozen = now();
      observer.disconnect();
      addEventListener('ot-unfreeze', () => (frozen = undefined));
    }).observe(document, { subtree: true, attributes: true, childList: true });
  });

/** Reloads, and waits for the popup with no more time: a press of a pointer is still late. */
async function reloadToNewPopup(page: Page) {
  await page.reload();
  await expect(popup(page)).toBeVisible({ timeout: 30_000 });
}

/** Reloads, and waits for the popup: it opens after the longest wait for the pull. */
async function reloadToPopup(page: Page) {
  await reloadToNewPopup(page);
  await pastLatePress(page);
}

/** Waits longer than the last moment of the popup, after the content of home shows. */
async function expectNoPopup(page: Page) {
  await expect(learn(page)).toBeVisible();
  // A fixed wait is deliberate: no event shows that a popup will not open.
  await page.waitForTimeout(4500);
  await expect(page.getByRole('dialog')).toHaveCount(0);
}

test('the app updates: the popup shows one time after "Reload"', async ({ page, site }) => {
  await openHome(page);
  await waitForServiceWorker(page);
  await seed(page, [DONE]);
  // With no release text, home does not change.
  await page.reload();
  await expectNoPopup(page);

  site.deploy();
  await page.evaluate(() => void document.dispatchEvent(new Event('visibilitychange')));
  await page.getByRole('button', { name: 'Reload', exact: true }).click();
  await expect
    .poll(() =>
      page
        .locator(MARK)
        .count()
        .catch(() => 0),
    )
    .toBe(1);
  await expect(popup(page)).toBeVisible({ timeout: 30_000 });
  await expect(title(page)).toBeFocused();
  // With no seen version, only the newest text shows.
  await expect(versions(page)).toHaveText(['Version 0.1.0-alpha.6']);
  await expect(popup(page).getByRole('list')).toHaveAttribute('role', 'list');
  await expect(popup(page).getByRole('listitem')).toHaveText(RELEASE_TEXTS[0]!.items);
  expect(await stored(page)).toEqual([]);

  await pastLatePress(page);
  await mainClose(page).click();
  await expect(popup(page)).toHaveCount(0);
  await expect(learn(page)).toBeFocused();
  await expect.poll(() => stored(page)).toEqual(['0.1.0-alpha.6']);
  await page.reload();
  await expectNoPopup(page);
});

test('2 skipped releases show both, newest first', async ({ page, site }) => {
  await oldAccount(page, site, seen('0.1.0-alpha.4'));
  await reloadToPopup(page);
  await expect(versions(page)).toHaveText(['Version 0.1.0-alpha.6', 'Version 0.1.0-alpha.5']);
  await expect(popup(page).getByText('You can read older changes')).toHaveCount(0);
});

test('more than 3 new releases show 3 and the line about Settings', async ({ page, site }) => {
  await oldAccount(page, site, seen('0.1.0-alpha.2'));
  await reloadToPopup(page);
  await expect(versions(page)).toHaveCount(3);
  await expect(popup(page)).toContainText(
    "You can read older changes in Settings, under “What's new”.",
  );
});

test('a new account sees no popup, also not after the tour', async ({ page, site }) => {
  site.deploy();
  await openHome(page);
  await seed(page, []);
  await page.reload();
  await page.getByRole('button', { name: 'Skip to lessons' }).click();
  await expectNoPopup(page);
  expect(await stored(page)).toEqual(['0.1.0-alpha.6']);
});

test('with no network, the popup shows at once and stores the version', async ({
  page,
  context,
  site,
}) => {
  site.deploy();
  await openHome(page);
  await waitForServiceWorker(page);
  await seed(page, [DONE]);
  await context.setOffline(true);
  await reloadToPopup(page);
  await barClose(page).click();
  await expect.poll(() => stored(page)).toEqual(['0.1.0-alpha.6']);
  await page.reload();
  await expectNoPopup(page);
});

test('a control that the learner used first moves the popup to the next start', async ({
  page,
  site,
}) => {
  await oldAccount(page, site);
  await page.reload();
  await page.getByRole('button', { name: 'Romanization' }).click();
  await expectNoPopup(page);
  await place(page, 'Script').click();
  await place(page, 'Learn').click();
  await expectNoPopup(page);
  await reloadToPopup(page);
});

test('it does not open on Script, in a lesson or in /review, but on the next home', async ({
  page,
  site,
}) => {
  await oldAccount(page, site);
  for (const path of ['/review', '/lessons/te-lesson-1', '/script']) {
    await page.goto(path);
    await page.waitForTimeout(4500);
    await expect(page.getByRole('dialog'), path).toHaveCount(0);
  }
  // A change from Script to Learn has no load step.
  await place(page, 'Learn').click();
  await expect(popup(page)).toBeVisible({ timeout: 30_000 });
});

test(`Escape closes a popup that opened by itself ${BOTH}`, async ({ context, page, site }) => {
  await oldAccount(page, site);
  await page.close();
  // A new tab: the events that the setup sent give it no action of the user. A browser lets no page
  // stop the `cancel` of such a dialog, and the attribute shows that this is the case.
  await context.addInitScript(() => {
    addEventListener(
      'cancel',
      (event) => (document.documentElement.dataset.cancelable = String(event.cancelable)),
      true,
    );
  });
  const fresh = await context.newPage();
  await serveCourse(fresh);
  // No click, no key and no `page.evaluate` in this tab before Escape.
  await fresh.goto('/');
  // An assertion on a locator counts as an action of the user too, so the wait has a fixed time:
  // the longest wait for the pull, and some more.
  await fresh.waitForTimeout(8000);
  await fresh.keyboard.press('Escape');
  await expect(popup(fresh)).toHaveCount(0);
  await expect(learn(fresh)).toBeFocused();
  await expect(fresh.locator('html')).toHaveAttribute('data-cancelable', 'false');
  await expect.poll(() => stored(fresh)).toEqual(['0.1.0-alpha.6']);
});

test(`the keys work at once: Tab to each "Close", then Enter ${BOTH}`, async ({ page, site }) => {
  await page.setViewportSize(PHONE);
  await freezeClockAtPopup(page);
  await oldAccount(page, site);
  await reloadToNewPopup(page);
  await expect(title(page)).toBeFocused();
  await page.keyboard.press('Tab');
  await expect(barClose(page)).toBeFocused();
  await page.keyboard.press('Tab');
  await expect(mainClose(page)).toBeFocused();
  await page.keyboard.press('Enter');
  await expect(popup(page)).toHaveCount(0);
  await expect(learn(page)).toBeFocused();
  await expect.poll(() => stored(page)).toEqual(['0.1.0-alpha.6']);
});

test(`Escape works at once ${BOTH}`, async ({ page, site }) => {
  await freezeClockAtPopup(page);
  await oldAccount(page, site);
  await reloadToNewPopup(page);
  await page.keyboard.press('Escape');
  await expect(popup(page)).toHaveCount(0);
  await expect.poll(() => stored(page)).toEqual(['0.1.0-alpha.6']);
});

test('a late press on the "Close" of the bar does nothing, and the keys still work', async ({
  page,
  site,
}) => {
  await freezeClockAtPopup(page);
  await oldAccount(page, site);
  await reloadToNewPopup(page);
  await barClose(page).click();
  await expect(popup(page)).toBeVisible();
  await expect(title(page)).toBeFocused();
  expect(await stored(page)).toEqual([]);
  await page.keyboard.press('Tab');
  await page.keyboard.press('Enter');
  await expect(popup(page)).toHaveCount(0);
});

test('a late press on the place bar does nothing', async ({ page, site }) => {
  await page.setViewportSize(PHONE);
  await freezeClockAtPopup(page);
  await oldAccount(page, site);
  await page.reload();
  const bar = page.getByRole('navigation', { name: 'Main' });
  const at = (await bar.boundingBox())!;
  await expect(popup(page)).toBeVisible({ timeout: 30_000 });
  // With 1 release, the main "Close" is over the place bar.
  const button = (await mainClose(page).boundingBox())!;
  const point = { x: button.x + button.width / 2, y: button.y + button.height / 2 };
  expect(point.y).toBeGreaterThan(at.y);
  await page.mouse.click(point.x, point.y);
  await expect(popup(page)).toBeVisible();
  await expect(title(page)).toBeFocused();
  expect(await stored(page)).toEqual([]);

  await page.evaluate(() => void dispatchEvent(new Event('ot-unfreeze')));
  await pastLatePress(page);
  await page.mouse.click(point.x, point.y);
  await expect(popup(page)).toHaveCount(0);
});

test('a sign-in after the update decides from the events of the account', async ({
  browser,
  site,
}) => {
  site.deploy();
  for (const version of [null, '0.1.0-alpha.6']) {
    const context = await browser.newContext({
      baseURL: site.url,
      storageState: SIGNED_OUT,
      serviceWorkers: 'block',
      reducedMotion: 'reduce',
    });
    const page = await context.newPage();
    await serveCourse(page);
    const events = await serveSync(page);
    for (const event of [DONE, ...(version ? [seen(version)] : [])]) {
      events.push({
        ...event,
        id: `0193e000-0000-7000-8000-00000000000${events.length + 1}`,
        userId: E2E_USER.userId,
        deviceId: '00000000-0000-4000-8000-0000000000d1',
        v: 1,
        occurredAt: '2026-01-01T10:00:00.000Z',
        serverSeq: events.length + 1,
      } as never);
    }
    await answer(page, 'login', 200, SESSION);
    await answer(page, 'session', 200, SESSION);
    await page.goto('/');
    await page.getByLabel('Username').fill(E2E_USER.username);
    await page.getByLabel('Password', { exact: true }).fill('correct horse battery');
    await page.getByRole('button', { name: 'Sign in' }).click();
    if (version) await expectNoPopup(page);
    else await expect(popup(page)).toBeVisible({ timeout: 30_000 });
    await context.close();
  }
});

for (const colorScheme of ['light', 'dark'] as const) {
  test(`the popup has no axe violations in the ${colorScheme} theme`, async ({ page, site }) => {
    await page.emulateMedia({ colorScheme });
    await oldAccount(page, site, seen('0.1.0-alpha.2'));
    await reloadToPopup(page);
    await expectNoViolations(page);
  });
}

/** The height of the bar as a share of the sheet, and how the bar is placed. */
const barState = (page: Page) =>
  popup(page).evaluate((dialog) => {
    const bar = dialog.querySelector('.bar')!;
    return {
      share: bar.getBoundingClientRect().height / dialog.clientHeight,
      position: getComputedStyle(bar).position,
    };
  });

test('the bar stays at the top while it takes 25% of the sheet or less', async ({ page, site }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await oldAccount(page, site, seen('0.1.0-alpha.2'));
  await reloadToPopup(page);
  const bar = await barState(page);
  expect(bar.share).toBeLessThanOrEqual(0.25);
  expect(bar.position).toBe('sticky');
});

test('at 320 px with 200% text, all content can be reached', async ({ page, site }) => {
  await page.setViewportSize({ width: 320, height: 640 });
  await oldAccount(page, site, seen('0.1.0-alpha.2'));
  await page.addInitScript(() => {
    addEventListener('DOMContentLoaded', () => {
      document.documentElement.style.fontSize = '200%';
    });
  });
  await reloadToPopup(page);
  await expect(title(page)).toBeInViewport({ ratio: 1 });
  expect(await popup(page).evaluate((d) => d.scrollWidth <= d.clientWidth)).toBe(true);
  // The focused control is on the screen.
  for (const button of [barClose(page), mainClose(page)]) {
    await page.keyboard.press('Tab');
    await expect(button).toBeFocused();
    // Not 1: a scroll can leave a part of a pixel outside.
    await expect(button).toBeInViewport({ ratio: 0.99 });
  }
  // In a low window the bar takes more than 25% of the sheet, so it scrolls with the body.
  await page.setViewportSize({ width: 320, height: 480 });
  await expect.poll(async () => (await barState(page)).position).toBe('static');
  expect((await barState(page)).share).toBeGreaterThan(0.25);
  for (const button of await closeButtons(page).all()) {
    expect((await button.boundingBox())!.height).toBeGreaterThanOrEqual(44);
  }
  await mainClose(page).scrollIntoViewIfNeeded();
  await expect(mainClose(page)).toBeInViewport({ ratio: 0.99 });
});

/** The names of the animations that run on the dialog and its scrim. */
const animations = (page: Page) =>
  popup(page).evaluate((dialog) =>
    dialog
      .getAnimations({ subtree: true })
      .map((animation) => (animation as CSSAnimation).animationName),
  );

test('with reduced motion, the popup only fades', async ({ page, site }) => {
  await oldAccount(page, site);
  await reloadToPopup(page);
  const names = await animations(page);
  expect(names.length).toBeGreaterThan(0);
  expect(names.filter((name) => !name.endsWith('fade'))).toEqual([]);
});

test('with forced colors, the edge and the focus ring show', async ({ page, site }) => {
  await page.emulateMedia({ forcedColors: 'active' });
  await oldAccount(page, site);
  await reloadToPopup(page);
  await expect(popup(page)).toHaveCSS('border-top-width', '2px');
  await page.keyboard.press('Tab');
  await expect(barClose(page)).toBeFocused();
  await expect(barClose(page)).toHaveCSS('outline-style', 'solid');
});

const row = (page: Page) => page.getByRole('button', { name: "Show what's new" });

/**
 * Waits until the popup of the row is not in the page. A closed dialog has no role at once, and the
 * focus is back on the row. But the row ignores a press until the `close` event removes the
 * dialog, and Chromium sends that event with the next frame.
 */
const popupGone = (page: Page) => expect(page.locator('dialog.whats-new')).toHaveCount(0);

/** Opens Settings on the build with the texts, as an old account that saw `events`. */
async function openSettings(page: Page, site: Site, ...events: SeedEvent[]) {
  await oldAccount(page, site, ...events);
  await page.goto('/settings');
  await expect(row(page)).toBeVisible();
}

test('with no release text, Settings has no row', async ({ page }) => {
  await openHome(page);
  await page.goto('/settings');
  await expect(page.getByRole('heading', { level: 2, name: 'About' })).toBeVisible();
  await expect(page.getByText('The changes in each version of the app.')).toHaveCount(0);
  await expect(row(page)).toHaveCount(0);
});

test('the row in Settings opens each release offline, and a close stores the newest', async ({
  page,
  context,
  site,
}) => {
  site.deploy();
  await openHome(page);
  await waitForServiceWorker(page);
  await seed(page, [DONE, seen('0.1.0-alpha.5')]);
  await context.setOffline(true);
  await page.goto('/settings');
  await row(page).click();
  await expect(title(page)).toBeFocused();
  // Each release of the build, also the ones that the learner saw: no limit of 3.
  await expect(versions(page)).toHaveText(
    RELEASE_TEXTS.map((release) => `Version ${release.version}`),
  );
  await expect(popup(page).getByText('You can read older changes')).toHaveCount(0);
  // Nothing is stored on open.
  expect(await stored(page)).toEqual(['0.1.0-alpha.5']);

  await pastLatePress(page);
  await mainClose(page).click();
  await expect(popup(page)).toHaveCount(0);
  await expect(row(page)).toBeFocused();
  await expect.poll(() => stored(page)).toEqual(['0.1.0-alpha.5', '0.1.0-alpha.6']);
  await place(page, 'Learn').click();
  await expectNoPopup(page);
});

test(`the row in Settings works with the keys ${BOTH}`, async ({ page, site }) => {
  await openSettings(page, site, seen('0.1.0-alpha.6'));
  await row(page).focus();
  for (const close of ['Escape', 'Enter']) {
    await page.keyboard.press('Enter');
    await expect(title(page)).toBeFocused();
    if (close === 'Enter') await page.keyboard.press('Tab');
    await page.keyboard.press(close);
    await popupGone(page);
    await expect(row(page)).toBeFocused();
  }
  // A held Enter on "Close" gives repeated keys to the row: they do not open the popup again.
  await page.keyboard.press('Enter');
  await expect(title(page)).toBeFocused();
  await page.keyboard.press('Tab');
  await page.keyboard.down('Enter');
  await popupGone(page);
  await expect(row(page)).toBeFocused();
  await page.keyboard.down('Enter');
  // A fixed wait is deliberate: no event shows that a popup will not open.
  await page.waitForTimeout(500);
  await expect(popup(page)).toHaveCount(0);
  await page.keyboard.up('Enter');
  // The log has the newest version, so no second event.
  expect(await stored(page)).toEqual(['0.1.0-alpha.6']);
});

test('the popup from the row is at the bottom of a phone and at the right of a desktop', async ({
  page,
  site,
}) => {
  // With reduced motion, the sheet only fades, so its box does not move.
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.setViewportSize(PHONE);
  await openSettings(page, site);
  await row(page).click();
  await expect(title(page)).toBeFocused();
  /** The distances from the dialog to the edges of the window. */
  const edges = () =>
    popup(page).evaluate((dialog) => {
      const box = dialog.getBoundingClientRect();
      return {
        top: box.top,
        left: box.left,
        right: document.documentElement.clientWidth - box.right,
        bottom: innerHeight - box.bottom,
      };
    });
  const phone = await edges();
  expect(Math.abs(phone.bottom)).toBeLessThanOrEqual(1);
  // The sheet is shorter than the window, so the bottom edge shows where it is.
  expect(phone.top).toBeGreaterThan(1);

  await page.setViewportSize({ width: 1280, height: 800 });
  const desktop = await edges();
  expect(Math.abs(desktop.right)).toBeLessThanOrEqual(1);
  expect(Math.abs(desktop.top)).toBeLessThanOrEqual(1);
  expect(Math.abs(desktop.bottom)).toBeLessThanOrEqual(1);
  expect(desktop.left).toBeGreaterThan(1);
});

for (const colorScheme of ['light', 'dark'] as const) {
  test(`the row and its popup have no axe violations in the ${colorScheme} theme`, async ({
    page,
    site,
  }) => {
    await page.emulateMedia({ colorScheme });
    await openSettings(page, site);
    await expectNoViolations(page);
    await row(page).click();
    await expect(title(page)).toBeFocused();
    await expectNoViolations(page);
  });
}
