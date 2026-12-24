// The generated tables of the design standard: the files of docs/design-standard/reference/
// (ADR-0021, section 2.3, item 5). A table shows the token data. It is not a check of the recipe:
// the recipe test is, with expected values that no build writes.
import { SOURCES } from './data.ts';
import type { Group, Skin, StandardVersion, Token, TokenData } from './data.ts';
import { LEAST_RATIO } from './pairs.ts';
import type { Pair, PairResult } from './pairs.ts';
import { RECIPE_VERSION } from './recipe.ts';
import type { Palettes, Theme } from './recipe.ts';

const code = (text: string): string => `\`${text}\``;

export function table(headers: string[], rows: string[][]): string {
  const line = (cells: string[]): string => `| ${cells.join(' | ')} |`;
  return [line(headers), line(headers.map(() => '---')), ...rows.map(line)].join('\n');
}

const NOTE =
  '<!-- Generated file. Do not edit it. Run `npm run tokens:generate` (docs/building.md, "Design token data"). -->';

/** A generated page. It shows the version and the date of the standard, as the index does. */
const page = (title: string, standard: StandardVersion, parts: string[]): string =>
  [
    `# ${title}`,
    NOTE,
    `- **Version of the design standard:** ${standard.version} (${standard.date}). [Change log](../changing-the-standard.md#change-log).`,
    ...parts,
  ]
    .join('\n\n')
    .replace(/\n+$/, '') + '\n';

const OWNER = { c: 'Core', s: 'Skin', f: 'Festival' } as const;
/** The text of a value that the token data does not have: the skin gives it. */
const GIVEN = { c: '', s: 'Skin', f: 'Festival skin' } as const;

const SECTIONS: [group: Group, title: string][] = [
  ['color', 'Color'],
  ['type', 'Type for Latin text'],
  ['script', 'Script type'],
  ['space', 'Space'],
  ['size', 'Size'],
  ['shape', 'Shape'],
  ['elev', 'Elevation'],
  ['layout', 'Layout'],
  ['icon', 'Icons'],
  ['motion', 'Motion'],
  ['ease', 'Easing'],
];

/** The text of the forced-colors cell of a token. */
function forcedCell(token: Token): string {
  if (token.forcedColors !== undefined) return code(token.forcedColors);
  return token.owner === 'f' ? 'Not used: the drawing is hidden' : 'None';
}

function groupTable(group: Group, tokens: Token[]): string {
  const value = (token: Token, text: string | undefined): string =>
    text === undefined ? GIVEN[token.owner] : code(text);
  if (group === 'color') {
    return table(
      ['Token', 'Owner', 'Light', 'Dark', 'Forced colors', 'Use'],
      tokens.map((t) => [
        code(t.name),
        OWNER[t.owner],
        value(t, t.light),
        value(t, t.dark),
        forcedCell(t),
        t.use,
      ]),
    );
  }
  if (group === 'elev') {
    return table(
      ['Token', 'Owner', 'Value', 'Forced colors', 'Use'],
      tokens.map((t) => [code(t.name), OWNER[t.owner], value(t, t.value), forcedCell(t), t.use]),
    );
  }
  return table(
    ['Token', 'Owner', 'Value', 'Use'],
    tokens.map((t) => [code(t.name), OWNER[t.owner], value(t, t.value), t.use]),
  );
}

/** reference/tokens.md: each token of the data, by group. */
export function tokensPage(data: TokenData, skin: Skin, standard: StandardVersion): string {
  const parts = [
    `This file lists each design token. The source is \`${SOURCES.tokens}\`. A value "Skin" or "Festival skin" means that the skin gives the value: see [the skin \`${skin.id}\`](skin-${skin.id}.md).`,
  ];
  for (const [group, title] of SECTIONS) {
    const tokens = data.tokens.filter((token) => token.group === group);
    parts.push(`## ${title}`, groupTable(group, tokens));
    if (group === 'layout') {
      parts.push(
        '### Breakpoints',
        'A breakpoint is not a custom property. A style file writes the value.',
        table(
          ['Breakpoint', 'Value', 'Use'],
          data.breakpoints.map((b) => [code(b.name), code(b.value), b.use]),
        ),
      );
    }
  }
  return page('Token reference: each token', standard, parts);
}

const KIND = { text: 'Text', mark: 'Mark' } as const;
const SOURCE = { mockup: 'Mockup', added: 'Added' } as const;

/** reference/pairs.md: the pair list. */
export function pairsPage(pairs: Pair[], standard: StandardVersion): string {
  return page('Token reference: the pair list', standard, [
    `This file lists each pair that the pair check computes, for each skin and each theme. The source is \`${SOURCES.pairs}\`. The rules are in [Pairs](../color/pairs.md).`,
    table(
      ['No.', 'Text or mark', 'Surface', 'Use', 'Kind', 'Least ratio', 'Source'],
      pairs.map((pair) => [
        String(pair.no),
        code(pair.text),
        code(pair.surface),
        pair.use,
        KIND[pair.kind],
        `${LEAST_RATIO[pair.kind]}:1`,
        SOURCE[pair.source],
      ]),
    ),
  ]);
}

/** A ratio with 2 decimals, as the tables of the standard show it. The check does not round. */
export const ratioText = (value: number): string => `${value.toFixed(2)}:1`;

/** reference/skin-<id>.md: the inputs and the values of one language skin. */
export function skinPage(
  data: TokenData,
  skin: Skin,
  palettes: Palettes,
  results: Record<Theme, PairResult[]>,
  standard: StandardVersion,
): string {
  const own = data.tokens.filter((token) => token.owner === 's');
  const colors = own.filter((token) => token.group === 'color');
  const other = own.filter((token) => token.group !== 'color');
  const { h1, h2, sL, sD } = skin.recipe;
  return page(`Token reference: the skin \`${skin.id}\``, standard, [
    `This file lists each value of the language skin \`${skin.id}\`. The sources are \`${SOURCES.skin}\` and [the palette recipe](../color/recipe.md), version ${RECIPE_VERSION}.`,
    '## Inputs of the recipe',
    table(
      ['Input', 'Value'],
      [
        ['Main hue `h1`', String(h1)],
        ['Second hue `h2`', String(h2)],
        ['Saturation of the main color, light theme `sL`', String(sL)],
        ['Saturation of the main color, dark theme `sD`', String(sD)],
      ],
    ),
    '## Colors',
    'The recipe makes each color from the 4 inputs.',
    table(
      ['Token', 'Light', 'Dark'],
      colors.map((t) => [
        code(t.name),
        code(palettes.light[t.name]!),
        code(palettes.dark[t.name]!),
      ]),
    ),
    '## Script type and layout',
    table(
      ['Token', 'Value'],
      other.map((t) => [code(t.name), code(skin.values[t.name]!)]),
    ),
    '## Ratios',
    'The contrast ratio of each pair of [the pair list](pairs.md) for this skin. A ratio here has 2 decimals. The pair check does not round a ratio before it compares.',
    table(
      ['No.', 'Use', 'Kind', 'Least ratio', 'Light', 'Dark'],
      results.light.map((light, index) => [
        String(light.pair.no),
        light.pair.use,
        KIND[light.pair.kind],
        `${light.least}:1`,
        ratioText(light.ratio),
        ratioText(results.dark[index]!.ratio),
      ]),
    ),
  ]);
}

/** reference/README.md: what the folder is. */
export function indexPage(skin: Skin, standard: StandardVersion): string {
  return page('Token reference', standard, [
    'A build generates each file of this folder from the token data. The token data is the source of each value of the [design standard](../README.md). A file here shows the data. It is not a check of the recipe: the recipe test compares the recipe with expected values that no build writes ([ADR-0021](../../adr/0021-design-token-architecture.md), section 5).',
    table(
      ['File', 'Content', 'Source'],
      [
        [
          '[tokens.md](tokens.md)',
          'Each token: owner, value, forced-colors value, use',
          code(SOURCES.tokens),
        ],
        ['[pairs.md](pairs.md)', 'The pair list', code(SOURCES.pairs)],
        [
          `[skin-${skin.id}.md](skin-${skin.id}.md)`,
          `The skin \`${skin.id}\`: the inputs, each color, the script values, the ratio of each pair`,
          `${code(SOURCES.skin)}, the recipe`,
        ],
      ],
    ),
    '## How to change a value',
    [
      '1. Do not edit a file of this folder.',
      '2. Change the source file. Also change the table of the chapter that has the value ([Where each value is](../README.md#where-each-value-is)). A test fails if the chapter and the source file differ.',
      '3. A change of a value is a change of the standard: it raises the version and adds a line to the change log ([Change the standard](../changing-the-standard.md#versions)).',
      '4. Run `npm run tokens:generate`. Commit the source file, the chapter and the generated files together.',
      '5. CI fails if a file of this folder is not equal to a new run of the generator ([building.md](../../building.md#design-token-data)).',
    ].join('\n'),
  ]);
}
