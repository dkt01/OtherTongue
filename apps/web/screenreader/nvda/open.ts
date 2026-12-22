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
  const title = page.getByRole('heading', { level: 1 });
  await page.goto(path);
  await expect(title).toHaveText(heading);
  try {
    await nvda.navigateToWebContent();
  } catch (error) {
    // What NVDA said while it looked for the window.
    console.log(await nvda.spokenPhraseLog());
    throw error;
  }
  // `navigateToWebContent` clicks the middle of the page, which can press a button. Start again.
  await page.reload();
  await expect(title).toHaveText(heading);
}
