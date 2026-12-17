/** The words of the installed pack, through the pack read layer. It needs no network. */
import { PACK_ID } from '../packs/id';
import { packsReady, readCourseRows, updatePack } from '../packs/startup';
import type { Lexeme, SearchOptions, SearchResult } from './search';

export type Word = Omit<Lexeme, 'forms'> & {
  verification?: string;
  forms?: (NonNullable<Lexeme['forms']>[number] & { kind?: string })[];
};

export interface Searcher {
  search(query: string, options?: SearchOptions): SearchResult;
  normalize(text: string): string;
  aksharas(text: string): string[];
}

export interface Dictionary {
  /** By ID. No akshara (spec section 2, rule 2). */
  words: Map<string, Word>;
  /** Builds the index on the first call. */
  searcher(): Promise<Searcher>;
}

/** The entries among the rows of a pack. */
export function entries(rows: readonly object[]): Word[] {
  return (rows as (Word & { type?: string })[]).filter(
    (row) => row.type === 'lexeme' && row.part_of_speech !== 'akshara',
  );
}

export function dictionary(words: Word[]): Dictionary {
  let built: Promise<Searcher> | undefined;
  return {
    words: new Map(words.map((word) => [word.id, word])),
    searcher() {
      built ??= import('./engine').then(({ buildIndex, search, lang }) => {
        const index = buildIndex(words, lang);
        return {
          search: (query: string, options?: SearchOptions) => search(index, query, lang, options),
          normalize: (text: string) => lang.normalizeTelugu(text),
          aksharas: lang.aksharas,
        };
      });
      built.catch(() => (built = undefined));
      return built;
    },
  };
}

const readPackVersion = async () => (await packsReady()).readActiveVersion(PACK_ID);

/** The words and the index of one pack version. They are in memory only (spec section 3). */
let kept: { version: number; value: Dictionary } | undefined;
export const clear = () => void (kept = undefined);
/** The read that runs now. The list and the entry page ask at the same time. */
let running: { again: boolean; result: Promise<Dictionary | null> } | undefined;

/**
 * Null if no pack is installed, also after a try to download one. `again` starts a new try.
 * Rejects if the device storage fails.
 */
export function loadDictionary(again = false): Promise<Dictionary | null> {
  // A running read with no new try cannot answer a call for one.
  if (running && (running.again || !again)) return running.result;
  const result = read(again).finally(() => {
    if (running?.result === result) running = undefined;
  });
  running = { again, result };
  return result;
}

async function read(again: boolean): Promise<Dictionary | null> {
  let version = await readPackVersion();
  if (version === undefined) {
    await updatePack({ again });
    version = await readPackVersion();
    if (version === undefined) return null;
  }
  if (kept?.version === version) return kept.value;
  const rows = await readCourseRows();
  if (!rows) return null;
  const value = dictionary(entries(rows));
  kept = { version, value };
  return value;
}

/**
 * True if the learner has learned one word of the dictionary or more (spec section 8, rule 2). A
 * card for an ID that is not in the index does not count. A form card counts for its lexeme.
 */
export function hasLearnedWord(words: ReadonlyMap<string, Word>, learned: ReadonlySet<string>) {
  for (const word of words.values()) {
    if (learned.has(word.id) || word.forms?.some((form) => learned.has(form.id))) return true;
  }
  return false;
}
