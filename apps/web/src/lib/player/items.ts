/** What the player shows for one ref. */
import { indexRecords } from '../lesson/refs';
import type { EnglishFields, PlayerRecord } from './types';

export interface ItemView {
  ref: string;
  /** Telugu script. Show it with `lang="te"`. */
  script: string;
  /** The main casual romanization. Show it with `lang="te-Latn"`. */
  romanization: string;
  iso: string;
  /** English meaning. Empty if the record has none. */
  meaning: string;
  akshara: boolean;
}

export interface Items {
  item(ref: string): ItemView;
  /** The text and the items of a note record. */
  note(id: string): { text: string; items: string[] };
}

export function createItems(records: readonly PlayerRecord[]): Items {
  const index = indexRecords(records);
  const meaningOf = (fields: EnglishFields) => fields.gloss_en?.[0] ?? fields.translation_en;
  return {
    item(ref) {
      const found = index.items.get(ref);
      if (!found) throw new Error(`Unknown ref: ${ref}`);
      const { spellings } = found;
      const parent = found.kind === 'form' ? (found.lexeme as EnglishFields) : {};
      return {
        ref,
        script: spellings.script,
        romanization: spellings.romanization_casual[0] ?? spellings.romanization_iso15919,
        iso: spellings.romanization_iso15919,
        meaning: meaningOf(spellings as EnglishFields) ?? meaningOf(parent) ?? '',
        akshara: found.kind !== 'example' && found.lexeme.part_of_speech === 'akshara',
      };
    },
    note(id) {
      const found = index.notes.get(id) as (EnglishFields & { items: string[] }) | undefined;
      if (!found) throw new Error(`Unknown note: ${id}`);
      return { text: found.text_en ?? '', items: found.items };
    },
  };
}
