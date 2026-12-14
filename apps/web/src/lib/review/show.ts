/**
 * Whether the context of a card shows the romanization and the English. The device keeps the
 * choice for the next visit. It is a display choice only: no item and no answer is kept.
 */
export interface Show {
  romanization: boolean;
  english: boolean;
}

export const SHOW_KEY = 'ot-review-show';

export function readShow(): Show {
  try {
    const kept = JSON.parse(localStorage.getItem(SHOW_KEY) ?? '{}') as Partial<Show> | null;
    return { romanization: kept?.romanization !== false, english: kept?.english !== false };
  } catch {
    return { romanization: true, english: true };
  }
}

export function writeShow(show: Show) {
  try {
    localStorage.setItem(SHOW_KEY, JSON.stringify(show));
  } catch {
    // The choice then holds for this card only.
  }
}
