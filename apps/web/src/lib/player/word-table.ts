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

/**
 * True for a cell that scrolls its word sideways. `overflowX` is the computed style: a cell of the
 * table form shows its overflow, so it never scrolls.
 */
export function scrollsSideways(
  overflowX: string,
  scrollWidth: number,
  clientWidth: number,
): boolean {
  return overflowX !== 'visible' && scrollWidth > clientWidth;
}

/**
 * A Svelte action for a word cell. The cell is a tab stop only while it scrolls sideways, so that
 * the keyboard can scroll it in each browser. A cell with a whole word is not a tab stop.
 */
export function tabStopWhenScrolls(cell: HTMLElement) {
  const update = () => {
    const { overflowX } = getComputedStyle(cell);
    if (scrollsSideways(overflowX, cell.scrollWidth, cell.clientWidth)) cell.tabIndex = 0;
    else cell.removeAttribute('tabindex');
  };
  // It also runs once at the start. The cell gets narrower with the page, and taller with the
  // text size.
  const observer = new ResizeObserver(update);
  observer.observe(cell);
  // The Telugu font can arrive after the first layout, and it changes the width of the word. The
  // test DOM of the unit tests has no `document.fonts`.
  document.fonts?.addEventListener('loadingdone', update);
  return {
    destroy() {
      observer.disconnect();
      document.fonts?.removeEventListener('loadingdone', update);
    },
  };
}
