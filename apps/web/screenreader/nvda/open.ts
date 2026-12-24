// Opens a page of the app and puts NVDA in it.
import { expect, type Page } from '@playwright/test';
import { frontWindow, leaveWindowsSearch } from './front.ts';
import { ignoreInput } from './ignore-input.ts';

/** The part of the `nvda` fixture of `nvdaTest` that this needs. */
interface Nvda {
  navigateToWebContent(): Promise<void>;
  spokenPhraseLog(): Promise<string[]>;
}

/** What NVDA said, and the window in front. For the log of a failed run. */
export async function logNvda(nvda: Nvda): Promise<void> {
  console.log(await nvda.spokenPhraseLog());
  console.log(`Window in front after the failure: ${frontWindow()}`);
}

/** `heading` is the text of the level 1 heading of the page. */
export async function openWithNvda(
  { page, nvda }: { page: Page; nvda: Nvda },
  path: string,
  heading: string,
): Promise<void> {
  const title = page.getByRole('heading', { level: 1 });
  await page.goto(path);
  await expect(title).toHaveText(heading);
  // `navigateToWebContent` clicks the page and presses Tab (ignore-input.ts).
  const ignored = await page.evaluateHandle(ignoreInput);
  // Guidepup cannot leave the Search window of Windows (front.ts).
  leaveWindowsSearch(await page.title());
  try {
    await nvda.navigateToWebContent();
  } catch (error) {
    // What NVDA said while it looked for the window.
    await logNvda(nvda);
    throw error;
  }
  // Do not load the page again: NVDA might not be ready for the new document when the test sends
  // its first key.
  await ignored.evaluate((stop) => stop.abort());
  await expect(title).toHaveText(heading);
}
