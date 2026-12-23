// The token data and its rules (ADR-0021, section 2.3). The sources are these files:
//   packages/design-tokens/tokens/tokens.json  each token, and the values that core owns
//   packages/design-tokens/tokens/pairs.json   the pair list
//   packages/lang-te/skin/skin.json            the inputs of the Telugu skin
// The recipe (recipe.ts) makes the colors of a skin. This module reads the files and refuses data
// that does not obey the rules, so the generator and the tests work only with usable data.
// It also reads the version line of docs/design-standard/README.md: each generated table shows
// that version.
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

import { hasAlpha, isHexColor } from './color.ts';
import type { Pair } from './pairs.ts';
import { RECIPE_TOKENS } from './recipe.ts';
import type { Palette, RecipeInputs, Theme } from './recipe.ts';

/** The root of the repository. */
export const ROOT = fileURLToPath(new URL('../../../', import.meta.url));

export const SOURCES = {
  tokens: 'packages/design-tokens/tokens/tokens.json',
  pairs: 'packages/design-tokens/tokens/pairs.json',
  skin: 'packages/lang-te/skin/skin.json',
} as const;

/** The groups that have custom properties. `motif` is the id of a drawing file. */
export const GROUPS = [
  'color',
  'type',
  'script',
  'space',
  'size',
  'shape',
  'elev',
  'layout',
  'icon',
  'motion',
  'ease',
] as const;
export type Group = (typeof GROUPS)[number];
export type Owner = 'c' | 's' | 'f';

/** `--<c|s|f>-<group>-<role>[-<variant>]`: the variant is 1 part or 2 parts (ADR-0021, 1). */
const TOKEN_NAME = new RegExp(`^--([csf])-(${GROUPS.join('|')})(?:-[a-z0-9]+){1,3}$`);

/** The system colors of CSS. A forced-colors value of a color token is one of them. */
export const SYSTEM_COLORS = [
  'AccentColor',
  'AccentColorText',
  'ActiveText',
  'ButtonBorder',
  'ButtonFace',
  'ButtonText',
  'Canvas',
  'CanvasText',
  'Field',
  'FieldText',
  'GrayText',
  'Highlight',
  'HighlightText',
  'LinkText',
  'Mark',
  'MarkText',
  'SelectedItem',
  'SelectedItemText',
  'VisitedText',
];

export interface Token {
  name: string;
  /** The letter of the name: `c` core, `s` language skin, `f` festival skin. */
  owner: Owner;
  group: Group;
  use: string;
  /** A core token that is not a color: its value. */
  value?: string;
  /** A core color: its values in the 2 themes. */
  light?: string;
  dark?: string;
  /** The value with forced colors: a system color, or `none` for an elevation token. */
  forcedColors?: string;
}

/** A breakpoint is a token in the data, but it is not a custom property. */
export interface Breakpoint {
  name: string;
  value: string;
  use: string;
}

export interface TokenData {
  tokens: Token[];
  breakpoints: Breakpoint[];
}

export interface Skin {
  /** The value of `data-skin`. */
  id: string;
  /** The language tag of the script text: the style sheet selects it with `:lang()`. */
  lang: string;
  recipe: RecipeInputs;
  /** The value of each skin token that the recipe does not make. */
  values: Record<string, string>;
}

/** The data does not obey the rules. `problems` has one line for each fault. */
export class DataError extends Error {
  problems: string[];
  constructor(file: string, problems: string[]) {
    super(`${file}:\n${problems.map((problem) => `  ${problem}`).join('\n')}`);
    this.name = 'DataError';
    this.problems = problems;
  }
}

const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === 'object' && value !== null && !Array.isArray(value);
const isText = (value: unknown): value is string => typeof value === 'string' && value !== '';

/**
 * A value goes into a declaration, so it cannot end the declaration or its block. A backslash can
 * hide one of these characters.
 */
const UNSAFE = /[;{}\n\r\\]|\/\*/;
/** A quote with no end takes the text after the declaration into the value. */
const hasOpenQuote = (value: string): boolean =>
  ['"', "'"].some((quote) => value.split(quote).length % 2 === 0);
/** ADR-0021, section 2.3, item 4: the browser list is open, so these functions are not used. */
const NOT_PERMITTED = /\b(light-dark|color-mix|oklch)\(/i;

function valueProblem(value: string): string | undefined {
  if (UNSAFE.test(value) || hasOpenQuote(value)) {
    return 'has a character that a CSS value cannot have here';
  }
  if (NOT_PERMITTED.test(value)) return 'uses a color function that is not permitted';
  // A token value needs no file. `url()` makes a request.
  if (/\burl\(/i.test(value)) return 'uses url(), which is not permitted';
  return undefined;
}

function unknownKeys(item: Record<string, unknown>, known: readonly string[]): string[] {
  return Object.keys(item).filter((key) => !known.includes(key));
}

/** The tokens and the breakpoints of tokens.json. It throws a `DataError`. */
export function parseTokenData(json: unknown, file: string = SOURCES.tokens): TokenData {
  const problems: string[] = [];
  const tokens: Token[] = [];
  const breakpoints: Breakpoint[] = [];
  if (!isRecord(json) || !Array.isArray(json.tokens) || !Array.isArray(json.breakpoints)) {
    throw new DataError(file, ['The file must have the lists `tokens` and `breakpoints`.']);
  }
  const seen = new Set<string>();
  for (const [index, item] of json.tokens.entries()) {
    if (!isRecord(item) || !isText(item.name)) {
      problems.push(`Token ${index + 1} has no name.`);
      continue;
    }
    const { name, use, value, light, dark, forcedColors } = item;
    const fault = (text: string): void => void problems.push(`${name}: ${text}`);
    const match = TOKEN_NAME.exec(name);
    if (!match) {
      fault('The name does not obey the name rule: --<c|s|f>-<group>-<role>[-<variant>].');
      continue;
    }
    if (seen.has(name)) fault('The name is in the list 2 times.');
    seen.add(name);
    const owner = match[1] as Owner;
    const group = match[2] as Group;
    for (const key of unknownKeys(item, [
      'name',
      'use',
      'value',
      'light',
      'dark',
      'forcedColors',
    ])) {
      fault(`The key "${key}" is not known.`);
    }
    if (!isText(use)) fault('The token has no use.');
    for (const [key, field] of Object.entries({ value, light, dark, forcedColors })) {
      if (field !== undefined && !isText(field)) fault(`"${key}" is not a text.`);
    }
    const has = { value: isText(value), light: isText(light), dark: isText(dark) };
    if (owner !== 'c') {
      // The recipe, skin.json or a festival skin gives the value.
      if (has.value || has.light || has.dark) {
        fault('Only a core token has a value in this file. The skin gives the value.');
      }
    } else if (group === 'color') {
      if (has.value || !has.light || !has.dark) {
        fault('A core color has the values "light" and "dark", and no "value".');
      }
      for (const [theme, color] of Object.entries({ light, dark })) {
        if (isText(color) && !isHexColor(color)) {
          fault(`The ${theme} value ${color} is not a hex color with 6 or 8 digits in upper case.`);
        }
      }
    } else {
      if (!has.value || has.light || has.dark) {
        fault('A core token that is not a color has a "value", and no "light" or "dark".');
      }
      const reason = isText(value) ? valueProblem(value) : undefined;
      if (reason) fault(`The value ${reason}.`);
    }
    if (isText(forcedColors)) {
      if (group === 'color' && !SYSTEM_COLORS.includes(forcedColors)) {
        fault(`The forced-colors value ${forcedColors} is not a system color.`);
      } else if (group === 'elev' && forcedColors !== 'none') {
        fault('The forced-colors value of an elevation token is "none".');
      } else if (group !== 'color' && group !== 'elev') {
        fault('Only a color token and an elevation token have a forced-colors value.');
      } else if (owner === 'f') {
        fault('A festival color has no forced-colors value: the drawing is hidden.');
      }
    }
    tokens.push({
      name,
      owner,
      group,
      use: isText(use) ? use : '',
      ...(isText(value) ? { value } : {}),
      ...(isText(light) ? { light } : {}),
      ...(isText(dark) ? { dark } : {}),
      ...(isText(forcedColors) ? { forcedColors } : {}),
    });
  }

  // The recipe makes each skin color, and no other color.
  const skinColors = tokens
    .filter((t) => t.owner === 's' && t.group === 'color')
    .map((t) => t.name);
  const made: readonly string[] = RECIPE_TOKENS;
  for (const name of skinColors) {
    if (!made.includes(name)) problems.push(`${name}: The recipe does not make this skin color.`);
  }
  for (const name of made) {
    if (!skinColors.includes(name))
      problems.push(`${name}: The recipe makes it, but the list does not have it.`);
  }

  for (const [index, item] of json.breakpoints.entries()) {
    if (!isRecord(item) || !isText(item.name) || !isText(item.value) || !isText(item.use)) {
      problems.push(`Breakpoint ${index + 1} must have a name, a value and a use.`);
      continue;
    }
    for (const key of unknownKeys(item, ['name', 'value', 'use'])) {
      problems.push(`Breakpoint ${item.name}: The key "${key}" is not known.`);
    }
    if (!/^[0-9.]+rem$/.test(item.value)) {
      problems.push(`Breakpoint ${item.name}: The value ${item.value} is not a width in rem.`);
    }
    breakpoints.push({ name: item.name, value: item.value, use: item.use });
  }
  if (problems.length > 0) throw new DataError(file, problems);
  return { tokens, breakpoints };
}

/** The pair list of pairs.json. Each pair names 2 color tokens of the data. */
export function parsePairs(json: unknown, data: TokenData, file: string = SOURCES.pairs): Pair[] {
  if (!isRecord(json) || !Array.isArray(json.pairs)) {
    throw new DataError(file, ['The file must have the list `pairs`.']);
  }
  const problems: string[] = [];
  const pairs: Pair[] = [];
  const byName = new Map(data.tokens.map((token) => [token.name, token]));
  for (const [index, item] of json.pairs.entries()) {
    const no = index + 1;
    if (!isRecord(item)) {
      problems.push(`Pair ${no} is not an object.`);
      continue;
    }
    const { text, surface, kind, source, use } = item;
    // A new pair gets the next number, and an old pair keeps its number.
    if (item.no !== no) problems.push(`Pair ${no} has the number ${String(item.no)}.`);
    for (const key of unknownKeys(item, ['no', 'text', 'surface', 'kind', 'source', 'use'])) {
      problems.push(`Pair ${no}: The key "${key}" is not known.`);
    }
    for (const [key, name] of Object.entries({ text, surface })) {
      const token = isText(name) ? byName.get(name) : undefined;
      if (!token || token.group !== 'color' || token.owner === 'f') {
        problems.push(
          `Pair ${no}: "${key}" is not a core color or a skin color of the token data.`,
        );
      } else if (
        [token.light, token.dark].some((color) => color !== undefined && hasAlpha(color))
      ) {
        // The pair check computes each pair in the 2 themes, so one theme with an alpha value is
        // a fault.
        problems.push(`Pair ${no}: ${token.name} has an alpha value, so it has no contrast ratio.`);
      }
    }
    if (kind !== 'text' && kind !== 'mark')
      problems.push(`Pair ${no}: "kind" is not text or mark.`);
    if (source !== 'mockup' && source !== 'added') {
      problems.push(`Pair ${no}: "source" is not mockup or added.`);
    }
    if (!isText(use)) problems.push(`Pair ${no} has no use.`);
    if (
      isText(text) &&
      isText(surface) &&
      isText(use) &&
      (kind === 'text' || kind === 'mark') &&
      (source === 'mockup' || source === 'added')
    ) {
      pairs.push({ no, text, surface, kind, source, use });
    }
  }
  if (problems.length > 0) throw new DataError(file, problems);
  return pairs;
}

/** The 4 inputs of the recipe. The ranges and the hue rules are in `inputProblems()`. */
export function parseRecipeInputs(json: unknown, file: string): RecipeInputs {
  const keys = ['h1', 'h2', 'sL', 'sD'] as const;
  if (!isRecord(json) || !keys.every((key) => typeof json[key] === 'number')) {
    throw new DataError(file, ['The recipe inputs are the 4 numbers h1, h2, sL and sD.']);
  }
  const extra = unknownKeys(json, keys);
  if (extra.length > 0) throw new DataError(file, [`The key "${extra[0]}" is not a recipe input.`]);
  const [h1, h2, sL, sD] = keys.map((key) => json[key] as number) as [
    number,
    number,
    number,
    number,
  ];
  return { h1, h2, sL, sD };
}

/** The inputs of a skin: skin.json. */
export function parseSkin(json: unknown, data: TokenData, file: string = SOURCES.skin): Skin {
  if (!isRecord(json) || !isRecord(json.values)) {
    throw new DataError(file, ['The file must have "id", "lang", "recipe" and "values".']);
  }
  const problems: string[] = [];
  const { id, lang, values } = json;
  for (const key of unknownKeys(json, ['id', 'lang', 'recipe', 'values'])) {
    problems.push(`The key "${key}" is not known.`);
  }
  if (!isText(id) || !/^[a-z][a-z0-9-]*$/.test(id)) {
    problems.push('"id" is lowercase letters, digits and hyphens. It is the value of data-skin.');
  }
  if (!isText(lang) || !/^[a-z]{2,3}(-[A-Za-z0-9]+)*$/.test(lang)) {
    problems.push('"lang" is a language tag, for example "te".');
  }
  const inputs = parseRecipeInputs(json.recipe, file);
  // The skin gives each skin token that the recipe does not make, and no other value.
  const made: readonly string[] = RECIPE_TOKENS;
  const needed = data.tokens
    .filter((token) => token.owner === 's' && !made.includes(token.name))
    .map((token) => token.name);
  const result: Record<string, string> = {};
  for (const name of needed) {
    const value = values[name];
    if (!isText(value)) {
      problems.push(`"values" has no text for ${name}.`);
      continue;
    }
    const reason = valueProblem(value);
    if (reason) problems.push(`${name}: The value ${reason}.`);
    result[name] = value;
  }
  for (const name of Object.keys(values)) {
    if (!needed.includes(name)) {
      problems.push(`${name} is not a skin token that a skin gives. The recipe makes each color.`);
    }
  }
  if (problems.length > 0 || !isText(id) || !isText(lang)) throw new DataError(file, problems);
  return { id, lang, recipe: inputs, values: result };
}

export function readJson(path: string, root: string = ROOT): unknown {
  return JSON.parse(readFileSync(join(root, path), 'utf8'));
}

/** The index of the design standard. Its version line is the one place that gives the version. */
export const STANDARD_INDEX = 'docs/design-standard/README.md';

/** The version of the design standard and its date (docs/design-standard/README.md). */
export interface StandardVersion {
  version: number;
  /** A local date: `YYYY-MM-DD`. */
  date: string;
}

/**
 * The version line of the index of the standard: `- **Version:** 3 (2026-12-23).` Each generated
 * table shows this version and this date (changing-the-standard.md, "Versions", rule 3).
 */
export function parseStandardVersion(text: string, file: string = STANDARD_INDEX): StandardVersion {
  const match = /^- \*\*Version:\*\* (\d+) \((\d{4}-\d\d-\d\d)\)/m.exec(text);
  if (!match) {
    throw new DataError(file, [
      'The file has no version line of the form "- **Version:** 3 (2026-12-23)".',
    ]);
  }
  return { version: Number(match[1]), date: match[2]! };
}

export interface Sources {
  data: TokenData;
  pairs: Pair[];
  skin: Skin;
  standard: StandardVersion;
}

/** Reads the 3 source files of the repository, and the version line of the standard. */
export function loadSources(root: string = ROOT): Sources {
  const data = parseTokenData(readJson(SOURCES.tokens, root));
  return {
    data,
    pairs: parsePairs(readJson(SOURCES.pairs, root), data),
    skin: parseSkin(readJson(SOURCES.skin, root), data),
    standard: parseStandardVersion(readFileSync(join(root, STANDARD_INDEX), 'utf8')),
  };
}

/** The hex value of each core color and each skin color in one theme. */
export function themeColors(
  data: TokenData,
  palette: Palette,
  theme: Theme,
): Record<string, string> {
  const colors: Record<string, string> = { ...palette };
  for (const token of data.tokens) {
    const value = token[theme];
    if (token.owner === 'c' && token.group === 'color' && value !== undefined) {
      colors[token.name] = value;
    }
  }
  return colors;
}
