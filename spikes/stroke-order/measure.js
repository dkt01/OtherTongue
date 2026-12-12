// Font measurements in the browser, shared by index.html and draw.html.
// At font-size 1000 px, 1 px is 1 font unit of the pinned Noto Sans Telugu file.

export const ASC = 869; // hhea ascender of the pinned font
export const DESC = 483; // hhea descender (as a positive number)
const PAD = 300;

const cv = document.createElement('canvas');
const ctx = cv.getContext('2d', { willReadFrequently: true });

/** Draw the letter and return a test for "this point is ink" in the y-down font-unit frame. */
export function glyphMask(ch) {
  cv.width = 1000 + 2 * PAD;
  cv.height = ASC + DESC + 2 * PAD;
  ctx.font = '1000px "Noto Sans Telugu"'; // weight 400, the default
  ctx.fillText(ch, PAD, PAD + ASC);
  const { data, width, height } = ctx.getImageData(0, 0, cv.width, cv.height);
  const inkAt = (x, y) => {
    const px = Math.round(x + PAD);
    const py = Math.round(y + PAD + ASC);
    return px >= 0 && py >= 0 && px < width && py < height && data[(py * width + px) * 4 + 3] > 127;
  };
  return { inkAt, data, width, height };
}

/**
 * Advance (measureText width) and ink box [xMin, yMin, xMax, yMax] from a pixel scan.
 * measureText's actualBoundingBox values were 4 to 13 units off in Chromium, so they are not used.
 * The scan agrees with HarfBuzz (check-font.py) to 1 unit for the prototype letters.
 */
export function measure(ch) {
  const { data, width, height } = glyphMask(ch);
  ctx.font = '1000px "Noto Sans Telugu"';
  const advance = Math.round(ctx.measureText(ch).width);
  let x0 = width, y0 = height, x1 = -1, y1 = -1;
  for (let y = 0; y < height; y++)
    for (let x = 0; x < width; x++)
      if (data[(y * width + x) * 4 + 3] > 127) {
        if (x < x0) x0 = x;
        if (x > x1) x1 = x;
        if (y < y0) y0 = y;
        if (y > y1) y1 = y;
      }
  return { advance, ink: [x0 - PAD, y0 - PAD - ASC, x1 + 1 - PAD, y1 + 1 - PAD - ASC] };
}
