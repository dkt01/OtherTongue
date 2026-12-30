// The text of the 2 token files of the web app (ADR-0021, sections 2 and 3):
//   apps/web/src/tokens/core.css       each `--c-*` token
//   apps/web/src/tokens/skin-<id>.css  each `--s-*` token of one language skin
// No file declares an `--f-*` token yet. The text is not formatted: files.ts gives it to Prettier.
import { isHexColor } from './color.ts';
import { SOURCES } from './data.ts';
import type { Skin, Token, TokenData } from './data.ts';
import type { Palettes } from './recipe.ts';

type Declaration = [name: string, value: string];

/** Prettier writes a hex color in lower case. Each other value stays as it is. */
const cssValue = (value: string): string => (isHexColor(value) ? value.toLowerCase() : value);

function rule(selector: string, declarations: Declaration[]): string {
  const lines = declarations.map(([name, value]) => `  ${name}: ${cssValue(value)};`);
  return `${selector} {\n${lines.join('\n')}\n}\n`;
}

const media = (query: string, body: string): string =>
  `@media ${query} {\n${body.replace(/^(?=.)/gm, '  ')}}\n`;

const header = (lines: string[]): string =>
  `/*\n${lines.map((l) => (l === '' ? ' *' : ` * ${l}`)).join('\n')}\n */\n`;

const GENERATED = [
  'Generated file. Do not edit it: `npm run tokens:generate` writes it again',
  '(docs/building.md, "Design token data").',
];

const DARK_NOTE = [
  'The dark values, twice: for a device that is dark, unless the learner chose "Light" in',
  'Settings, and for the choice "Dark" (public/theme.js sets `data-theme`).',
];

/**
 * The selector of a forced-colors block repeats `:root`. Thus it is as specific as each theme
 * selector of its file, and it wins because its block is the last one (ADR-0021, section 2.4).
 */
const FORCED_NOTE = [
  'Forced colors: the last block. Its selector is as specific as each theme selector above,',
  'so it wins against them.',
];

const forced = (tokens: Token[]): Declaration[] =>
  tokens.flatMap((token) =>
    token.forcedColors === undefined ? [] : [[token.name, token.forcedColors] as Declaration],
  );

/** core.css: each core token, the dark value of each core color, and the forced-colors values. */
export function coreCss(data: TokenData): string {
  const core = data.tokens.filter((token) => token.owner === 'c');
  const colors = core.filter((token) => token.group === 'color');
  const light = core.map((token): Declaration => [
    token.name,
    token.group === 'color' ? token.light! : token.value!,
  ]);
  const dark = colors.map((token): Declaration => [token.name, token.dark!]);
  return [
    header([
      'The core tokens: each `--c-*` token of the design standard. Only this file sets a `--c-*`',
      'token, and it sets no other token.',
      '',
      ...GENERATED,
      `Source: ${SOURCES.tokens}.`,
    ]) + rule(':root', light),
    header(DARK_NOTE) +
      media('(prefers-color-scheme: dark)', rule(`:root:not([data-theme='light'])`, dark)),
    rule(`:root[data-theme='dark']`, dark),
    header(FORCED_NOTE) + media('(forced-colors: active)', rule(':root:root', forced(core))),
  ].join('\n');
}

/** skin-<id>.css: each skin token of one language skin. `palettes` is the recipe output. */
export function skinCss(data: TokenData, skin: Skin, palettes: Palettes): string {
  const own = data.tokens.filter((token) => token.owner === 's');
  const colors = own.filter((token) => token.group === 'color');
  const script = own.filter((token) => token.group === 'script');
  const other = own.filter((token) => token.group !== 'color' && token.group !== 'script');
  const root = `:root[data-skin='${skin.id}']`;
  const palette = (theme: 'light' | 'dark'): Declaration[] =>
    colors.map((token): Declaration => [token.name, palettes[theme][token.name]!]);
  const given = (tokens: Token[]): Declaration[] =>
    tokens.map((token): Declaration => [token.name, skin.values[token.name]!]);
  return [
    header([
      `The tokens of the language skin "${skin.id}": each \`--s-*\` token of the design standard. Only`,
      'this file sets them for this skin, and it sets no other token.',
      '',
      ...GENERATED,
      `Sources: ${SOURCES.skin} and the palette recipe`,
      '(packages/design-tokens/src/recipe.ts).',
    ]) + rule(root, [...palette('light'), ...given(other)]),
    header([
      `The script values. \`:lang(${skin.lang})\` gives them to text of the language on a page of any`,
      'language. The root selector gives them to an element with no `lang` that reads them.',
    ]) + rule(`${root},\n:lang(${skin.lang})`, given(script)),
    header(DARK_NOTE) +
      media(
        '(prefers-color-scheme: dark)',
        rule(`${root}:not([data-theme='light'])`, palette('dark')),
      ),
    rule(`${root}[data-theme='dark']`, palette('dark')),
    header(FORCED_NOTE) + media('(forced-colors: active)', rule(`:root${root}`, forced(own))),
  ].join('\n');
}
