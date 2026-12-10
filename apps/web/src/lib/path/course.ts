/**
 * The course of the installed pack, in course order. It reads the rows of the active pack, where
 * each record names its `type`: track, unit, lesson, lexeme or example.
 */
import { indexRecords } from '../lesson/refs';
import type { ContentRecord, Step } from '../lesson/types';
import { createItems, type ItemView } from '../player/items';
import type { PlayerRecord } from '../player/types';

export interface CourseLesson {
  id: string;
  title: string;
  strand: 'speech' | 'script';
  draft: boolean;
  steps: Step[];
  /** The new words or letters of the lesson. */
  words: ItemView[];
  unitNumber: number;
  /** The place of the lesson in its unit, from 1. */
  number: number;
}

export interface Unit {
  id: string;
  number: number;
  title: string;
  lessons: CourseLesson[];
}

export interface Course {
  units: Unit[];
  /** Every lesson, in course order. */
  lessons: CourseLesson[];
}

interface Row {
  id: string;
  type?: string;
  title_en?: string;
  units?: string[];
  lessons?: string[];
  strand?: string;
  new_items?: string[];
  steps?: Step[];
  draft?: boolean;
}

/** The lexemes and examples of the pack rows. An alias is not an item. */
export function itemRecords(rows: readonly object[]): PlayerRecord[] {
  return (rows as ContentRecord[]).filter(
    (r) => r.type === 'lexeme' || r.type === 'example',
  ) as PlayerRecord[];
}

/**
 * Tracks, then their units, then their lessons. An ID that the pack does not have is left out, and
 * so is a unit with no lesson. The pack lists tracks in ID order.
 */
export function buildCourse(rows: readonly object[]): Course {
  const all = rows as Row[];
  const byId = (type: string) => new Map(all.filter((r) => r.type === type).map((r) => [r.id, r]));
  const unitRows = byId('unit');
  const lessonRows = byId('lesson');
  const records = itemRecords(rows);
  const known = indexRecords(records).items;
  const items = createItems(records);

  const units: Unit[] = [];
  const seen = new Set<string>();
  for (const track of byId('track').values()) {
    for (const unitId of track.units ?? []) {
      const unit = unitRows.get(unitId);
      if (!unit) continue;
      const number = units.length + 1;
      const lessons: CourseLesson[] = [];
      for (const lessonId of unit.lessons ?? []) {
        const row = lessonRows.get(lessonId);
        if (!row || seen.has(lessonId)) continue;
        seen.add(lessonId);
        lessons.push({
          id: row.id,
          title: row.title_en ?? '',
          strand: row.strand === 'script' ? 'script' : 'speech',
          // With no flag, the lesson counts as a draft (docs/specs/lessons.md section 7).
          draft: row.draft !== false,
          steps: row.steps ?? [],
          words: (row.new_items ?? [])
            .filter((ref) => known.has(ref))
            .map((ref) => items.item(ref)),
          unitNumber: number,
          number: lessons.length + 1,
        });
      }
      if (lessons.length > 0) {
        units.push({ id: unit.id, number, title: unit.title_en ?? '', lessons });
      }
    }
  }
  return { units, lessons: units.flatMap((u) => u.lessons) };
}

/** The letters that the script lessons teach, each once, in course order. */
export function scriptLetters(course: Course): ItemView[] {
  const letters = new Map<string, ItemView>();
  for (const lesson of course.lessons) {
    if (lesson.strand !== 'script') continue;
    for (const word of lesson.words) if (word.akshara) letters.set(word.ref, word);
  }
  return [...letters.values()];
}
