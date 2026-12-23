/**
 * Takes one screenshot of the page for a PR. All data is synthetic: the test course of
 * `lib/course.ts`, a pretend voice and the API stub.
 */
import { expect, type Browser } from '@playwright/test';
import { openHome, rows } from './course';
import {
  assertKnownLesson,
  assertLocalUrl,
  isSignedOutRoute,
  VIEWPORTS,
  type Device,
  type Theme,
} from './shots';
import { SIGNED_OUT, signedIn } from './signed-in';
import { fakeSpeech } from './speech';

export async function capture(
  browser: Browser,
  baseURL: string,
  { route, theme, device }: { route: string; theme: Theme; device: Device },
  path: string,
): Promise<{ png: Buffer; background: string }> {
  assertLocalUrl(baseURL);
  assertKnownLesson(route, rows());
  const context = await browser.newContext({
    baseURL,
    viewport: VIEWPORTS[device],
    colorScheme: theme,
    reducedMotion: 'reduce',
    // A service worker would answer in place of the test course.
    serviceWorkers: 'block',
    storageState: isSignedOutRoute(route) ? SIGNED_OUT : signedIn(new URL(baseURL).origin),
  });
  try {
    // Nothing from another server can get into the image.
    await context.route(
      (url) => url.origin !== new URL(baseURL).origin,
      (request) => request.abort(),
    );
    // A sync with nothing to get, so that the images show the state "Synced".
    await context.route('**/api/v1/sync/events*', (request) =>
      request.fulfill({
        json:
          request.request().method() === 'POST'
            ? { accepted: [], duplicates: [], rejected: [] }
            : { events: [], cursor: 0, hasMore: false },
      }),
    );
    const page = await context.newPage();
    await fakeSpeech(page, 'te-IN', 'works');
    if (isSignedOutRoute(route)) {
      await page.goto(route);
      const ready =
        route === '/privacy'
          ? page.getByRole('heading', { level: 1, name: 'Your data in Alpha 1' })
          : page.getByLabel('Username');
      await expect(ready).toBeVisible();
    } else {
      // The home screen first: it installs the test course, which a lesson route needs.
      await openHome(page);
      // A fast sync can bring the first-run tour, which `openHome` skips. Then the link says "Open next lesson".
      await expect(
        page
          .getByRole('link', { name: 'Start lesson 1' })
          .or(page.getByRole('link', { name: 'Open next lesson' })),
      ).toBeVisible();
      if (route !== '/') await page.goto(route);
      // An error screen has no such control, so it fails here.
      const ready =
        route === '/dictionary'
          ? page.getByRole('searchbox', { name: 'Search words' })
          : route.startsWith('/dictionary/')
            ? page.locator('h1.headword')
            : route === '/you' || route.startsWith('/progress')
              ? page.getByRole('heading', { name: 'Lessons by unit' })
              : page.getByRole('button', {
                  name:
                    route === '/settings'
                      ? 'Sign out'
                      : route === '/help'
                        ? 'Show the welcome page again'
                        : 'Romanization',
                });
      // After the first sync, the next load of any page of the app shows the first-run tour. End it.
      const skip = page.getByRole('button', { name: 'Skip to lessons' });
      await expect(ready.or(skip)).toBeVisible();
      if (await skip.isVisible()) await skip.click();
      await expect(ready).toBeVisible();
    }
    await page.waitForLoadState('networkidle');
    await page.evaluate(async () => void (await document.fonts.ready));
    const background = await page.evaluate(
      () => getComputedStyle(document.documentElement).backgroundColor,
    );
    // The viewport only: no browser frame, no address bar.
    return { png: await page.screenshot({ path, animations: 'disabled' }), background };
  } finally {
    await context.close();
  }
}
