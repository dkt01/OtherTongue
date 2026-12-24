// The colors that a part of the page paints: the proof that a fill, an edge or a label is in view.
// A computed style does not prove this with forced colors, because a browser can paint a plate
// behind a text and can drop a fill.
import type { Locator, Page } from '@playwright/test';
import { parseColor } from './contrast';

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

/**
 * The area that a glyph or a mark of the color `ink` covers on the color `ground`, in pixels,
 * from the counts of `paintedColors`. A pixel of `ink` adds 1, and a pixel of `ground` adds 0. A
 * pixel between the 2 colors adds its part of the way from `ground` to `ink`.
 *
 * Do not count the pixels that have exactly the color of a text. A browser smooths the edge of a
 * glyph. Thus a thin glyph can have no pixel of the full color, although it is in view: on Linux,
 * the "!" of 14 px has none. The area changes little with the font and with the smoothing.
 *
 * Use it for a part that has these 2 colors only. A third color adds the part that it has on the
 * line from `ground` to `ink`.
 */
export function inkArea(counts: Record<string, number>, ground: string, ink: string): number {
  const from = parseColor(ground);
  const line = parseColor(ink).map((channel, at) => channel - from[at]!);
  const length = line.reduce((sum, step) => sum + step * step, 0);
  if (length === 0) throw new Error(`The ink and the ground have the same color, ${ink}`);
  let area = 0;
  for (const [color, count] of Object.entries(counts)) {
    const along = parseColor(color).reduce(
      (sum, channel, at) => sum + (channel - from[at]!) * line[at]!,
      0,
    );
    area += Math.min(1, Math.max(0, along / length)) * count;
  }
  return area;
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
