/**
 * The learned words and the state of the filter "Only learned words" (spec section 8).
 * Both belong to one user: the filter state is a row of `kv` in `ot-user-<userId>`, so it goes away
 * with that database at sign-out and never syncs (ADR-0002, "Local databases").
 */
import { getEventLog } from '../events/log';

/** `kv` key of the filter. A missing or invalid value means "on". */
export const FILTER_KEY = 'dictionaryOnlyLearned';

/**
 * The IDs of the lexemes and forms that have a card (progress.md section 6). Rejects if the event
 * log fails.
 */
export async function readLearnedIds(): Promise<Set<string>> {
  // Loaded on demand: a static import adds a file to the preload list of the initial chunk.
  const { schedule } = await import('../srs/scheduler');
  return new Set(schedule(await getEventLog().events()).keys());
}

/** True if the filter is on. A failed read, or no signed-in user, gives the default: on. */
export async function readOnlyLearned(): Promise<boolean> {
  try {
    const row = await (await getEventLog().database()).kv.get(FILTER_KEY);
    return typeof row?.value === 'boolean' ? row.value : true;
  } catch (error) {
    console.warn('dictionary: cannot read the learned-words filter', error);
    return true;
  }
}

/** Saves the filter. A failure keeps the value of this page only, and writes a warning. */
export async function writeOnlyLearned(value: boolean): Promise<void> {
  try {
    await (await getEventLog().database()).kv.put({ key: FILTER_KEY, value });
  } catch (error) {
    console.warn('dictionary: cannot save the learned-words filter', error);
  }
}
