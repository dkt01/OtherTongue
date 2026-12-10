import { indexRecords, stepItemRefs } from '../lesson/refs';
import type { DueReviewStep, Lesson } from '../lesson/types';
import { LANGUAGE, PACK_ID } from '../packs/id';
import { readActivePack } from '../packs/packs';
import type { CurrentLesson } from '../srs/due';
import type { KinRule } from './disambiguator';
import type { LoadedLesson, PlayerRecord } from './types';

/** The lesson is not on this device. The player shows "This lesson needs a content update". */
export class LessonUnavailableError extends Error {
  constructor(lessonId: string) {
    super(`Lesson ${lessonId} is not on this device`);
    this.name = 'LessonUnavailableError';
  }
}

/** A lesson as the pack stores it. The installer adds `type`. The language is that of the pack. */
type StoredLesson = Omit<Lesson, 'language'> & { draft?: boolean };

/** Chooses the due reviews of a lesson from the rows of the pack that has the lesson. */
export type ChooseDueReviews = (rows: readonly object[], current: CurrentLesson) => DueReviewStep[];

/**
 * Picks one lesson and the records that it needs: those of its due reviews and its steps, and those
 * of its new items, which the end screen lists. Only those go to the engine, because its
 * answer-conflict pool is the lexemes of this lesson. A record that the pack does not have is left
 * out. `startLesson` reports it if a step or `new_items` needs it, and the player drops a due
 * review that needs it.
 */
function pickLesson(
  rows: readonly (StoredLesson | PlayerRecord)[],
  lessonId: string,
  choose: ChooseDueReviews,
): LoadedLesson | undefined {
  const found = rows.find(
    (row): row is StoredLesson => row.type === 'lesson' && row.id === lessonId,
  );
  if (!found) return undefined;
  const { draft: flag, ...stored } = found;
  const lesson: Lesson = { ...stored, language: LANGUAGE };
  // With no flag, the lesson counts as a draft (docs/specs/lessons.md section 7).
  const draft = flag !== false;
  const dueReviews = choose(rows, { lesson, draft });
  // The pack also has tracks, units, kin rules and aliases. A step refers to none of them.
  const records = rows.filter(
    (row): row is PlayerRecord =>
      row.type === 'lexeme' || row.type === 'example' || row.type === 'note',
  );
  const { items, notes } = indexRecords(records);
  const needed = new Set<PlayerRecord>();
  const need = (ref: string) => {
    const item = items.get(ref);
    // A form comes inside its lexeme.
    if (item) needed.add(item.kind === 'form' ? item.lexeme : item.spellings);
  };
  lesson.new_items.forEach(need);
  for (const step of [...dueReviews, ...lesson.steps]) {
    if (step.kind !== 'note') {
      stepItemRefs(step).forEach(need);
      continue;
    }
    const note = notes.get(step.note);
    if (!note) continue;
    needed.add(note);
    note.items.forEach(need);
  }
  return {
    lesson,
    records: [...needed],
    // The pack rows are wider than `PlayerRecord`: the kin rules are among them.
    kinRules: (rows as readonly { type: string }[]).filter(
      (row): row is KinRule => row.type === 'kin-rule',
    ),
    dueReviews,
    draft,
  };
}

/**
 * Reads the installed content pack once, for one lesson. One read transaction gets all of it
 * through the active-pack pointer (ADR-0002, content packs, rule 9). It needs no network. The
 * result builds the lesson with the due reviews that `choose` gives, so the player can choose again
 * before the lesson starts without a new read.
 */
export async function openLessonSource(
  lessonId: string,
): Promise<(choose?: ChooseDueReviews) => LoadedLesson> {
  const rows = await readActivePack(PACK_ID);
  return (choose = () => []) => {
    // The cast is safe: the installer checked the pack hash, and the pack build makes these shapes.
    const loaded =
      rows && pickLesson(rows as unknown as (StoredLesson | PlayerRecord)[], lessonId, choose);
    if (!loaded) throw new LessonUnavailableError(lessonId);
    return loaded;
  };
}
