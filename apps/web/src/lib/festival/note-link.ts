/**
 * The address of a culture note, for the links of the notice and of the last line. These are
 * copies of `notePath` and `NOTE_FROM` of ../dictionary/view.ts. An import of that module would
 * put the view rules of the dictionary into a file that the festival chunk and the dictionary
 * screens share, and each Home page of a festival day would load it. `note-link.test.ts` proves
 * that the copies agree.
 */
import { CULTURE_PATH } from '../path/routes';

/** Marks the history entry of a culture note with the page that opened it. */
export const NOTE_FROM = 'otNoteFrom';

/** The page of one culture note. */
export const notePath = (festivalId: string) => `${CULTURE_PATH}/${festivalId}`;
