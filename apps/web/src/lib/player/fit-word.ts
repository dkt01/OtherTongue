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

/** The most times that `sizeInside` measures the text. */
const MEASURE_ROUNDS = 5;

/**
 * The size at which the text is really inside the box. `fittedSize` gives `start`: it takes the
 * width of a text as its font size times a constant. That is not exact where each glyph has a
 * whole number of px, as in Chromium on Linux: the text can then be some px wider than the box.
 * So this measures the text at the new size, and makes it smaller until it fits.
 *
 * `widthAt` gives the width in px of the part that cannot break, at a font size. `least` is the
 * smallest size. `scroll` is true if the text is wider than the box also at the last size.
 */
export function sizeInside(
  start: number,
  box: number,
  least: number,
  widthAt: (size: number) => number,
): { size: number; scroll: boolean } {
  let size = start;
  for (let round = 1; ; round += 1) {
    const width = widthAt(size);
    if (width <= box) return { size, scroll: false };
    if (size <= least || round === MEASURE_ROUNDS) return { size, scroll: true };
    // In tenths of a pixel, as `fittedSize` does. Each round goes down by one tenth or more.
    const tenths = Math.min(Math.round(size * 10) - 1, Math.floor(((size * box) / width) * 10));
    size = Math.max(least, tenths / 10);
  }
}

function fit(element: HTMLElement) {
  const { style } = element;
  style.fontSize = '';
  style.whiteSpace = '';
  style.overflowX = '';
  const size = parseFloat(getComputedStyle(element).fontSize);
  const box = element.clientWidth;
  /** The width of the text on one line. With `wrap`, the width of its longest part. */
  const widthOf = (wrap: boolean): number => {
    // In a flex row, `flex-basis` would win over the widths that this measures.
    style.flex = 'none';
    style.whiteSpace = wrap ? 'normal' : '';
    style.width = wrap ? 'min-content' : 'max-content';
    const width = element.offsetWidth;
    style.width = '';
    style.whiteSpace = '';
    style.flex = '';
    return width;
  };
  const fitted = fittedSize({ size, box, line: widthOf(false), longest: widthOf(true) });
  let inside = { size: fitted.size, scroll: fitted.scroll };
  // The widths above are of the normal size. A smaller size is an estimate, so measure it.
  if (fitted.size !== size && !fitted.scroll) {
    inside = sizeInside(fitted.size, box, Math.min(size, MIN_PX), (now) => {
      style.fontSize = `${now}px`;
      return widthOf(fitted.wrap);
    });
  }
  style.fontSize = inside.size === size ? '' : `${inside.size}px`;
  if (fitted.wrap) style.whiteSpace = 'normal';
  if (inside.scroll) style.overflowX = 'auto';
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
