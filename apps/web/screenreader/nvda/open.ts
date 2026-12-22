// Opens a page of the app and puts NVDA in it.
import { expect, type Page } from '@playwright/test';

/** The part of the `nvda` fixture of `nvdaTest` that this needs. */
interface Nvda {
  navigateToWebContent(): Promise<void>;
  spokenPhraseLog(): Promise<string[]>;
}

// A page with nothing to press, on the origin of the app, so that the next load stays in the same
// process of Chromium. The service worker never answers a path under /api.
const START = '/api/screen-reader-start';

/** `heading` is the text of the level 1 heading of the page. */
export async function openWithNvda(
  { page, nvda }: { page: Page; nvda: Nvda },
  path: string,
  heading: string,
): Promise<void> {
  // `navigateToWebContent` clicks the middle of the page. On a page of the app, that click can
  // press a button or follow a link, and save data. So it gets the start page.
  await page.route(`**${START}`, (route) =>
    route.fulfill({
      contentType: 'text/html',
      body: '<!doctype html><title>Screen reader start</title><p>Start of the test.</p>',
    }),
  );
  await page.goto(START);
  try {
    await nvda.navigateToWebContent();
  } catch (error) {
    // What NVDA said while it looked for the window.
    console.log(await nvda.spokenPhraseLog());
    throw error;
  }
  await page.goto(path);
  await expect(page.getByRole('heading', { level: 1 })).toHaveText(heading);
  // A fixed wait: NVDA reads the new page after the browser shows it, and nothing says that it is
  // ready. Without the wait, the first command can say nothing.
  await page.waitForTimeout(3000);
}
