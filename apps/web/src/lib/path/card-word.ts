/**
 * The word of the next-lesson card (docs/design-standard/type.md, "The fit rule" and "The wrap
 * rule"). The style sheet gives the size from the count of clusters and the width of the card.
 * The word is text, not a link. So a word that is wider than the card at the smallest size keeps
 * its size, and its box scrolls sideways (the wrap rule, rule 4). The box then takes the focus,
 * so that a keyboard user can scroll it.
 */
import { fitWord } from './word-fit';

/** The word needs more width than its box has. A part of a pixel is a rounding error. */
export const scrolls = ({ box, wide }: { box: number; wide: number }) => box > 0 && wide > box + 1;

function mark(word: HTMLElement) {
  if (scrolls({ box: word.clientWidth, wide: word.scrollWidth })) {
    word.tabIndex = 0;
    word.dataset.scrolls = '';
  } else {
    word.removeAttribute('tabindex');
    delete word.dataset.scrolls;
  }
}

/**
 * Gives the count of clusters to the style sheet, and marks a word that is too wide. The element
 * is a block that has only the word. The wiring is `fitWord` of word-fit.ts.
 */
export const fitCardWord = (clusters: number) => fitWord(clusters, mark);
