/**
 * The width at which the table of words of the lesson end becomes a list of blocks
 * (docs/design-standard/components/content.md, "Table of words", rule 1): 22 rem for most tables,
 * and 30 rem for a table with long words. The width is that of the page, as in the mockups.
 *
 * A word of the table has the size `--c-script-size-list` (1.875 rem), and a cluster is about
 * `--s-script-cluster` (1.3) times that size wide: about 2.44 rem. A word never breaks. A page of
 * 22 rem has side paddings of 2 rem and cell paddings of 1.5 rem, and the 2 columns of Latin text
 * need about 11 rem. That leaves 7.5 rem for the word column: 3 clusters.
 */
import { graphemes } from '../telugu';

/** The most clusters of a word that fits the word column on a page of 22 rem. */
export const SHORT_WORD_CLUSTERS = 3;

/** The cluster count of the longest word. A phrase breaks at its spaces, so each part counts alone. */
export function longestWord(scripts: readonly string[]): number {
  const words = scripts.flatMap((script) => script.split(/\s+/u));
  return Math.max(0, ...words.map((word) => graphemes(word).length));
}

/** True for a table that stays a list of blocks up to a page of 30 rem. */
export function hasLongWords(scripts: readonly string[]): boolean {
  return longestWord(scripts) > SHORT_WORD_CLUSTERS;
}
