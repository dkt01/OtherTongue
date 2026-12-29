/** The words of the installed pack, through the pack read layer. It needs no network. */
import type { Clip } from '../packs/clip';
import { PACK_ID } from '../packs/id';
import { packsReady, readCourseRows, updatePack } from '../packs/startup';
import type { Lexeme, SearchOptions, SearchResult } from './search';
import type { WordList } from './word-list';

/** What a form and a lexeme share on the entry page. `clip` comes from the pack read layer. */
interface Shown {
  register?: string;
  regions?: string[];
  region_notes?: string | null;
  clip?: Clip;
}

export type Word = Omit<Lexeme, 'forms'> &
  Shown & {
    verification?: string;
    examples?: string[];
    synonyms?: string[];
    forms?: (NonNullable<Lexeme['forms']>[number] & Shown & { kind?: string })[];
  };

/** An example sentence of the pack. */
export interface Example extends Shown {
  id: string;
  script: string;
  romanization_casual: string[];
  romanization_iso15919: string;
  translation_en: string;
  literal_en?: string;
  verification?: string;
}

export interface Searcher {
  search(query: string, options?: SearchOptions): SearchResult;
  normalize(text: string): string;
  aksharas(text: string): string[];
  /** The word list (spec section 16). */
  list(learnedIds: ReadonlySet<string>, onlyLearned: boolean): WordList<Word>;
}

export interface Dictionary {
  /** By ID. No akshara (spec section 2, rule 2). */
  words: Map<string, Word>;
  /** By ID. */
  examples: Map<string, Example>;
  /** The ID of a retired item, and the ID of the lexeme that replaced it (ADR-0008 section 2). */
  aliases: Map<string, string>;
  /** The ID of a form, and the ID of its lexeme. */
  formOwners: Map<string, string>;
  /**
   * Each row that the read layer gave. The culture notes find their festivals and notes in it
   * (docs/specs/festivals.md section 8, rule 6).
   */
  rows: readonly object[];
  /** Builds the index on the first call. */
  searcher(): Promise<Searcher>;
  /** The index is built. */
  readonly indexed: boolean;
}

export type Verdict =
  { kind: 'word'; word: Word } | { kind: 'redirect'; id: string } | { kind: 'missing' };

/**
 * What a path ID opens (spec section 11.3, rules 3 and 4). The ID of a retired item or of a form
 * opens the lexeme. Any other ID is missing: also the ID of an akshara, which is not in `words`.
 */
export function resolve(dictionary: Dictionary, id: string): Verdict {
  const word = dictionary.words.get(id);
  if (word) return { kind: 'word', word };
  // An alias can name a form: the form ID opens its lexeme.
  const alias = dictionary.aliases.get(id);
  const target = alias
    ? (dictionary.formOwners.get(alias) ?? alias)
    : dictionary.formOwners.get(id);
  return target && target !== id && dictionary.words.has(target)
    ? { kind: 'redirect', id: target }
    : { kind: 'missing' };
}

/** The entries among the rows of a pack. */
export function entries(rows: readonly object[]): Word[] {
  return (rows as (Word & { type?: string })[]).filter(
    (row) => row.type === 'lexeme' && row.part_of_speech !== 'akshara',
  );
}

/** The example sentences among the rows of a pack. */
export function examplesIn(rows: readonly object[]): Example[] {
  return (rows as (Example & { type?: string })[]).filter((row) => row.type === 'example');
}

/**
 * True if the pack has a festival: the Dictionary then has the view "Culture notes"
 * (docs/specs/festivals.md section 8, rule 9).
 */
export const hasFestival = (dictionary: Dictionary) =>
  (dictionary.rows as { type?: string }[]).some((row) => row.type === 'festival');

/** The alias stubs among the rows of a pack: retired ID to the ID that replaced it. */
export function aliasesIn(rows: readonly object[]): [string, string][] {
  return (rows as { type?: string; id: string; superseded_by?: string }[]).flatMap((row) =>
    row.type === 'alias' && row.superseded_by
      ? [[row.id, row.superseded_by] as [string, string]]
      : [],
  );
}

export function dictionary(
  words: Word[],
  more: { examples?: Example[]; aliases?: [string, string][]; rows?: readonly object[] } = {},
): Dictionary {
  let built: Promise<Searcher> | undefined;
  let indexed = false;
  return {
    words: new Map(words.map((word) => [word.id, word])),
    examples: new Map((more.examples ?? []).map((example) => [example.id, example])),
    aliases: new Map(more.aliases ?? []),
    formOwners: new Map(
      words.flatMap((word) => (word.forms ?? []).map((form) => [form.id, word.id] as const)),
    ),
    rows: more.rows ?? words,
    get indexed() {
      return indexed;
    },
    searcher() {
      built ??= import('./engine').then(async ({ buildIndexInSlices, search, lang, wordList }) => {
        const index = await buildIndexInSlices(words, lang);
        indexed = true;
        return {
          search: (query: string, options?: SearchOptions) => search(index, query, lang, options),
          normalize: (text: string) => lang.normalizeTelugu(text),
          aksharas: lang.aksharas,
          list: (learnedIds: ReadonlySet<string>, onlyLearned: boolean) =>
            wordList(words, learnedIds, onlyLearned),
        };
      });
      built.catch(() => (built = undefined));
      return built;
    },
  };
}

/**
 * The name of the installed rows. A newer app can install a version again, with more rows
 * (ADR-0002, "Content packs", rule 14). The name then changes, also when another tab did it.
 */
const readPackRevision = async () => (await packsReady()).readActiveRevision(PACK_ID);

/**
 * The words and the index of the installed rows, by their name. They are in memory only (spec
 * section 3).
 */
let kept: { revision: string; value: Dictionary } | undefined;
/** True if the words and the index are in memory: a load then shows no loading block. */
export const inMemory = () => !!kept?.value.indexed;
/** Counts the calls of `clear`. A read that started before a call does not keep its result. */
let generation = 0;
export function clear() {
  generation++;
  kept = undefined;
  running = undefined;
}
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
  const started = generation;
  let revision = await readPackRevision();
  if (revision === undefined) {
    await updatePack({ again });
    revision = await readPackRevision();
    if (revision === undefined) return null;
  }
  if (kept?.revision === revision) return kept.value;
  const rows = await readCourseRows();
  if (!rows) return null;
  const value = dictionary(entries(rows), {
    examples: examplesIn(rows),
    aliases: aliasesIn(rows),
    rows,
  });
  if (started === generation) kept = { revision, value };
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
