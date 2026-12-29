/** The logic of the answer choices of a pick step (design option C, screens 6, 7 and 16). */
import type { Facet } from '../lesson/types';
import type { ItemView } from './items';

/** The text of one facet of an item, and the language of that text. Audio has no text. */
export function facetText(item: ItemView, facet: Exclude<Facet, 'audio'>) {
  if (facet === 'script') return { text: item.script, lang: 'te' };
  if (facet === 'romanization') return { text: item.romanization, lang: 'te-Latn' };
  return { text: item.meaning, lang: undefined };
}

/** The start of the name of the answer group, before the question. */
export const GROUP_NAME: Record<Facet, string> = {
  gloss: 'Meaning of',
  script: 'Word for',
  romanization: 'Romanization of',
  audio: 'Sound of',
};

/**
 * The index of the choice that a number key picks, or -1. The caller listens on the answer group
 * only, so the key does nothing elsewhere on the page (WCAG 2.1.4).
 */
export function choiceForKey(
  event: Pick<KeyboardEvent, 'key' | 'ctrlKey' | 'altKey' | 'metaKey'>,
  count: number,
): number {
  if (event.ctrlKey || event.altKey || event.metaKey || !/^[1-9]$/.test(event.key)) return -1;
  const index = Number(event.key) - 1;
  return index < count ? index : -1;
}

/**
 * True for a press of Enter that does the same as "Check" (docs/design-standard, chapter 7, "Quiz
 * choice", rule 8). `onChoice` is true when the key is pressed on the radio button of a choice. On
 * the play button of an audio choice, Enter plays the sound. A held key does not check, and Enter
 * with a modifier key belongs to the browser or to a screen reader.
 */
export function checksChoice(
  event: Pick<KeyboardEvent, 'key' | 'repeat' | 'ctrlKey' | 'altKey' | 'metaKey' | 'shiftKey'>,
  onChoice: boolean,
): boolean {
  if (!onChoice || event.key !== 'Enter' || event.repeat) return false;
  return !(event.ctrlKey || event.altKey || event.metaKey || event.shiftKey);
}

/** How a choice shows after the step has a result. */
export interface ChoiceMark {
  tone: 'ok' | 'bad' | '';
  labels: string[];
}

export function choiceMark(ref: string, target: string, chosen: string | null): ChoiceMark {
  const labels: string[] = [];
  if (ref === chosen) labels.push('Your answer');
  if (ref === target) labels.push('Correct answer');
  return { tone: ref === target ? 'ok' : ref === chosen ? 'bad' : '', labels };
}
