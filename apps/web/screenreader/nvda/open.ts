// Opens a page of the app and puts NVDA in it.
import { expect, type Page } from '@playwright/test';

/** The part of the `nvda` fixture of `nvdaTest` that this needs. */
interface Nvda {
  navigateToWebContent(): Promise<void>;
  spokenPhraseLog(): Promise<string[]>;
}

/** `heading` is the text of the level 1 heading of the page. */
export async function openWithNvda(
  { page, nvda }: { page: Page; nvda: Nvda },
  path: string,
  heading: string,
): Promise<void> {
  // `navigateToWebContent` clicks the middle of the page. On a page of the app, that click can
  // press a button or follow a link, and save data. So it gets a page with nothing to press.
  await page.setContent('<title>Screen reader start</title><p>Start of the test.</p>');
  try {
    await nvda.navigateToWebContent();
  } catch (error) {
    // What NVDA said while it looked for the window.
    console.log(await nvda.spokenPhraseLog());
    throw error;
  }
  await page.goto(path);
  await expect(page.getByRole('heading', { level: 1 })).toHaveText(heading);
}
