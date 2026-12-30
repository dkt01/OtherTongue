// The "Update ready" notice (ADR-0002, "Service worker caching";
// design/OtherTongue-uei.42, option C screen 14). Each test deploys a second build of the app.
import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import AxeBuilder from '@axe-core/playwright';
import { expect, test as base, type Page } from '@playwright/test';
import { h1, keepLetters, link, openHome, PHONE, serveCourse } from './lib/course';
import { press } from './lib/lesson';
import { atRest } from './lib/motion';
import { buildSecondRelease, MARK, serveReleases } from './lib/releases';
import { waitForServiceWorker } from './lib/service-worker';
import { signedIn } from './lib/signed-in';
import { fakeSpeech } from './lib/speech';
import { BUILD_TIMEOUT_MS } from './lib/timeouts';

type Site = Awaited<ReturnType<typeof serveReleases>>;

const test = base.extend<{ site: Site }, { secondRelease: string }>({
  secondRelease: [
    // eslint-disable-next-line no-empty-pattern -- Playwright needs the object pattern.
    async ({}, use) => {
      const folder = await mkdtemp(join(tmpdir(), 'ot-release-'));
      await buildSecondRelease(folder);
      await use(folder);
      await rm(folder, { recursive: true, force: true });
    },
    { scope: 'worker', timeout: BUILD_TIMEOUT_MS },
  ],
  // Each test has its own origin, so it starts with release 1 and no service worker.
  site: async ({ secondRelease }, use) => {
    const site = await serveReleases(secondRelease);
    await use(site);
    await site.close();
  },
  baseURL: async ({ site }, use) => use(site.url),
  // Signed in on the origin of this test.
  storageState: async ({ site }, use) => use(signedIn(new URL(site.url).origin)),
});

const notice = (page: Page) => page.getByRole('status').filter({ hasText: 'Update ready.' });
const reload = (page: Page) => page.getByRole('button', { name: 'Reload', exact: true });
const later = (page: Page) => page.getByRole('button', { name: 'Later', exact: true });
const isNewVersion = async (page: Page) => (await page.locator(MARK).count()) === 1;
const startLesson = (page: Page) => page.getByRole('button', { name: 'Start lesson' });

/**
 * Work-around: waits until the page is quiet after a load. Without it, a "Reload" tap right after
 * a load did not activate the waiting worker in about 3 of 300 runs under load (0 of 300 with it).
 * One measured cause is a request that the old worker still holds (bead OtherTongue-vptw). Other
 * causes are possible. The app has a fallback for this (RELOAD_FALLBACK_MS), and one test below
 * taps right after a load with no settle. The other tests that tap right after a load settle
 * first, so they test one thing each.
 */
const settle = (page: Page) => page.waitForLoadState('networkidle');

/** Opens release 1 and waits until its service worker controls the page. */
async function openApp(page: Page) {
  await openHome(page);
  await waitForServiceWorker(page);
  await expect(h1(page)).toBeVisible();
}

/** Marks the document. A reload loses the mark. */
const markDocument = (page: Page) => page.evaluate(() => void (document.body.dataset.same = 'yes'));
const sameDocument = (page: Page) => page.evaluate(() => document.body.dataset.same === 'yes');

/** The user comes back to the app, which makes it ask for a new version. */
const comeBack = (page: Page) =>
  page.evaluate(() => void document.dispatchEvent(new Event('visibilitychange')));

/** Waits until the new service worker is installed and waits. */
const waitingWorker = (page: Page) =>
  expect
    .poll(() =>
      page.evaluate(async () => !!(await navigator.serviceWorker.getRegistration())?.waiting),
    )
    .toBe(true);

async function openFirstLesson(page: Page) {
  await link(page, 'Open lesson 1').click();
  await expect(startLesson(page)).toBeVisible();
}

test('a new version shows the notice, and only "Reload" loads it', async ({ page, site }) => {
  await openApp(page);
  await expect(notice(page)).toHaveCount(0);
  await markDocument(page);
  const focused = await page.evaluate(() => document.activeElement?.tagName);

  site.deploy();
  await comeBack(page);
  await expect(notice(page)).toHaveText(
    'Update ready. Reload to use the new version. Your progress is saved.',
  );
  // It does not take the focus, and nothing reloads by itself.
  expect(await page.evaluate(() => document.activeElement?.tagName)).toBe(focused);
  // A fixed wait is deliberate. No event shows that a reload did not happen. The test waits
  // one second, then checks that the document is the same and still the old version.
  await page.waitForTimeout(1000);
  expect(await sameDocument(page)).toBe(true);
  expect(await isNewVersion(page)).toBe(false);

  // The page reloads, so a log in sessionStorage keeps what the status region said.
  await page.evaluate(() => {
    const region = document.querySelector('[role="status"]')!;
    new MutationObserver(() => {
      const log = JSON.parse(sessionStorage.getItem('status-log') ?? '[]') as string[];
      sessionStorage.setItem('status-log', JSON.stringify([...log, region.textContent]));
    }).observe(region, { childList: true, subtree: true, characterData: true });
  });
  await reload(page).click();
  await expect.poll(() => isNewVersion(page).catch(() => false)).toBe(true);
  await expect(h1(page)).toBeVisible();
  await expect(notice(page)).toHaveCount(0);
  // The tap changed the status text to "Reloading…" (a change in a status region is announced).
  const log = await page.evaluate(() => sessionStorage.getItem('status-log') ?? '[]');
  expect(JSON.parse(log)).toContain('Reloading…');
});

test('"Reload" right after the app starts loads the new version, with no settle', async ({
  page,
  site,
}) => {
  await openApp(page);
  site.deploy();
  await comeBack(page);
  await waitingWorker(page);
  await page.reload();
  await expect(reload(page)).toBeVisible();
  // No settle here. The fallback (3 s) loads the page if the worker does not activate at once.
  // This test does not force the stall, so it may not reach the fallback; the unit tests do.
  const start = Date.now();
  await reload(page).click();
  await expect.poll(() => isNewVersion(page).catch(() => false)).toBe(true);
  console.log(`update-timing: new version after ${Date.now() - start} ms`);
  await expect(h1(page)).toBeVisible();
});

test('"Reload" loads the new version while an API request has no answer', async ({
  page,
  site,
}) => {
  await openApp(page);
  site.deploy();
  await comeBack(page);
  await waitingWorker(page);
  await page.reload();
  await expect(reload(page)).toBeVisible();
  // Only the held request below can delay the new version.
  await settle(page);
  // A worker that answers this request cannot activate until the answer comes (bead
  // OtherTongue-vptw).
  const arrived = site.hold('/api/held');
  await page.evaluate(() => void fetch('/api/held').catch(() => {}));
  await arrived;

  await reload(page).click();
  await expect.poll(() => isNewVersion(page).catch(() => false)).toBe(true);
  await expect(h1(page)).toBeVisible();
});

test('"Later" hides the notice until the next app start, with the keyboard only', async ({
  page,
  site,
}) => {
  await page.setViewportSize(PHONE);
  await openApp(page);
  site.deploy();
  await comeBack(page);
  await expect(notice(page)).toBeVisible();
  await markDocument(page);

  // The order on a phone: "Skip to content", "Help", then the notice. The place bar is after the page.
  await page.keyboard.press('Tab');
  await page.keyboard.press('Tab');
  await page.keyboard.press('Tab');
  await expect(reload(page)).toBeFocused();
  await page.keyboard.press('Tab');
  await expect(later(page)).toBeFocused();
  await page.keyboard.press('Enter');
  await expect(notice(page)).toHaveCount(0);
  await expect(reload(page)).toHaveCount(0);
  await expect(h1(page)).toBeFocused();

  await openFirstLesson(page);
  await page.goBack();
  await expect(h1(page)).toBeVisible();
  await expect(notice(page)).toHaveCount(0);
  expect(await sameDocument(page)).toBe(true);

  // The next app start. The new version still waits, so the old one starts again.
  await serveCourse(page);
  await page.reload();
  await expect(notice(page)).toBeVisible();
  expect(await isNewVersion(page)).toBe(false);
  await settle(page);

  await page.keyboard.press('Tab');
  await page.keyboard.press('Tab');
  await page.keyboard.press('Tab');
  await expect(reload(page)).toBeFocused();
  await page.keyboard.press('Enter');
  await expect.poll(() => isNewVersion(page).catch(() => false)).toBe(true);
});

test('no notice shows during a lesson; it shows after the learner leaves', async ({
  page,
  site,
}) => {
  await fakeSpeech(page, 'te-IN', 'works');
  await openApp(page);
  await openFirstLesson(page);
  await markDocument(page);

  site.deploy();
  await comeBack(page);
  await waitingWorker(page);
  await press(page, 'Start lesson');
  await keepLetters(page);
  await expect(page.getByRole('button', { name: 'Continue' })).toBeVisible();
  await expect(notice(page)).toHaveCount(0);
  await expect(reload(page)).toHaveCount(0);
  expect(await sameDocument(page)).toBe(true);

  await press(page, 'Continue');
  await expect(h1(page)).toHaveText('Lesson complete');
  await press(page, 'Back to the path');
  await expect(notice(page)).toBeVisible();
  expect(await sameDocument(page)).toBe(true);
  expect(await isNewVersion(page)).toBe(false);
});

test('with no network, a version that waited before the start shows and loads', async ({
  page,
  context,
  site,
}) => {
  await openApp(page);
  site.deploy();
  await comeBack(page);
  await waitingWorker(page);

  await context.setOffline(true);
  await page.reload();
  await expect(notice(page)).toBeVisible();
  expect(await isNewVersion(page)).toBe(false);
  await settle(page);

  await reload(page).click();
  await expect.poll(() => isNewVersion(page).catch(() => false)).toBe(true);
  await expect(h1(page)).toBeVisible();
});

test('"Reload" in one tab does not reload another tab', async ({ page, context, site }) => {
  await fakeSpeech(page, 'te-IN', 'works');
  await openApp(page);
  // One tab is in a lesson. One is on the home screen, and never opened a lesson.
  await openFirstLesson(page);
  const home = await context.newPage();
  await fakeSpeech(home, 'te-IN', 'works');
  await openApp(home);
  const other = await context.newPage();
  await openApp(other);
  await markDocument(page);
  await markDocument(home);

  site.deploy();
  await comeBack(other);
  await expect(notice(other)).toBeVisible();
  await expect(notice(home)).toBeVisible();
  await reload(other).click();
  await expect.poll(() => isNewVersion(other).catch(() => false)).toBe(true);

  // The lesson goes on, in the old version.
  expect(await sameDocument(page)).toBe(true);
  await press(page, 'Start lesson');
  await keepLetters(page);
  await press(page, 'Continue');
  await expect(h1(page)).toHaveText('Lesson complete');
  await press(page, 'Back to the path');
  await expect(notice(page)).toBeVisible();
  expect(await sameDocument(page)).toBe(true);

  // The server and the cache have the old files no more, but a lesson still opens.
  expect(await sameDocument(home)).toBe(true);
  await openFirstLesson(home);
  await home.goBack();

  await reload(home).click();
  await expect.poll(() => isNewVersion(home).catch(() => false)).toBe(true);
});

// Contrast differs between the themes, so scan both.
for (const colorScheme of ['light', 'dark'] as const) {
  test(`the notice has no axe violations in the ${colorScheme} theme`, async ({ page, site }) => {
    await page.emulateMedia({ colorScheme });
    await openApp(page);
    site.deploy();
    await comeBack(page);
    await expect(notice(page)).toBeVisible();
    const results = await new AxeBuilder({ page: await atRest(page) })
      .withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa'])
      .analyze();
    expect(
      results.violations.flatMap((v) =>
        v.nodes.map((node) => `${v.id}: ${node.target.join(' ')} (${v.helpUrl})`),
      ),
    ).toEqual([]);
    expect(results.passes.map((p) => p.id)).toContain('color-contrast');
    // Telugu text on the page is marked as Telugu.
    expect(
      await page.evaluate(
        () =>
          [...document.body.querySelectorAll('*')].filter(
            (element) =>
              [...element.childNodes].some(
                (node) => node.nodeType === 3 && /[ఀ-౿]/.test(node.textContent!),
              ) && !element.closest('[lang|="te"]'),
          ).length,
      ),
    ).toBe(0);
  });
}

test('at 320 px with 200% text, the notice does not scroll sideways', async ({ page, site }) => {
  await page.setViewportSize({ width: 320, height: 640 });
  await openApp(page);
  site.deploy();
  await comeBack(page);
  await expect(notice(page)).toBeVisible();
  await page.addStyleTag({ content: 'html { font-size: 200% !important; }' });
  await expect(reload(page)).toBeVisible();
  await expect(later(page)).toBeVisible();
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
});
