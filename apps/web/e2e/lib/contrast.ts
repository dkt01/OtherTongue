// WCAG contrast ratio of two computed CSS colours (the `rgb()` or `rgba()` text of the browser).

export type Rgb = [number, number, number];

export function parseColor(css: string): Rgb {
  const match =
    /^rgba?\(\s*(\d+(?:\.\d+)?)[,\s]+(\d+(?:\.\d+)?)[,\s]+(\d+(?:\.\d+)?)(?:\s*[,/]\s*(\d*\.?\d+%?))?\s*\)/.exec(
      css,
    );
  if (!match) throw new Error(`Cannot read the colour "${css}"`);
  // A colour with some transparency has no single contrast ratio: the test must flatten it first.
  const alpha = match[4];
  if (alpha !== undefined && (alpha.endsWith('%') ? parseFloat(alpha) / 100 : Number(alpha)) < 1)
    throw new Error(`The colour "${css}" is not opaque`);
  return [Number(match[1]), Number(match[2]), Number(match[3])];
}

function luminance([r, g, b]: Rgb): number {
  const [lr, lg, lb] = [r, g, b].map((channel) => {
    const value = channel / 255;
    return value <= 0.03928 ? value / 12.92 : ((value + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * lr! + 0.7152 * lg! + 0.0722 * lb!;
}

export function contrast(a: string, b: string): number {
  const [light, dark] = [luminance(parseColor(a)), luminance(parseColor(b))].sort((x, y) => y - x);
  return (light! + 0.05) / (dark! + 0.05);
}
