// The colors that a part of the page paints: the proof that a fill, an edge or a label is in view.
// A computed style does not prove this with forced colors, because a browser can paint a plate
// behind a text and can drop a fill.
import type { Locator, Page } from '@playwright/test';

export interface Box {
  x: number;
  y: number;
  width: number;
  height: number;
}

/**
 * The count of pixels of each color in the picture of `part`: an element, or a box of the
 * viewport. A key is `rgb(r, g, b)`.
 */
export async function paintedColors(
  page: Page,
  part: Locator | Box,
): Promise<Record<string, number>> {
  const picture =
    'screenshot' in part
      ? await part.screenshot({ animations: 'disabled' })
      : await page.screenshot({ clip: part, animations: 'disabled' });
  const png = picture.toString('base64');
  return page.evaluate(async (data) => {
    const bytes = Uint8Array.from(atob(data), (char) => char.charCodeAt(0));
    const image = await createImageBitmap(new Blob([bytes], { type: 'image/png' }));
    const canvas = new OffscreenCanvas(image.width, image.height);
    const context = canvas.getContext('2d')!;
    context.drawImage(image, 0, 0);
    const { data: pixels } = context.getImageData(0, 0, image.width, image.height);
    const counts: Record<string, number> = {};
    for (let at = 0; at < pixels.length; at += 4) {
      const color = `rgb(${pixels[at]}, ${pixels[at + 1]}, ${pixels[at + 2]})`;
      counts[color] = (counts[color] ?? 0) + 1;
    }
    return counts;
  }, png);
}

const SYSTEM_COLORS = [
  'Canvas',
  'CanvasText',
  'Highlight',
  'HighlightText',
  'ButtonFace',
  'ButtonText',
  'ButtonBorder',
  'GrayText',
] as const;
export type SystemColor = (typeof SYSTEM_COLORS)[number];

/** The value of each system color on this page now, as `rgb(r, g, b)`. */
export function systemColors(page: Page): Promise<Record<SystemColor, string>> {
  return page.evaluate((names) => {
    const probe = document.body.appendChild(document.createElement('div'));
    const colors = {} as Record<(typeof names)[number], string>;
    for (const name of names) {
      probe.style.backgroundColor = name;
      colors[name] = getComputedStyle(probe).backgroundColor;
    }
    probe.remove();
    return colors;
  }, SYSTEM_COLORS);
}
