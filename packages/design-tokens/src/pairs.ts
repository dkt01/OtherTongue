// The pair check (docs/design-standard/color/pairs.md; ADR-0021, section 5). A pair is 2 color
// tokens that are in view together: a text or a mark, and the surface that it is on.
import { hasAlpha, ratio } from './color.ts';

export type PairKind = 'text' | 'mark';

export interface Pair {
  /** The number of the pair in the list of the standard. An old pair keeps its number. */
  no: number;
  /** The token of the text or the mark. */
  text: string;
  /** The token of the surface. */
  surface: string;
  kind: PairKind;
  /** `mockup`: a pair of the mockups. `added`: a pair that the standard added. */
  source: 'mockup' | 'added';
  use: string;
}

/** The least contrast ratio of each kind of pair. */
export const LEAST_RATIO: Record<PairKind, number> = { text: 4.5, mark: 3 };

export interface PairResult {
  pair: Pair;
  ratio: number;
  least: number;
  /** The ratio is not rounded before this comparison. */
  pass: boolean;
}

/**
 * The ratio of each pair. `colors` gives the hex value of each color token in one skin and one
 * theme. It throws if a token of a pair has no value, or has an alpha value.
 */
export function pairResults(
  pairs: readonly Pair[],
  colors: Readonly<Record<string, string>>,
): PairResult[] {
  const color = (pair: Pair, token: string): string => {
    const value = colors[token];
    if (value === undefined) throw new Error(`Pair ${pair.no}: ${token} has no value.`);
    if (hasAlpha(value)) {
      throw new Error(`Pair ${pair.no}: ${token} has an alpha value, so it has no contrast ratio.`);
    }
    return value;
  };
  return pairs.map((pair) => {
    const value = ratio(color(pair, pair.text), color(pair, pair.surface));
    const least = LEAST_RATIO[pair.kind];
    return { pair, ratio: value, least, pass: value >= least };
  });
}

/** One line for each pair that is below its least ratio. An empty list: each pair passes. */
export function pairProblems(
  pairs: readonly Pair[],
  colors: Readonly<Record<string, string>>,
): string[] {
  return pairResults(pairs, colors)
    .filter((result) => !result.pass)
    .map(
      ({ pair, ratio: value, least }) =>
        `Pair ${pair.no} (${pair.use}): ${pair.text} (${colors[pair.text]}) on ${pair.surface} (${colors[pair.surface]}) has ${value.toFixed(3)}:1. The least ratio of a ${pair.kind} is ${least}:1.`,
    );
}
