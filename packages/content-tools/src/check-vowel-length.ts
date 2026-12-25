/**
 * A device voice that says one akshara alone does not make vowel length clear (lesson spec,
 * section 3, "Short and long vowels"). The rule needs the clip states, so it runs apart from the
 * other lesson checks.
 */
import { foldVowelLength } from '@othertongue/lang-te/akshara';
import { activeLessons } from './check-lessons.ts';
import { hasAudioFacet, quizRefs, resolveItem } from './lesson-model.ts';
import type { Item } from './lesson-model.ts';
import type { ClipStatus } from './lesson-states.ts';
import type { Corpus } from './records.ts';
import type { Report } from './report.ts';

export function checkVowelLength(corpus: Corpus, r: Report, clipStatus: ClipStatus): void {
  const approved = (item: Item) =>
    item.audioKey !== undefined && clipStatus(item.audioKey) === 'approved';

  for (const { file, rec } of activeLessons(corpus)) {
    rec.steps.forEach((step, i) => {
      if (step.kind !== 'quiz' || !hasAudioFacet(step)) return;
      const items = [...new Set(quizRefs(step.quiz))]
        .map((ref) => resolveItem(corpus, ref))
        .filter((item): item is Item => item?.aksharaKind !== undefined);
      items.forEach((item, at) => {
        for (const other of items.slice(at + 1)) {
          // Two items with one script are another error: they do not differ in vowel length.
          if (item.script === other.script) continue;
          if (foldVowelLength(item.script) !== foldVowelLength(other.script)) continue;
          const without = [item, other].filter((one) => !approved(one));
          if (without.length === 0) continue;
          r.error(
            file,
            rec.id,
            `steps[${i}].quiz`,
            `"${item.id}" and "${other.id}" differ only in vowel length, which a device voice does not make clear. Do not put both in a sound step, or approve a clip for each. No approved clip for ${without.map((one) => `"${one.id}"`).join(' and ')}.`,
          );
        }
      });
    });
  }
}
