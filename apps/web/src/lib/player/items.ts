/** What the player shows for one ref. */
import { entryId } from '../lesson/answers';
import { indexRecords, type Item } from '../lesson/refs';
import type { Clip } from '../packs/clip';
import { disambiguator, type KinRule } from './disambiguator';
import type { EnglishFields, PackFields, PlayerRecord } from './types';

/**
 * The kind of an item, for a text that names it (docs/design-standard/words.md, "Texts of the
 * review line and the table of words", rule 1).
 */
export type ItemKind = 'word' | 'letter' | 'phrase' | 'example';

/**
 * The record gives the kind: the ID of a phrase has no mark of its kind (ADR-0008, "Item ID
 * rule"). A form has the kind of its lexeme.
 */
function kindOf(found: Item): ItemKind {
  if (found.kind === 'example') return 'example';
  const part = found.lexeme.part_of_speech;
  return part === 'akshara' ? 'letter' : part === 'phrase' ? 'phrase' : 'word';
}

export interface ItemView {
  ref: string;
  kind: ItemKind;
  /** Telugu script. Show it with `lang="te"`. */
  script: string;
  /** The main casual romanization. Show it with `lang="te-Latn"`. */
  romanization: string;
  /** The other listed romanizations. A typed answer can use each of them. */
  otherRomanizations: string[];
  iso: string;
  /** English meaning. Empty if the record has none. */
  meaning: string;
  /** True when the kind is `letter`. */
  akshara: boolean;
  /** The register and kin path, beside an English prompt. Can be empty. */
  about: string;
  /** The clip of the installed pack. With no clip, only the device voice can say the item. */
  clip?: Clip;
}

export interface Items {
  item(ref: string): ItemView;
  /** The text and the items of a note record. */
  note(id: string): { text: string; items: string[] };
}

export function createItems(
  records: readonly PlayerRecord[],
  kinRules: readonly KinRule[] = [],
): Items {
  const index = indexRecords(records);
  const meaningOf = (fields: EnglishFields) => fields.gloss_en?.[0] ?? fields.translation_en;
  return {
    item(ref) {
      const found = index.items.get(ref);
      if (!found) throw new Error(`Unknown ref: ${ref}`);
      const { spellings } = found;
      const parent = found.kind === 'form' ? (found.lexeme as EnglishFields) : {};
      const register = (spellings as EnglishFields).register ?? parent.register;
      const kind = kindOf(found);
      return {
        ref,
        kind,
        script: spellings.script,
        romanization: spellings.romanization_casual[0] ?? spellings.romanization_iso15919,
        otherRomanizations: spellings.romanization_casual.slice(1),
        iso: spellings.romanization_iso15919,
        meaning: meaningOf(spellings as EnglishFields) ?? meaningOf(parent) ?? '',
        akshara: kind === 'letter',
        about: disambiguator(entryId(found), register, kinRules),
        clip: (spellings as PackFields).clip,
      };
    },
    note(id) {
      const found = index.notes.get(id) as (EnglishFields & { items: string[] }) | undefined;
      if (!found) throw new Error(`Unknown note: ${id}`);
      return { text: found.text_en ?? '', items: found.items };
    },
  };
}
