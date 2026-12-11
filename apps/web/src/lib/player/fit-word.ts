/**
 * The size of the one large Telugu word (design/OtherTongue-uei.42, builder requirement 1). CSS
 * gives the normal size and keeps the word on one line. A word that is still wider than its box
 * gets smaller. A phrase that would get too small breaks at its spaces. A word never breaks, so a
 * Telugu cluster never breaks. No text gets smaller than `MIN_PX`: a word that is too wide at that
 * size stays on one line, and the learner scrolls it sideways inside its box.
 */

/** Below this size in px, a phrase takes a second line instead of getting smaller. */
export const WRAP_BELOW_PX = 32;

/** The smallest size of Telugu text in px (design/OtherTongue-uei.42, "Font"). */
export const MIN_PX = 20;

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
  /** The text is wider than the box also at the smallest size. */
  scroll: boolean;
} {
  // No layout yet, or the text fits.
  if (box <= 0 || line <= box) return { size, wrap: false, scroll: false };
  // Rounded down to a tenth of a pixel, so that rounding never makes the text too wide.
  const down = (width: number) => Math.floor(((size * box) / width) * 10) / 10;
  const oneLine = down(line);
  const wrap = oneLine < WRAP_BELOW_PX && longest < line;
  // The widest part that cannot break: the whole word, or the longest word of a phrase.
  const whole = wrap ? longest : line;
  const wanted = wrap ? Math.min(size, WRAP_BELOW_PX, down(longest)) : oneLine;
  // The minimum never makes a text larger than its normal size.
  const fitted = Math.max(wanted, Math.min(size, MIN_PX));
  return { size: fitted, wrap, scroll: (whole * fitted) / size > box };
}

function fit(element: HTMLElement) {
  const { style } = element;
  style.fontSize = '';
  style.whiteSpace = '';
  style.overflowX = '';
  const size = parseFloat(getComputedStyle(element).fontSize);
  const box = element.clientWidth;
  // In a flex row, `flex-basis` would win over the widths that this measures.
  style.flex = 'none';
  style.width = 'max-content';
  const line = element.offsetWidth;
  style.whiteSpace = 'normal';
  style.width = 'min-content';
  const longest = element.offsetWidth;
  style.width = '';
  style.whiteSpace = '';
  style.flex = '';
  const fitted = fittedSize({ size, box, line, longest });
  if (fitted.size !== size) style.fontSize = `${fitted.size}px`;
  if (fitted.wrap) style.whiteSpace = 'normal';
  if (fitted.scroll) style.overflowX = 'auto';
}

/** A Svelte action. The word of an element never changes: each caller makes a new element. */
export function fitWord(element: HTMLElement) {
  const again = () => fit(element);
  // It also runs once at the start. It watches the parent, because `fit` changes the size of the
  // word. The parent gets wider or narrower with the window, and taller with the text size. `fit`
  // can change the height of the parent, so it runs in the next frame: a change inside the
  // observer would make the browser report a loop.
  let frame = 0;
  const observer = new ResizeObserver(() => {
    cancelAnimationFrame(frame);
    frame = requestAnimationFrame(again);
  });
  observer.observe(element.parentElement ?? element);
  // The Telugu font can arrive after the first layout, and it changes the width. The test DOM of
  // the unit tests has no `document.fonts`.
  document.fonts?.addEventListener('loadingdone', again);
  return {
    destroy() {
      observer.disconnect();
      cancelAnimationFrame(frame);
      document.fonts?.removeEventListener('loadingdone', again);
    },
  };
}
