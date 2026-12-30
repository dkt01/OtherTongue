/** What the dictionary screens show, as plain functions. */
import { CULTURE_PATH, DICTIONARY_PATH } from '../path/routes';
import type { Word } from './data';
import type { Hit, SearchResult } from './search';

/** The list renders this many rows, then this many more at each step (spec section 7). */
export const PAGE_SIZE = 50;

export const NO_PACK = 'The dictionary needs a first download.';
export const LOADING = 'Loading the dictionary…';

const MESSAGES = {
  empty: '',
  digits: 'Type the number as a word, for example "thirty".',
  'other-script': 'Use Telugu or Latin letters.',
  mixed: 'Use Telugu or Latin letters, not both.',
};

/** What the filter of section 8 knows about the list. */
export interface FilterState {
  onlyLearned: boolean;
  /** The learner has learned one word or more of the dictionary. */
  hasLearned: boolean;
}

/** "1 word", "2 more words". */
export const words = (count: number, kind = '') =>
  `${count} ${kind}${count === 1 ? 'word' : 'words'}`;

/** The text of the status region (spec section 5.1 and section 8, rules 5 and 6). */
export function statusText(
  result: SearchResult,
  shown: number,
  filter: FilterState = { onlyLearned: false, hasLearned: true },
): string {
  if (result.kind !== 'hits') return MESSAGES[result.kind];
  const total = result.hits.length;
  const other = filter.onlyLearned ? result.otherCount : 0;
  if (total === 0 && other === 0) {
    return 'No words found. Check the spelling, or try the English word.';
  }
  if (!filter.hasLearned && filter.onlyLearned) {
    return `You have not learned words yet. ${words(other)} ${other === 1 ? 'matches' : 'match'}.`;
  }
  let text = total === 0 ? 'No learned words found.' : `${words(total)}.`;
  if (total > PAGE_SIZE) text += ` ${Math.min(shown, total)} shown.`;
  if (other > 0) {
    const verb = other === 1 ? 'matches' : 'match';
    text += ` ${words(other, total > 0 ? 'more ' : '')} ${verb} that you have not learned.`;
  }
  return text;
}

const FORM_KINDS: Record<string, string> = {
  plural: 'the plural',
  vocative: 'the form to call the person',
  oblique: 'the form before a noun or an ending',
  short: 'the short form',
};

export interface Row {
  id: string;
  script: string;
  romanization: string;
  gloss: string;
  unverified: boolean;
  /** The learner has learned the word. Only a list with the filter off shows it. */
  learned?: true;
  /** An English meaning that is not the main one (H17). */
  meaning?: string;
  /** A matched form that is not the headword. */
  form?: { label: string; script: string; romanization: string };
}

/** The row of a word with no match: a row of the word list. */
export function wordRow(word: Word, learned = false): Row {
  return {
    id: word.id,
    script: word.script,
    romanization: word.romanization_casual[0] ?? '',
    gloss: word.gloss_en?.[0] ?? '',
    unverified: word.verification === 'agent-checked',
    ...(learned ? { learned: true as const } : {}),
  };
}

/** A row never shows a `search_spellings` item: it shows stored forms only. */
export function row(word: Word, hit: Hit): Row {
  const { field, text, formId } = hit.matched;
  const base = wordRow(word, hit.learned);
  const form = formId ? word.forms?.find((f) => f.id === formId) : undefined;
  return {
    ...base,
    ...(field === 'gloss_en' && text !== base.gloss ? { meaning: text } : {}),
    ...(form && form.script !== word.script
      ? {
          form: {
            label: FORM_KINDS[form.kind ?? ''] ?? 'a form',
            script: form.script,
            romanization: form.romanization_casual[0] ?? '',
          },
        }
      : {}),
  };
}

/**
 * The whole aksharas of `script` that hold the typed start of a Telugu query, and the rest
 * (spec section 6, rule 4). Null if `script` does not start with the query.
 */
export function markStart(
  script: string,
  query: string,
  normalize: (text: string) => string,
  aksharas: (text: string) => string[],
): [marked: string, rest: string] | null {
  const typed = normalize(query);
  if (!typed || !normalize(script).startsWith(typed)) return null;
  const parts = aksharas(script);
  let marked = '';
  let used = 0;
  while (used < parts.length && normalize(marked).length < typed.length) marked += parts[used++];
  return [marked, parts.slice(used).join('')];
}

/** What a history entry keeps of the list (spec section 11.3, rule 2). The URL never has it. */
export interface Saved {
  query: string;
  shown: number;
  /** The row that opened an entry. */
  opened?: string;
}

export interface Visit {
  /** Null on the search page and in the view "Culture notes". */
  entryId: string | null;
  /**
   * In the view "Culture notes": the festival ID of a note, or an empty string for the list.
   * Undefined in the view "Words".
   */
  culture?: string;
  /** First load, the place "Dictionary", a result row, or "Back" and "Forward". */
  how: 'load' | 'link' | 'open' | 'history';
}

/** Marks a history entry of a word that has the results before it. */
export const FROM_RESULTS = 'otFromResults';

/** Marks a history entry of a word that a synonym link opened from another word. */
export const FROM_ENTRY = 'otFromEntry';

/**
 * Marks the history entry of a culture note with the page that opened it: the page is the entry
 * before it. The value says which page it is (`../culture/view.ts`).
 */
export const NOTE_FROM = 'otNoteFrom';

/** On the history entry of a word: its link to the culture note opened the note. */
export const OPENED_NOTE = 'otOpenedNote';

export const entryPath = (lexemeId: string) => `${DICTIONARY_PATH}/${lexemeId}`;

/** The page of one culture note (docs/specs/festivals.md section 8, rule 4). */
export const notePath = (festivalId: string) => `${CULTURE_PATH}/${festivalId}`;

/**
 * The fixed path of the view "Culture notes" comes first, then the path of a word
 * (docs/specs/festivals.md section 8, rule 1). The groups: the view, the festival ID of a note and
 * the word ID.
 */
const PATH = /^\/dictionary\/(?:(culture)(?:\/([a-z0-9-]{1,64}))?|([a-z0-9-]{1,64}))\/?$/;

/** What a dictionary path shows. A path with no match shows the search page. */
export function visitAt(pathname: string, how: Visit['how']): Visit {
  const [, culture, festivalId, lexemeId] = PATH.exec(pathname) ?? [];
  return { entryId: lexemeId ?? null, culture: culture && (festivalId ?? ''), how };
}

export const HISTORY_KEY = 'otDictionary';

export function readSaved(state: unknown): Saved {
  const saved = (state as { [HISTORY_KEY]?: Partial<Saved> } | null)?.[HISTORY_KEY];
  return {
    query: typeof saved?.query === 'string' ? saved.query : '',
    shown: typeof saved?.shown === 'number' ? saved.shown : PAGE_SIZE,
    ...(typeof saved?.opened === 'string' ? { opened: saved.opened } : {}),
  };
}

/** Writes to the current history entry and keeps its other marks. */
export function save(saved: Saved): void {
  history.replaceState({ ...history.state, [HISTORY_KEY]: { ...saved } }, '');
}
