/**
 * The number of due reviews that a lesson can offer (docs/specs/spaced-repetition.md section 6,
 * rule 4): the cards that pass steps 2, 4 and 5, with no limit.
 */
import { hasAudioFacet } from '../lesson/engine';
import { indexRecords } from '../lesson/refs';
import type { Card } from '../srs/scheduler';
import { itemRecords, type Course } from './course';

export function dueCount(
  due: readonly Card[],
  rows: readonly object[],
  course: Course,
  completed: ReadonlySet<string>,
  /** "Sound steps" is on and the device has a voice. No pack ships a clip yet. */
  canPlay: boolean,
): number {
  const items = indexRecords(itemRecords(rows)).items;
  // Known gap (bead OtherTongue-wuo0): the installer does not store the manifest `mode`, so it is
  // inferred here. A strict pack never has a draft lesson. An alpha pack with no draft lesson
  // would count as strict, and its items that are not native-verified would not count.
  const strict = !course.lessons.some((l) => l.draft);
  // Step 2: the item is in the pack, and a strict pack also needs it verified. A retired ref is
  // only an alias row in the pack, so it is not an item. A form counts by its lexeme.
  const usable = (ref: string) => {
    const item = items.get(ref);
    if (!item) return false;
    if (!strict) return true;
    const record = (item.kind === 'form' ? item.lexeme : item.spellings) as {
      verification?: string;
    };
    return record.verification === 'native-verified';
  };
  // Steps 4 and 5: the targets of the source steps.
  const targets = new Set<string>();
  for (const lesson of course.lessons) {
    if (!completed.has(lesson.id)) continue;
    for (const step of lesson.steps) {
      if (step.kind !== 'quiz') continue;
      const { quiz } = step;
      if (quiz.type === 'matching' || quiz.type === 'tracing') continue;
      if (canPlay || !hasAudioFacet(quiz)) targets.add(quiz.target);
    }
  }
  return due.filter(({ itemRef }) => usable(itemRef) && targets.has(itemRef)).length;
}
