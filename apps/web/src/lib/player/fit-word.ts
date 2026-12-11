/**
 * The size of the one large Telugu word (design/OtherTongue-uei.42, builder requirement 1). CSS
 * gives the normal size and keeps the word on one line. A word that is still wider than its box
 * gets smaller. A phrase that would get too small breaks at its spaces. A word never breaks, so a
 * Telugu cluster never breaks.
 */

/** Below this size in px, a phrase takes a second line instead of getting smaller. */
export const WRAP_BELOW_PX = 32;

/** All widths are in px, measured at the font size `size`. */
export interface WordWidths {
  size: number;
  /** The width of the box. */
  box: number;
  /** The width of the whole text on one line. */
  line: number;
  /** The width of the longest part with no space. It equals `line` for one word. */
  longest: number;
}

export function fittedSize({ size, box, line, longest }: WordWidths): {
  size: number;
  wrap: boolean;
} {
  // No layout yet, or the text fits.
  if (box <= 0 || line <= box) return { size, wrap: false };
  // Rounded down to a tenth of a pixel, so that rounding never makes the text too wide.
  const down = (width: number) => Math.floor(((size * box) / width) * 10) / 10;
  const oneLine = down(line);
  if (oneLine >= WRAP_BELOW_PX || longest >= line) return { size: oneLine, wrap: false };
  return { size: Math.min(size, WRAP_BELOW_PX, down(longest)), wrap: true };
}

function fit(element: HTMLElement) {
  const { style } = element;
  style.fontSize = style.whiteSpace = '';
  const size = parseFloat(getComputedStyle(element).fontSize);
  const box = element.clientWidth;
  // In a flex row, `flex-basis` would win over the widths that this measures.
  style.flex = 'none';
  style.width = 'max-content';
  const line = element.offsetWidth;
  style.whiteSpace = 'normal';
  style.width = 'min-content';
  const longest = element.offsetWidth;
  style.width = style.whiteSpace = style.flex = '';
  const fitted = fittedSize({ size, box, line, longest });
  if (fitted.size !== size) style.fontSize = `${fitted.size}px`;
  if (fitted.wrap) style.whiteSpace = 'normal';
}

/** A Svelte action. `text` makes it fit again when the word changes. */
export function fitWord(element: HTMLElement, text: string) {
  let shown = text;
  const again = () => fit(element);
  // It also runs once at the start, and when the box or the text size changes.
  const observer = new ResizeObserver(again);
  observer.observe(element);
  // The Telugu font can arrive after the first layout, and it changes the width. The test DOM of
  // the unit tests has no `document.fonts`.
  document.fonts?.addEventListener('loadingdone', again);
  return {
    update(next: string) {
      if (next === shown) return;
      shown = next;
      again();
    },
    destroy() {
      observer.disconnect();
      document.fonts?.removeEventListener('loadingdone', again);
    },
  };
}
