/**
 * The place of the word list in a history entry (spec dictionary.md section 16.5): one row, and
 * the distance from the top of the visible part of the scroll box to the top of that row. A number
 * of px from the top of the page is not sufficient, because a letter part out of view has an
 * estimated height. The list writes the place, each time the scroll memory of the page shell
 * (`../layout/scroll-memory.ts`) saved the position of the page. The scroll memory also asks for
 * the position of the place and moves the page: the list does not.
 *
 * This file is in the word list chunk. Only `WordList.svelte` imports it.
 */
import type { LetterGroup } from './word-list';

/** The field of `history.state` that holds the place. It is not in the URL, and it does not sync. */
export const PLACE_KEY = 'otListPlace';

export interface Place {
  /** The lexeme ID of the row. */
  id: string;
  /** From the top of the visible part of the scroll box to the top of the row, in px. */
  top: number;
}

export function readPlace(state: unknown): Place | undefined {
  const place = (state as { [PLACE_KEY]?: Partial<Place> } | null)?.[PLACE_KEY];
  return typeof place?.id === 'string' && Number.isFinite(place.top)
    ? { id: place.id, top: place.top! }
    : undefined;
}

/** Writes the place to the current history entry, or removes it. The other fields stay. */
export function writePlace(place?: Place): void {
  const old = readPlace(history.state);
  if (old?.id === place?.id && old?.top === place?.top) return;
  const state = { ...(history.state as Record<string, unknown> | null) };
  if (place) state[PLACE_KEY] = place;
  else delete state[PLACE_KEY];
  try {
    history.replaceState(state, '');
  } catch {
    // WebKit limits the number of calls in a period. The list writes the place again when the
    // scroll memory saves the next position.
  }
}

/**
 * Where a word is in the list: its letter part, and the number of rows of that part up to the
 * word, with `after` rows after it. These are the rows of one task (spec section 16.3, rule 4).
 */
export function findWord(
  groups: LetterGroup<{ id: string }>[],
  id: string,
  after: number,
): [part: number, rows: number] | undefined {
  for (const [part, { words }] of groups.entries()) {
    const at = words.findIndex(({ word }) => word.id === id);
    if (at >= 0) return [part, at + 1 + after];
  }
  return undefined;
}

const ROW = 'a.result';

export const rowOf = (list: Element, id: string) =>
  list.querySelector<HTMLElement>(`[data-focus="row-${CSS.escape(id)}"]`);

/**
 * The part of the page that scrolls while the bars are pinned. Else the document scrolls. A list
 * with no page shell has no such part.
 */
const boxOf = (list: Element) => list.closest('main');

/** The top of the visible part of the scroll box, in the window. */
export const edgeOf = (list: Element) => Math.max(0, boxOf(list)?.getBoundingClientRect().top ?? 0);

/** The place of a row where it is now. */
export const placeOf = (list: Element, row: HTMLElement): Place => ({
  id: row.dataset.focus!.slice(4),
  top: Math.round(row.getBoundingClientRect().top - edgeOf(list)),
});

/**
 * The place that the list shows now: the first row that is fully in view. A pinned letter heading
 * does not count as view: a row has a scroll margin of the height of that heading
 * (dictionary.css), so the row also has the room that a focus needs. `old` stays if its row did
 * not move: then a return to a place does not change the place. Nothing, if the list is at its
 * start.
 */
export function placeNow(list: HTMLElement, old?: Place): Place | undefined {
  const kept = old && rowOf(list, old.id);
  if (kept && Math.abs(placeOf(list, kept).top - old.top) <= 1) return old;
  const edge = edgeOf(list);
  const parts = [...list.querySelectorAll('.letter-part')];
  for (const part of parts) {
    // Not the rows of a part above the view: the browser gave them no layout.
    if (part.getBoundingClientRect().bottom <= edge) continue;
    for (const row of part.querySelectorAll<HTMLElement>(ROW)) {
      const top = row.getBoundingClientRect().top - edge;
      if (top < 0 || top < (parseFloat(getComputedStyle(row).scrollMarginTop) || 0)) continue;
      // The first row of the list: a return shows the page from the saved position in px.
      return row === parts[0]!.querySelector(ROW) ? undefined : placeOf(list, row);
    }
  }
  // The list is above the view. Its last row is the place, at a distance above the view.
  const last = [...list.querySelectorAll<HTMLElement>(ROW)].at(-1);
  return last && placeOf(list, last);
}

/**
 * The position of the page that puts the row of the place at its distance, in px. It is the sum of
 * the scroll positions of the box and of the document, as in the scroll memory. 0, if the word is
 * not in the list any more: the list then shows from its first letter.
 *
 * The visible part can be lower than it was when the list wrote the place: the learner turned the
 * phone or made the window smaller. The whole row must be in view, so the distance is at most the
 * height of the visible part less the height of the row.
 */
export function positionOf(list: Element, place: Place): number {
  const row = rowOf(list, place.id);
  if (!row) return 0;
  const { top, height } = row.getBoundingClientRect();
  const edge = edgeOf(list);
  const end = Math.min(innerHeight, boxOf(list)?.getBoundingClientRect().bottom ?? innerHeight);
  const distance = Math.min(place.top, Math.max(0, end - edge - height));
  return Math.max(0, scrolled(list) + top - edge - distance);
}

/**
 * The position of the page after a change between 1 and 2 columns (spec section 16.5, rule 7.11).
 * The rows have new heights, so the position in px shows another part of the list.
 * - With a place, its row stays at its distance. The pinned heading can be higher on the new
 *   layout, so the row also gets the room of its scroll margin.
 * - With no place, the list is at its start. The page keeps its position, and it scrolls down only
 *   if the first row is then below the view.
 */
export function positionAfterLayout(list: Element, place?: Place): number | undefined {
  const row = place ? rowOf(list, place.id) : list.querySelector<HTMLElement>(ROW);
  if (!row) return undefined;
  const id = row.dataset.focus!.slice(4);
  if (!place) return Math.max(scrolled(list), Math.ceil(positionOf(list, { id, top: Infinity })));
  const room = parseFloat(getComputedStyle(row).scrollMarginTop) || 0;
  return positionOf(list, { id, top: place.top < 0 ? place.top : Math.max(place.top, room) });
}

/** The position of the page now, in px. */
const scrolled = (list: Element) =>
  (boxOf(list)?.scrollTop ?? 0) + document.documentElement.scrollTop;
