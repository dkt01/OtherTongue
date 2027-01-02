/**
 * The drawings of a festival skin (docs/design-standard/motifs.md, "Slots"; docs/specs/festivals.md
 * section 10). A drawing file is SVG text with one symbol for each slot. The app copies the
 * shapes of a symbol into the page: it uses no inline style and no `data:` image, so the content
 * security policy allows it. A drawing gets its colors from `drawing.css`.
 */
import './drawing.css';

/** The 3 slots of a festival skin. The ID of a symbol in a drawing file is the name of its slot. */
export const SLOTS = ['card', 'badge', 'tile'] as const;
export type Slot = (typeof SLOTS)[number];

const SVG = 'http://www.w3.org/2000/svg';
/** The ID of the symbol of a slot in the page, for the drawings of the festival of the day. */
export const motifId = (slot: Slot) => `f-motif-${slot}`;

/** The symbol of a slot in a drawing file, or null if the file does not have it. */
function symbolOf(file: string, slot: Slot): Element | null {
  const parsed = new DOMParser().parseFromString(file, 'image/svg+xml');
  return [...parsed.getElementsByTagNameNS(SVG, 'symbol')].find((s) => s.id === slot) ?? null;
}

/** Copies the view box and the shapes of a symbol into `target`. False if the file has no such symbol. */
function copy(file: string, slot: Slot, target: Element): boolean {
  const symbol = symbolOf(file, slot);
  if (!symbol) return false;
  target.setAttribute('viewBox', symbol.getAttribute('viewBox') ?? '');
  target.replaceChildren(...[...symbol.childNodes].map((node) => document.importNode(node, true)));
  return true;
}

/**
 * An attachment for an `svg` element: it draws one slot of a drawing file in the element. The
 * culture note draws its own festival this way, on each day of the year.
 */
export const draw = (file: string, slot: Slot) => (svg: SVGSVGElement) => {
  copy(file, slot, svg);
};

/**
 * The 3 symbols of the festival of the day, as one hidden `svg` element. A slot of the page
 * shows its symbol with `<use href="#f-motif-<slot>">`. Null if the file lacks a symbol: a skin
 * with a part of its drawings does not decorate.
 */
export function sprite(file: string): SVGSVGElement | null {
  const holder = document.createElementNS(SVG, 'svg');
  holder.setAttribute('class', 'f-sprite');
  holder.setAttribute('aria-hidden', 'true');
  for (const slot of SLOTS) {
    const symbol = document.createElementNS(SVG, 'symbol');
    symbol.id = motifId(slot);
    if (!copy(file, slot, symbol)) return null;
    holder.append(symbol);
  }
  return holder;
}
