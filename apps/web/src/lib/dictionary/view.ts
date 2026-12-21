/** What the dictionary screens show, as plain functions. */
import { DICTIONARY_PATH } from '../path/routes';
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
  short: 'Type 2 or more letters.',
};

/** What the filter of section 8 knows about the list. */
export interface FilterState {
  onlyLearned: boolean;
  /** The learner has learned one word or more of the dictionary. */
  hasLearned: boolean;
}

const words = (count: number, more = false) =>
  `${count} ${more ? 'more ' : ''}${count === 1 ? 'word' : 'words'}`;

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
    text += ` ${words(other, total > 0)} ${verb} that you have not learned.`;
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

/** A row never shows a `search_spellings` item: it shows stored forms only. */
export function row(word: Word, hit: Hit): Row {
  const { field, text, formId } = hit.matched;
  const gloss = word.gloss_en?.[0] ?? '';
  const form = formId ? word.forms?.find((f) => f.id === formId) : undefined;
  return {
    id: word.id,
    script: word.script,
    romanization: word.romanization_casual[0] ?? '',
    gloss,
    unverified: word.verification === 'agent-checked',
    ...(hit.learned ? { learned: true as const } : {}),
    ...(field === 'gloss_en' && text !== gloss ? { meaning: text } : {}),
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
  /** Null on the search page. */
  entryId: string | null;
  /** First load, the masthead search link, a result row, or "Back" and "Forward". */
  how: 'load' | 'link' | 'open' | 'history';
}

/** Marks a history entry of a word that has the results before it. */
export const FROM_RESULTS = 'otFromResults';

/** Marks a history entry of a word that a synonym link opened from another word. */
export const FROM_ENTRY = 'otFromEntry';

export const entryPath = (lexemeId: string) => `${DICTIONARY_PATH}/${lexemeId}`;

/** The word ID of an entry path, or null for the search page. */
export const entryId = (pathname: string) =>
  /^\/dictionary\/([a-z0-9-]{1,64})\/?$/.exec(pathname)?.[1] ?? null;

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
