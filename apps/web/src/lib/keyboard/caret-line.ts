/**
 * The caret line of a text area (keyboard spec section 5.3, rule 3). A field that is taller than
 * the space above the panel cannot show in full, so the line with the caret must show. The browser
 * gives no position for a caret: a hidden copy of the text area measures it.
 */

/** A line, from the top of the padding box of the text area, with no scroll. */
export interface Line {
  top: number;
  height: number;
}

/** The styles that decide where the lines of a text area break, and how high they are. */
const COPIED = [
  'direction',
  'font-family',
  'font-size',
  'font-style',
  'font-variant',
  'font-weight',
  'letter-spacing',
  'line-height',
  'overflow-wrap',
  'padding',
  'tab-size',
  'text-indent',
  'text-transform',
  'white-space',
  'word-break',
  'word-spacing',
];

export function measureCaretLine(area: HTMLTextAreaElement): Line {
  const style = getComputedStyle(area);
  const mirror = document.createElement('div');
  for (const name of COPIED) mirror.style.setProperty(name, style.getPropertyValue(name));
  Object.assign(mirror.style, {
    position: 'absolute',
    top: '0',
    left: '-9999px',
    visibility: 'hidden',
    boxSizing: 'border-box',
    width: `${area.clientWidth}px`,
  });
  mirror.lang = area.lang;
  const caret = area.selectionEnd;
  const marker = document.createElement('span');
  // A zero width space gives the marker the height of a line, also at the end of the text. The
  // text after the caret stays, so that a word that the caret splits wraps as in the text area.
  marker.textContent = '\u200b';
  mirror.append(area.value.slice(0, caret), marker, area.value.slice(caret));
  document.body.append(mirror);
  // The marker is as high as the font. A line with a set height has half the rest above it.
  const height = parseFloat(style.lineHeight) || marker.offsetHeight;
  const top = marker.offsetTop - (height - marker.offsetHeight) / 2;
  mirror.remove();
  return { top, height };
}

/**
 * How far to scroll down so that the range `top` to `bottom` is inside `0` to `space`. Negative
 * scrolls up, 0 does nothing. A range that is higher than the space shows from its top.
 */
export function scrollToShow(top: number, bottom: number, space: number): number {
  if (top < 0) return top;
  return Math.max(0, Math.min(bottom - space, top));
}

/** Scrolls the text area, then the page, so that the caret line shows above `panelTop`. */
export function showCaretLine(area: HTMLTextAreaElement, panelTop: number): void {
  const line = measureCaretLine(area);
  area.scrollTop += scrollToShow(
    line.top - area.scrollTop,
    line.top + line.height - area.scrollTop,
    area.clientHeight,
  );
  const top = area.getBoundingClientRect().top + area.clientTop + line.top - area.scrollTop;
  const by = scrollToShow(top, top + line.height, panelTop);
  if (by !== 0) window.scrollBy({ top: by, behavior: 'instant' });
}
