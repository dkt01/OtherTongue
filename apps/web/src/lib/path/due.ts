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
  // The rows do not keep the pack mode. A strict pack never has a draft lesson.
  const strict = !course.lessons.some((l) => l.draft);
  // Step 4: the targets of the source steps.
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
  return due.filter(({ itemRef }) => {
    // Step 2: the ref is in the pack and is current. A form counts by its lexeme.
    const item = items.get(itemRef);
    if (!item) return false;
    const record = (item.kind === 'form' ? item.lexeme : item.spellings) as {
      verification?: string;
      superseded_by?: string;
    };
    if (record.superseded_by || (item.spellings as typeof record).superseded_by) return false;
    if (strict && record.verification !== 'native-verified') return false;
    // Step 5.
    return targets.has(itemRef);
  }).length;
}
