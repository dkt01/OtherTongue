/**
 * The English name of a festival in the notice (docs/design-standard/festivals.md, "The notice",
 * rule 8). A long name can break inside the word in the heading and in the button "Read about …".
 * The first choice is a break point: a soft hyphen (U+00AD). It is not in `name_en` of the record,
 * because the culture note, the list and the page title show that text. So the break points are
 * here, by the ID of the festival. A name with no break point breaks where the line ends.
 *
 * The `linguist` or a reader selects each break point. None is selected yet, so the list of a
 * release is empty. The end-to-end tests have one festival with a break point.
 */
export const SOFT_HYPHEN = '\u00AD';

const BREAKS: Record<string, string> =
  import.meta.env.MODE === 'e2e' ? { 'te-fest-long': `Longfestival${SOFT_HYPHEN}nameday` } : {};

/**
 * The name that the heading and the button show. A break point is used only if the name with no
 * soft hyphen is `name_en`: a name that changed in the pack shows as the pack has it.
 */
export function noticeName(
  festivalId: string,
  nameEn: string,
  breaks: Record<string, string> = BREAKS,
): string {
  const broken = Object.hasOwn(breaks, festivalId) ? breaks[festivalId]! : nameEn;
  return broken.replaceAll(SOFT_HYPHEN, '') === nameEn ? broken : nameEn;
}

/**
 * An attachment for the label of a button whose text can use more than 2 lines
 * (docs/design-standard/components/actions.md, "Button", rule 3). It counts the lines of the
 * label, also when the width of the button or the size of the text changes, and it sets
 * `data-tall` on the button for a label of more than 2 lines. The button then has the corners of
 * a card.
 */
export function tallLabel(button: HTMLElement) {
  const count = () => {
    const range = document.createRange();
    range.selectNodeContents(button);
    // 2 boxes are on one line if their middles are less than half the font size apart.
    const gap = parseFloat(getComputedStyle(button).fontSize) / 2;
    const middles = [...range.getClientRects()]
      .filter((box) => box.width > 0)
      .map((box) => (box.top + box.bottom) / 2)
      .sort((a, b) => a - b);
    let lines = 0;
    let last = -Infinity;
    for (const middle of middles) {
      if (middle - last > gap) {
        lines += 1;
        last = middle;
      }
    }
    button.toggleAttribute('data-tall', lines > 2);
  };
  count();
  if (!('ResizeObserver' in window)) return;
  const seen = new ResizeObserver(count);
  seen.observe(button);
  return () => seen.disconnect();
}
