// Opens a page of the app and puts NVDA in it.
import { expect, type Page } from '@playwright/test';
import { frontWindow, leaveWindowsSearch } from './front.ts';

/** The part of the `nvda` fixture of `nvdaTest` that this needs. */
interface Nvda {
  navigateToWebContent(): Promise<void>;
  spokenPhraseLog(): Promise<string[]>;
}

/**
 * Stops the mouse events of the page before the app gets them, until the next load. Runs in the
 * page.
 */
function ignoreMouse(): void {
  for (const type of ['pointerdown', 'pointerup', 'mousedown', 'mouseup', 'click']) {
    window.addEventListener(
      type,
      (event) => {
        event.preventDefault();
        event.stopImmediatePropagation();
      },
      true,
    );
  }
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
  // `navigateToWebContent` clicks the middle of the page. That click could press a button or follow
  // a link, and save data. So the page ignores the mouse until it loads again.
  await page.evaluate(ignoreMouse);
  // Guidepup cannot leave the Search window of Windows (front.ts).
  leaveWindowsSearch(await page.title());
  try {
    await nvda.navigateToWebContent();
  } catch (error) {
    // What NVDA said while it looked for the window.
    await logNvda(nvda);
    throw error;
  }
  await page.reload();
  await expect(title).toHaveText(heading);
}
