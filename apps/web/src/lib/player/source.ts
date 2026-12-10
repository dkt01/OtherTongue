import { indexRecords, stepItemRefs } from '../lesson/refs';
import type { Lesson } from '../lesson/types';
import { LANGUAGE, PACK_ID } from '../packs/id';
import { readActivePack } from '../packs/packs';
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

/**
 * Picks one lesson and the records that it needs: those of its steps, and those of its new items,
 * which the end screen lists. Only those go to the engine, because its answer-conflict pool is the
 * lexemes of this lesson. A record that the pack does not have is left out, and `startLesson`
 * reports it if a step or `new_items` needs it.
 */
function pickLesson(
  rows: readonly (StoredLesson | PlayerRecord)[],
  lessonId: string,
): LoadedLesson | undefined {
  const found = rows.find(
    (row): row is StoredLesson => row.type === 'lesson' && row.id === lessonId,
  );
  if (!found) return undefined;
  const { draft, ...lesson } = found;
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
  for (const step of lesson.steps) {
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
    lesson: { ...lesson, language: LANGUAGE },
    records: [...needed],
    // The pack rows are wider than `PlayerRecord`: the kin rules are among them.
    kinRules: (rows as readonly { type: string }[]).filter(
      (row): row is KinRule => row.type === 'kin-rule',
    ),
    // With no flag, the lesson counts as a draft (docs/specs/lessons.md section 7).
    draft: draft !== false,
  };
}

/**
 * Loads one lesson from the installed content pack. One read transaction gets all of it through the
 * active-pack pointer (ADR-0002, content packs, rule 9). It needs no network.
 */
export async function loadLesson(lessonId: string): Promise<LoadedLesson> {
  const rows = await readActivePack(PACK_ID);
  // The cast is safe: the installer checked the pack hash, and the pack build makes these shapes.
  const loaded = rows && pickLesson(rows as unknown as (StoredLesson | PlayerRecord)[], lessonId);
  if (!loaded) throw new LessonUnavailableError(lessonId);
  return loaded;
}
