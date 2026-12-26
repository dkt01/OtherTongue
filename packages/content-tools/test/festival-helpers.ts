/**
 * A small valid tree with 2 festivals, for the festival tests: the course of `course.ts`, one
 * greeting, 2 culture notes, one festival of the kind `decorate` and one of the kind `note-only`.
 * All records are `native-verified` test data. The tree gives no error and no warning.
 */
import { validateContent } from '../src/validate.ts';
import { AKKA, AMMA, course, NANNA, verified } from './course.ts';
import { lines, reusedTree, schemaDir } from './helpers.ts';
import type { Json, Tree } from './helpers.ts';

/** A day with no December warning (festival spec section 4, rule 9). */
export const TODAY = '2026-06-01';

export const GREETING = 'te-ex-greeting';
export const HARVEST = 'te-fest-harvest';
export const QUIET = 'te-fest-quiet';
export const HARVEST_NOTE = 'te-note-fest-harvest';
export const QUIET_NOTE = 'te-note-fest-quiet';
/** The source that the date rows cite. `course()` has it. */
export const ORDER = 'te-src-web';

export const FEST = {
  harvest: `te/festivals/${HARVEST}.json`,
  quiet: `te/festivals/${QUIET}.json`,
  harvestNote: `te/notes/${HARVEST_NOTE}.json`,
  quietNote: `te/notes/${QUIET_NOTE}.json`,
  greeting: `te/examples/${GREETING}.json`,
  name: `te/lexemes/${AMMA}.json`,
  word: `te/lexemes/${AKKA}.json`,
  order: `te/sources/${ORDER}.json`,
};

const base = (type: string, id: string): Json => ({
  schema_version: 1,
  type,
  id,
  language: 'te',
});

export const official = (start: string, end = start): Json => ({
  start,
  end,
  certainty: 'official',
  sources: [{ source: ORDER }],
});
export const expected = (start: string, end: string): Json => ({
  ...official(start, end),
  certainty: 'expected',
});
export const fixed = (start: string, end = start): Json => ({ start, end, certainty: 'fixed' });

export const note = (id: string, text: string, items: string[] = []): Json => ({
  ...base('note', id),
  revision: 1,
  text_en: text,
  items,
  verification: verified(['note']),
});

/** A festival of the kind `decorate`. */
export const decorate = (id: string, extra: Json = {}): Json => ({
  ...base('festival', id),
  revision: 1,
  name_en: 'Harvest day',
  name: AMMA,
  kind: 'decorate',
  skin: 'harvest',
  list_order: 1,
  summary_en: 'Harvest festival',
  when_en: 'January',
  culture_note: HARVEST_NOTE,
  greetings: [GREETING],
  notice_en: 'It is the harvest day. That is why the app has kites.',
  look_en: 'Kites on the Learn page.',
  dates: [official('2027-01-14', '2027-01-15')],
  verification: verified(['festival', 'drawing']),
  ...extra,
});

/**
 * Add one more `decorate` festival to the tree, with a culture note of its own: 2 festivals
 * cannot name the same note. Returns the path of the festival file.
 */
export function addDecorate(tree: Tree, id: string, extra: Json = {}): string {
  const noteId = id.replace(/^te-(fest-)?/, 'te-note-');
  const file = `te/festivals/${id}.json`;
  tree.set(`te/notes/${noteId}.json`, note(noteId, 'It is a day for many families.'));
  tree.set(file, decorate(id, { culture_note: noteId, ...extra }));
  return file;
}

/** A festival of the kind `note-only`. */
export const noteOnly = (id: string, extra: Json = {}): Json => ({
  ...base('festival', id),
  revision: 1,
  name_en: 'Quiet day',
  name: NANNA,
  kind: 'note-only',
  summary_en: 'A day of mourning',
  when_en: 'The date follows the moon',
  culture_note: QUIET_NOTE,
  greetings: [],
  dates: [],
  verification: verified(['festival']),
  ...extra,
});

export function festivalTree(): Tree {
  const tree = course();
  tree.set(FEST.greeting, {
    ...base('example', GREETING),
    script: 'అమ్మ నాన్న',
    romanization_iso15919: 'amma nānna',
    romanization_casual: ['amma nanna'],
    translation_en: 'Mother, father',
    register: 'neutral',
    verification: verified(['text', 'register']),
    revision: 1,
  });
  tree.set(
    FEST.harvestNote,
    note(HARVEST_NOTE, 'It is a day in January.\nMany families cook a sweet dish.', [AKKA]),
  );
  tree.set(FEST.quietNote, note(QUIET_NOTE, 'It is a quiet day for many families.'));
  tree.set(FEST.harvest, decorate(HARVEST));
  tree.set(FEST.quiet, noteOnly(QUIET));
  return tree;
}

/** The festival tree after `edit`, validated on the day `today`. */
export function runFestivals(edit: (tree: Tree) => void = () => {}, today = TODAY) {
  const tree = festivalTree();
  edit(tree);
  const result = validateContent({ root: reusedTree(tree), schemaDir, today });
  return { ...result, errorLines: lines(result.errors), warningLines: lines(result.warnings) };
}

/** Change the verification block of a record to another state, with its evidence kept. */
export function setState(record: Json, state: 'draft' | 'agent-checked' | 'native-verified'): void {
  Object.assign(record.verification as Json, {
    state,
    reviewer: state === 'draft' ? null : state === 'agent-checked' ? 'linguist' : 'ns-1',
    promoted_by: state === 'native-verified' ? 'maintainer-1' : null,
  });
}
