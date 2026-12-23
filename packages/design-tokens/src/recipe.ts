// The palette recipe, version 1 (docs/design-standard/color/recipe.md). It makes the 24 colors of
// a language skin, for the light and the dark theme, from 4 numbers. The step numbers in the
// comments are the step numbers of that chapter.
//
// A change of a constant, a search range or a test is a new version of the recipe. It is a change
// of the design standard, and it also changes test/expected-palettes.json by hand.
import { alpha, blend, hsl, ratio } from './color.ts';

export const RECIPE_VERSION = 1;

/** The 4 inputs of a skin. The hues are in degrees. The saturation values are in percent. */
export interface RecipeInputs {
  /** Main hue. */
  h1: number;
  /** Second hue. */
  h2: number;
  /** Saturation of the main color in the light theme. The default is 82. */
  sL: number;
  /** Saturation of the main color in the dark theme. The default is 100. */
  sD: number;
}

export type Theme = 'light' | 'dark';
export const THEMES: readonly Theme[] = ['light', 'dark'];

/** The value of each skin color in one theme: token name to hex color. */
export type Palette = Record<string, string>;
export type Palettes = Record<Theme, Palette>;

/** The skin colors that the recipe makes, in the order of the token table of the standard. */
export const RECIPE_TOKENS = [
  '--s-color-bg',
  '--s-color-surface',
  '--s-color-card',
  '--s-color-text',
  '--s-color-text-muted',
  '--s-color-line',
  '--s-color-line-soft',
  '--s-color-accent',
  '--s-color-on-accent',
  '--s-color-accent-text',
  '--s-color-accent-soft',
  '--s-color-track',
  '--s-color-second',
  '--s-color-second-soft',
  '--s-color-deco',
  '--s-color-deco-2',
  '--s-color-deco-line',
  '--s-color-deco-soft',
  '--s-color-key-fn',
  '--s-color-accent-faint',
  '--s-color-second-faint',
  '--s-color-shadow',
  '--s-color-shadow-2',
  '--s-color-shadow-3',
] as const;

/**
 * The core fills that steps 13 and 15 test against: `--c-color-ok-fill` and
 * `--c-color-wrong-fill`. They are constants of recipe version 1. A test fails if they differ
 * from the token data, so a change of one of these core colors is also a change of the recipe.
 */
export const CORE_FILLS: Record<Theme, { ok: string; wrong: string }> = {
  light: { ok: '#DDF5E6', wrong: '#FDE8E4' },
  dark: { ok: '#123F27', wrong: '#5C1A1A' },
};

/** Step 11: the 4 decoration colors are constants in version 1. */
const DECO: Record<Theme, { deco: string; deco2: string; decoLine: string; decoSoft: string }> = {
  light: { deco: '#FFC233', deco2: '#F59E0B', decoLine: '#B45309', decoSoft: '#FFEDBF' },
  dark: { deco: '#FFCB52', deco2: '#F59E0B', decoLine: '#7A4A00', decoSoft: '#4A3508' },
};

const WHITE = '#FFFFFF';
const BLACK = '#000000';

/** The inputs are not usable: a search found no lightness that passes its test. */
export class RecipeError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'RecipeError';
  }
}

/**
 * A search for a lightness. It starts at `from` and goes in steps of 1 toward `to`. The result is
 * the color of the first lightness that passes `test`. `name` is for the error message.
 */
export function first(
  name: string,
  from: number,
  to: number,
  color: (l: number) => string,
  test: (color: string) => boolean,
): string {
  const step = from <= to ? 1 : -1;
  for (let l = from; step > 0 ? l <= to : l >= to; l += step) {
    const candidate = color(l);
    if (test(candidate)) return candidate;
  }
  throw new RecipeError(
    `The recipe found no color for ${name}: no lightness from ${from} to ${to} passes its test.`,
  );
}

/**
 * The color of a drawing that text can cross: `top` at 16% over `under`, or at the largest
 * smaller whole percent for which `top` has 4.5:1 or more on the result. At 0% it is `under`.
 */
export function faint(top: string, under: string): string {
  for (let n = 16; n > 0; n -= 1) {
    const color = blend(top, under, n / 100);
    if (ratio(top, color) >= 4.5) return color;
  }
  return under;
}

/** True if `color` has `least`:1 or more against each surface. */
const against = (color: string, least: number, surfaces: readonly string[]): boolean =>
  surfaces.every((surface) => ratio(color, surface) >= least);

function lightPalette({ h1, h2, sL }: RecipeInputs): Palette {
  const fills = CORE_FILLS.light;
  const bg = hsl(h1, 100, 98.6); // 1
  const surface = hsl(h1, 62, 94.6); // 2
  const card = WHITE; // 3
  const lineSoft = hsl(h1, 52, 88.5); // 4
  const track = hsl(h1, 40, 86.5); // 5
  const accentSoft = hsl(h1, 82, 93.6); // 6
  const keyFn = hsl(h1, 50, 89); // 7
  const secondSoft = hsl(h2, 55, 90.5); // 8
  const text = hsl(h1, 45, 13); // 9
  const onAccent = WHITE; // 10
  const { deco, deco2, decoLine, decoSoft } = DECO.light; // 11
  const textMuted = first(
    '--s-color-text-muted (light)',
    38,
    15,
    (l) => hsl(h1, 17, l),
    (c) => against(c, 4.7, [bg, surface, accentSoft, secondSoft, decoSoft]),
  ); // 12
  const line = first(
    '--s-color-line (light)',
    54,
    30,
    (l) => hsl(h1, 12, l),
    (c) => against(c, 3.2, [bg, surface, card, fills.ok, fills.wrong]),
  ); // 13
  const accent = first(
    '--s-color-accent (light)',
    48,
    18,
    (l) => hsl(h1, sL, l),
    (c) => ratio(WHITE, c) >= 4.8 && ratio(c, track) >= 3.2,
  ); // 14
  const accentText = first(
    '--s-color-accent-text (light)',
    46,
    12,
    (l) => hsl(h1, sL + 2, l),
    (c) => ratio(c, accentSoft) >= 4.8 && ratio(c, fills.ok) >= 4.7,
  ); // 15
  const second = first(
    '--s-color-second (light)',
    42,
    10,
    (l) => hsl(h2, 80, l),
    (c) => ratio(c, bg) >= 4.8 && ratio(c, WHITE) >= 4.8,
  ); // 16
  return {
    '--s-color-bg': bg,
    '--s-color-surface': surface,
    '--s-color-card': card,
    '--s-color-text': text,
    '--s-color-text-muted': textMuted,
    '--s-color-line': line,
    '--s-color-line-soft': lineSoft,
    '--s-color-accent': accent,
    '--s-color-on-accent': onAccent,
    '--s-color-accent-text': accentText,
    '--s-color-accent-soft': accentSoft,
    '--s-color-track': track,
    '--s-color-second': second,
    '--s-color-second-soft': secondSoft,
    '--s-color-deco': deco,
    '--s-color-deco-2': deco2,
    '--s-color-deco-line': decoLine,
    '--s-color-deco-soft': decoSoft,
    '--s-color-key-fn': keyFn,
    '--s-color-accent-faint': faint(onAccent, accent), // 17
    '--s-color-second-faint': faint(bg, second), // 18
    '--s-color-shadow': alpha(BLACK, 0.04), // 19
    '--s-color-shadow-2': alpha(accent, 0.12), // 20
    '--s-color-shadow-3': alpha(accent, 0.26), // 21
  };
}

function darkPalette({ h1, h2, sD }: RecipeInputs): Palette {
  const fills = CORE_FILLS.dark;
  const bg = hsl(h1, 38, 9.5); // 1
  const surface = hsl(h1, 35, 14); // 2
  const card = hsl(h1, 34, 17.3); // 3
  const lineSoft = hsl(h1, 30, 25.5); // 4
  const track = hsl(h1, 31, 29.5); // 5
  const accentSoft = hsl(h1, 44, 23); // 6
  const keyFn = lineSoft; // 7
  const secondSoft = hsl(h2, 56, 16.5); // 8
  const text = hsl(h1, 100, 97.6); // 9
  const onAccent = hsl(h1, 76, 11.5); // 10
  const { deco, deco2, decoLine, decoSoft } = DECO.dark; // 11
  const textMuted = first(
    '--s-color-text-muted (dark)',
    80,
    96,
    (l) => hsl(h1, 30, l),
    (c) => against(c, 4.7, [bg, surface, card, accentSoft, secondSoft, decoSoft]),
  ); // 12
  const line = first(
    '--s-color-line (dark)',
    60,
    90,
    (l) => hsl(h1, 18, l),
    (c) => against(c, 3.2, [bg, surface, card, fills.ok, fills.wrong]),
  ); // 13
  const accent = first(
    '--s-color-accent (dark)',
    74,
    94,
    (l) => hsl(h1, sD, l),
    (c) => ratio(onAccent, c) >= 4.8 && ratio(c, track) >= 3.2,
  ); // 14
  const accentText = first(
    '--s-color-accent-text (dark)',
    78,
    96,
    (l) => hsl(h1, sD, l),
    (c) => ratio(c, accentSoft) >= 4.8 && ratio(c, card) >= 4.8 && ratio(c, fills.ok) >= 4.7,
  ); // 15
  const second = first(
    '--s-color-second (dark)',
    62,
    92,
    (l) => hsl(h2, 62, l),
    (c) => ratio(bg, c) >= 4.8 && ratio(c, card) >= 4.8,
  ); // 16
  return {
    '--s-color-bg': bg,
    '--s-color-surface': surface,
    '--s-color-card': card,
    '--s-color-text': text,
    '--s-color-text-muted': textMuted,
    '--s-color-line': line,
    '--s-color-line-soft': lineSoft,
    '--s-color-accent': accent,
    '--s-color-on-accent': onAccent,
    '--s-color-accent-text': accentText,
    '--s-color-accent-soft': accentSoft,
    '--s-color-track': track,
    '--s-color-second': second,
    '--s-color-second-soft': secondSoft,
    '--s-color-deco': deco,
    '--s-color-deco-2': deco2,
    '--s-color-deco-line': decoLine,
    '--s-color-deco-soft': decoSoft,
    '--s-color-key-fn': keyFn,
    '--s-color-accent-faint': faint(onAccent, accent), // 17
    '--s-color-second-faint': faint(bg, second), // 18
    '--s-color-shadow': alpha(BLACK, 0.25), // 19
    '--s-color-shadow-2': alpha(BLACK, 0.3), // 20
    '--s-color-shadow-3': '#00000000', // 21: no shadow
  };
}

/** The palette of a skin in the 2 themes. It throws a `RecipeError` if a search finds no color. */
export function recipe(inputs: RecipeInputs): Palettes {
  return { light: lightPalette(inputs), dark: darkPalette(inputs) };
}

/** The meaning hues, in degrees: wrong, draft and right. */
export const MEANING_HUES = { wrong: 3, draft: 40, right: 150 } as const;

/**
 * The band of hues that a main hue does not use (docs/design-standard/color/README.md, "Rules for
 * the colors of a skin", rule 3). To the eye it is near the green of "right". The 2 ends are in
 * the band.
 */
export const UNUSED_MAIN_HUES = { from: 65, to: 125 } as const;

/** The distance of 2 hues, in degrees: the shorter way around the circle. */
export function hueDistance(a: number, b: number): number {
  const d = Math.abs(a - b) % 360;
  return Math.min(d, 360 - d);
}

/**
 * The inputs that do not obey the ranges, or rules 1 to 3 of "Rules for the inputs". An empty
 * list: the inputs obey them. Rule 4 is `recipe()`, and rule 5 is the pair check.
 */
export function inputProblems({ h1, h2, sL, sD }: RecipeInputs): string[] {
  const problems: string[] = [];
  const range = (name: string, value: number, max: number): void => {
    if (!Number.isFinite(value) || value < 0 || value > max) {
      problems.push(`${name} is ${value}. It must be from 0 to ${max}.`);
    }
  };
  range('h1', h1, 360);
  range('h2', h2, 360);
  range('sL', sL, 98);
  range('sD', sD, 100);
  if (problems.length > 0) return problems;
  for (const [meaning, hue] of Object.entries(MEANING_HUES)) {
    if (hueDistance(h1, hue) < 25) {
      problems.push(
        `Rule 1: h1 (${h1}) is ${hueDistance(h1, hue)} degrees from the hue of "${meaning}" (${hue}). The least distance is 25.`,
      );
    }
  }
  if (h1 >= UNUSED_MAIN_HUES.from && h1 <= UNUSED_MAIN_HUES.to) {
    problems.push(
      `Rule 1: h1 (${h1}) is in the band from ${UNUSED_MAIN_HUES.from} to ${UNUSED_MAIN_HUES.to} degrees. A main hue does not use this band.`,
    );
  }
  if (hueDistance(h1, h2) < 60) {
    problems.push(
      `Rule 2: h2 (${h2}) is ${hueDistance(h1, h2)} degrees from h1 (${h1}). The least distance is 60.`,
    );
  }
  for (const [meaning, hue] of Object.entries(MEANING_HUES)) {
    if (hueDistance(h2, hue) < 15) {
      problems.push(
        `Rule 3: h2 (${h2}) is ${hueDistance(h2, hue)} degrees from the hue of "${meaning}" (${hue}). The least distance is 15.`,
      );
    }
  }
  return problems;
}
