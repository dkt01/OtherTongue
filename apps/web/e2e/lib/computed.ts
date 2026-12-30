// What the browser computed for a page of the end-to-end tests: the color of a token, and the box
// of an element. path.spec.ts, word-path.spec.ts and motion.spec.ts use them.
import type { Locator, Page } from '@playwright/test';

/**
 * The values of color tokens (`--s-color-<name>` of the skin, or a token of core) as computed
 * colors, in the theme of the page.
 */
export const tokenColors = (page: Page, ...tokens: string[]) =>
  page.evaluate((names) => {
    const probe = document.body.appendChild(document.createElement('div'));
    const colors = names.map((name) => {
      probe.style.color = `var(${name})`;
      return getComputedStyle(probe).color;
    });
    probe.remove();
    return colors;
  }, tokens);

/** The value of one color token as a computed color. */
export const tokenColor = async (page: Page, token: string) => (await tokenColors(page, token))[0]!;

/** The box of an element that is in the page. */
export const box = async (locator: Locator) => (await locator.boundingBox())!;
