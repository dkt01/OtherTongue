// The color functions of the palette recipe and of the pair check
// (docs/design-standard/color/recipe.md, "Functions"; docs/design-standard/color/pairs.md,
// "How to compute a ratio"). A color is a hex text in upper case: `#RRGGBB`, or `#RRGGBBAA` for a
// color with an alpha value.

const HEX_6 = /^#[0-9A-F]{6}$/;
const HEX_8 = /^#[0-9A-F]{8}$/;

/** True for `#RRGGBB` or `#RRGGBBAA` in upper case. */
export function isHexColor(text: string): boolean {
  return HEX_6.test(text) || HEX_8.test(text);
}

/** True for a hex color that has an alpha value (8 digits). */
export function hasAlpha(text: string): boolean {
  return HEX_8.test(text);
}

const byte = (value: number): string => value.toString(16).toUpperCase().padStart(2, '0');

/** A channel value: limited to the range 0 to 255 and rounded. A half goes up. */
const channel = (value: number): number => Math.round(Math.min(255, Math.max(0, value)));

/** The red, green and blue channels (0 to 255) of a hex color with no alpha value. */
export function channels(color: string): [number, number, number] {
  if (!HEX_6.test(color)) {
    throw new Error(`${color} is not a hex color with 6 digits in upper case.`);
  }
  return [
    parseInt(color.slice(1, 3), 16),
    parseInt(color.slice(3, 5), 16),
    parseInt(color.slice(5, 7), 16),
  ];
}

/** `h` is in degrees. `s` and `l` are in percent. The result is `#RRGGBB`. */
export function hsl(h: number, s: number, l: number): string {
  const S = s / 100;
  const L = l / 100;
  const a = S * Math.min(L, 1 - L);
  const f = (n: number): number => {
    const k = (n + h / 30) % 12;
    return L - a * Math.max(-1, Math.min(k - 3, 9 - k, 1));
  };
  return `#${byte(channel(255 * f(0)))}${byte(channel(255 * f(8)))}${byte(channel(255 * f(4)))}`;
}

/** The relative luminance of WCAG 2.x. */
export function luminance(color: string): number {
  const [r, g, b] = channels(color).map((value) => {
    const c = value / 255;
    return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
  }) as [number, number, number];
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

/** The contrast ratio of WCAG 2.x. It is not rounded. */
export function ratio(a: string, b: string): number {
  const la = luminance(a);
  const lb = luminance(b);
  return (Math.max(la, lb) + 0.05) / (Math.min(la, lb) + 0.05);
}

/** Adds an alpha value to a hex color: 2 hex digits for `p × 255`, rounded. */
export function alpha(color: string, p: number): string {
  channels(color);
  return `${color}${byte(channel(p * 255))}`;
}

/** `top` at the opacity `p` (0 to 1) over `under`. The result has no alpha value. */
export function blend(top: string, under: string, p: number): string {
  const t = channels(top);
  const u = channels(under);
  const mix = (index: 0 | 1 | 2): string => byte(channel(p * t[index] + (1 - p) * u[index]));
  return `#${mix(0)}${mix(1)}${mix(2)}`;
}
