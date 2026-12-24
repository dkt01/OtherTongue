/**
 * The word of the next-lesson card (docs/design-standard/type.md, "The fit rule" and "The wrap
 * rule"). The style sheet gives the size from the count of clusters and the width of the card.
 * The word is text, not a link. So a word that is wider than the card at the smallest size keeps
 * its size, and its box scrolls sideways (the wrap rule, rule 4). The box then takes the focus,
 * so that a keyboard user can scroll it.
 */
import type { Attachment } from 'svelte/attachments';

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
 * is a block that has only the word.
 */
export function fitCardWord(clusters: number): Attachment<HTMLElement> {
  return (word) => {
    word.style.setProperty('--_clusters', String(clusters));
    const again = () => mark(word);
    again();
    // In the next frame: the mark changes the height of the box, and a change inside the observer
    // would make the browser report a loop.
    let frame = 0;
    const observer = new ResizeObserver(() => {
      cancelAnimationFrame(frame);
      frame = requestAnimationFrame(again);
    });
    observer.observe(word);
    // The font of the script can arrive after the first layout, and it changes the width. The
    // test DOM of the unit tests has no `document.fonts`.
    document.fonts?.addEventListener('loadingdone', again);
    return () => {
      observer.disconnect();
      cancelAnimationFrame(frame);
      document.fonts?.removeEventListener('loadingdone', again);
    };
  };
}
