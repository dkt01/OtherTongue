/**
 * The festivals and the culture notes of the installed pack (docs/specs/festivals.md section 5).
 * They come from the rows of the dictionary, so they come through the pack read layer only
 * (section 8, rule 6).
 */
import type { Dictionary } from '../dictionary/data';
import type { DateRow } from '../festival/day';

/** A festival row of the pack. The pack build makes `decoration` and `state`. */
export interface Festival {
  id: string;
  name_en: string;
  /** The ID of the lexeme that is the name. */
  name: string;
  skin?: string;
  list_order?: number;
  decoration: boolean;
  state: string;
  summary_en: string;
  when_en: string;
  /** The ID of the note record. */
  culture_note: string;
  /** Example IDs, in order. */
  greetings: string[];
  notice_en?: string;
  look_en?: string;
  dates: DateRow[];
}

/** A note record of the pack. A culture note has 1 to 3 paragraphs in `text_en`. */
export interface Note {
  id: string;
  text_en: string;
  /** Lexeme IDs: the words for the festival, in order. */
  items: string[];
}

export interface Culture {
  /** Each festival whose note the read layer returns, by ID. */
  festivals: Map<string, Festival>;
  /** The note of each of these festivals, by the ID of the festival. */
  notes: Map<string, Note>;
}

type Typed<T> = T & { type?: string };

const built = new WeakMap<Dictionary, Culture>();

/** The festivals of a dictionary. A festival with no note is absent: its page has no text. */
export function cultureOf(dictionary: Dictionary): Culture {
  let culture = built.get(dictionary);
  if (!culture) {
    const rows = dictionary.rows as Typed<Festival | Note>[];
    const noteRows = new Map(
      rows.filter((row) => row.type === 'note').map((row) => [row.id, row as Note]),
    );
    culture = { festivals: new Map(), notes: new Map() };
    for (const row of rows) {
      if (row.type !== 'festival') continue;
      const festival = row as Festival;
      const note = noteRows.get(festival.culture_note);
      if (!note) continue;
      culture.festivals.set(festival.id, festival);
      culture.notes.set(festival.id, note);
    }
    built.set(dictionary, culture);
  }
  return culture;
}
