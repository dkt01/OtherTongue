// Values of the design tokens for the end-to-end tests. The 2 token files of src/tokens/ are
// generator output (docs/building.md, "Design token data"), so a test reads a value from them and
// holds no copy.
import { readFileSync } from 'node:fs';

const skin = readFileSync(new URL('../../src/tokens/skin-te.css', import.meta.url), 'utf8');

/** The first rule of `css` with this selector, as `name: value` pairs. */
function declarations(css: string, selector: string): Map<string, string> {
  const from = css.indexOf(`${selector} {`);
  if (from < 0) throw new Error(`No rule for ${selector}`);
  const body = css.slice(from, css.indexOf('}', from));
  return new Map([...body.matchAll(/(--[\w-]+):\s*([^;]+);/g)].map((m) => [m[1]!, m[2]!.trim()]));
}

const THEME_RULE = {
  light: ":root[data-skin='te']",
  dark: ":root[data-skin='te'][data-theme='dark']",
} as const;
export type Theme = keyof typeof THEME_RULE;

/** The hex value of a color token of the Telugu skin in one theme, as the token file has it. */
export function skinColor(token: string, theme: Theme): string {
  const value = declarations(skin, THEME_RULE[theme]).get(token);
  if (!value || !/^#[0-9a-f]{6}$/.test(value)) {
    throw new Error(`${token} has no 6-digit hex color in the ${theme} theme`);
  }
  return value;
}

/** `#fff8fa` as the browser gives a computed color: `rgb(255, 248, 250)`. */
export function rgb(hex: string): string {
  const [r, g, b] = [1, 3, 5].map((at) => parseInt(hex.slice(at, at + 2), 16));
  return `rgb(${r}, ${g}, ${b})`;
}

/** The page color of each theme: `--s-color-bg`. */
export const PAGE_COLOR = {
  light: skinColor('--s-color-bg', 'light'),
  dark: skinColor('--s-color-bg', 'dark'),
} as const;
