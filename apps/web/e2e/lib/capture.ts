/**
 * Takes one screenshot of the page for a PR. All data is synthetic: the test course of
 * `lib/course.ts` with one quiz lesson, a pretend voice and the API stub.
 */
import { expect, type Browser } from '@playwright/test';
import { openHome, rows } from './course';
import { PAUSE_MS } from './lesson';
import { motionEnd } from './motion';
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

/** The lesson of the test course that has a quiz step, for the screenshots only. */
export const QUIZ_LESSON = 'te-lesson-3';

/**
 * The test course has only "New words" steps. The screenshots also need a quiz, so one lesson has
 * a choice step here: `--click` cannot type. The other tests keep the default rows.
 */
const shotRows = () =>
  rows((row) => {
    if (row.id !== QUIZ_LESSON) return;
    const quiz = {
      type: 'recognition',
      target: 'te-akka',
      prompt: 'script',
      answer: 'gloss',
      choices: ['te-amma'],
    };
    row.steps = [{ kind: 'quiz', quiz }];
  });

/** The time for the screen of the last click to show. */
const SETTLE_MS = PAUSE_MS;

export async function capture(
  browser: Browser,
  baseURL: string,
  {
    route,
    clicks = [],
    theme,
    device,
  }: { route: string; clicks?: readonly string[]; theme: Theme; device: Device },
  path: string,
): Promise<{ png: Buffer; background: string; text: string }> {
  assertLocalUrl(baseURL);
  const course = shotRows();
  assertKnownLesson(route, course);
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
      await openHome(page, '/', course);
      // The learner has no progress, so the next-lesson card opens lesson 1. A fast sync can bring
      // the first-run tour, which `openHome` skips. The card says the same after it.
      await expect(page.getByRole('link', { name: 'Open lesson 1' })).toBeVisible();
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
    for (const name of clicks) {
      const exact = { name, exact: true };
      // The player ignores a second press that comes too soon.
      await page.waitForTimeout(PAUSE_MS);
      await page
        .getByRole('button', exact)
        .or(page.getByRole('radio', exact))
        .or(page.getByRole('link', exact))
        // Shorter than the test timeout, so that the error names the control that is not there.
        .click({ timeout: 15_000 });
    }
    if (clicks.length > 0) {
      // No hover state in the image, and time for the next screen to show.
      await page.mouse.move(0, 0);
      await page.waitForTimeout(SETTLE_MS);
      await motionEnd(page);
    }
    await page.waitForLoadState('networkidle');
    await page.evaluate(async () => void (await document.fonts.ready));
    const background = await page.evaluate(
      () => getComputedStyle(document.documentElement).backgroundColor,
    );
    // The words of the page, so that a test can tell which screen this is.
    const text = await page.locator('body').innerText();
    // The viewport only: no browser frame, no address bar.
    return { png: await page.screenshot({ path, animations: 'disabled' }), background, text };
  } finally {
    await context.close();
  }
}
