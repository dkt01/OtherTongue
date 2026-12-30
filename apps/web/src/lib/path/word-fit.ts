/**
 * The size of the word of a tile (docs/design-standard/type.md, "The fit rule" and "The wrap
 * rule"). The style sheet gives the size from the count of clusters and the width of the tile. A
 * tile is a link, so its word cannot scroll sideways: a keyboard user could not scroll it. Thus a
 * word that is still wider than the tile gets smaller until it fits, also below
 * `--s-script-size-min` (decision L6 of the standard).
 *
 * The word is never smaller than at 100% text: each size here comes from the width of the tile,
 * and that width is not smaller at 200% text. The side paddings of the tile do not grow with the
 * text.
 */
import type { Attachment } from 'svelte/attachments';
import { graphemes } from '../telugu';

/**
 * The count of clusters of the longest word of a text. A cluster is a user-perceived character,
 * not a code point: a conjunct is one cluster. A line breaks only between words.
 */
export function longestWordClusters(text: string): number {
  return Math.max(1, ...text.split(/\s+/u).map((word) => graphemes(word).length));
}

/**
 * The size in px at which a word fits its box. `size` is the size now, `box` the width of the box
 * and `wide` the width that the text needs at `size`. Undefined: the word fits, or the page has no
 * layout yet.
 */
export function shrunkSize({
  size,
  box,
  wide,
}: {
  size: number;
  box: number;
  wide: number;
}): number | undefined {
  if (!(box > 0) || !(size > 0) || wide <= box) return undefined;
  // Rounded down to a tenth of a pixel, so that rounding never makes the word too wide.
  return Math.floor(((size * box) / wide) * 10) / 10;
}

/** A change of size does not change the width in exact proportion, so one pass can be too few. */
const PASSES = 3;

function fit(word: HTMLElement) {
  word.style.removeProperty('--_cap');
  for (let pass = 0; pass < PASSES; pass += 1) {
    const cap = shrunkSize({
      size: parseFloat(getComputedStyle(word).fontSize),
      box: word.clientWidth,
      wide: word.scrollWidth,
    });
    if (cap === undefined) return;
    word.style.setProperty('--_cap', `${cap}px`);
  }
}

/**
 * The wiring of the fit rule, for the tile and for the next-lesson card (card-word.ts). It gives
 * the count of clusters to the style sheet. It runs `fit` now, after each change of the size of
 * the box, and when a font arrives. The element is a block that has only the word. `inParent`:
 * the box is the parent of the word.
 */
export function fitWord(
  clusters: number,
  fit: (word: HTMLElement) => void,
  inParent = false,
): Attachment<HTMLElement> {
  return (word) => {
    word.style.setProperty('--_clusters', String(clusters));
    const again = () => fit(word);
    again();
    // The box gets wider or narrower with the window, and taller with the text size. `fit` can
    // change the height of the box, so it runs in the next frame: a change inside the observer
    // would make the browser report a loop.
    let frame = 0;
    const observer = new ResizeObserver(() => {
      cancelAnimationFrame(frame);
      frame = requestAnimationFrame(again);
    });
    observer.observe((inParent && word.parentElement) || word);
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

/**
 * Gives the count of clusters to the style sheet, and makes a word that is too wide smaller. The
 * element is a block that has only the word, and its width is the width of the box.
 */
export const fitTileWord = (clusters: number) => fitWord(clusters, fit, true);
