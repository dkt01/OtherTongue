// The check that no Telugu word of a page is on 2 lines (design standard, chapter 13, test 4).
// script-wrap.spec.ts uses it for the home pages, the dictionary and a lesson. culture.spec.ts
// uses it for the culture notes.
import { expect, type Page } from '@playwright/test';

/** Text at 200%, as a learner sets it in the browser. A new page load drops the style tag. */
export const LARGE_TEXT = 'html { font-size: 200% }';

/**
 * The Telugu words of the page that are in view: how many, and the ones on 2 lines or more. A
 * word is text with no space in it that has a Telugu letter. It is on 2 lines if 2 of its boxes
 * do not share a line. `part` is the selector of the part of the page to read.
 */
export async function teluguWords(
  page: Page,
  part = 'body',
): Promise<{ count: number; split: string[] }> {
  await page.evaluate(async () => void (await document.fonts.ready));
  return page.evaluate((selector) => {
    const telugu = /[\u0C00-\u0C7F]/;
    const walker = document.createTreeWalker(
      document.querySelector(selector)!,
      NodeFilter.SHOW_TEXT,
    );
    const split: string[] = [];
    let count = 0;
    for (let node = walker.nextNode(); node; node = walker.nextNode()) {
      const text = node.nodeValue ?? '';
      if (!telugu.test(text)) continue;
      for (const match of text.matchAll(/\S+/g)) {
        if (!telugu.test(match[0])) continue;
        const range = document.createRange();
        range.setStart(node, match.index);
        range.setEnd(node, match.index + match[0].length);
        const boxes = [...range.getClientRects()].filter((box) => box.width > 0 && box.height > 0);
        // A word that is not drawn (a closed part, text for a screen reader) has no box.
        if (boxes.length === 0) continue;
        count += 1;
        const lines: DOMRect[] = [];
        for (const box of boxes) {
          const shares = (line: DOMRect) => box.top < line.bottom - 1 && box.bottom > line.top + 1;
          if (!lines.some(shares)) lines.push(box);
        }
        if (lines.length > 1) split.push(match[0]);
      }
    }
    return { count, split };
  }, part);
}

/**
 * It waits: a large word gets its size one frame after its box changes (fit-word.ts). `least` is
 * the smallest count of Telugu words that `part` must show. The check for 2 lines reads the full
 * page. The count reads `main`: the frame of each main page has Telugu letters of its own (the
 * logo tile and the Script place), also before the page has its content.
 */
export async function expectWholeWords(page: Page, screen: string, least = 1, part = 'main') {
  await expect
    .poll(async () => (await teluguWords(page)).split, {
      message: `${screen}: Telugu words on 2 lines`,
    })
    .toEqual([]);
  const { count } = await teluguWords(page, part);
  expect(count, `${screen}: Telugu words in view`).toBeGreaterThanOrEqual(least);
}
