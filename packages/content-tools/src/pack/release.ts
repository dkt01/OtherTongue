import type { Corpus } from '../records.ts';
import { PackError } from './build.ts';
import type { BuiltPack } from './build.ts';

/** Check strict release omissions. The caller chooses the source of the override IDs. */
export function checkRelease(
  packs: BuiltPack[],
  corpus: Corpus,
  previous: unknown,
  afterG3: boolean,
  overrides: string[],
): void {
  const listed = new Set(corpus.units.flatMap(({ rec }) => rec.lessons));
  const kept = new Set(packs.flatMap(({ manifest }) => manifest.lessonIds));
  const required = new Set<string>();
  if (previous !== undefined) {
    if (
      typeof previous !== 'object' ||
      previous === null ||
      !('lessonIds' in previous) ||
      !Array.isArray(previous.lessonIds) ||
      !previous.lessonIds.every((id: unknown) => typeof id === 'string')
    ) {
      throw new PackError('previous manifest must list lessonIds');
    }
    const authored = new Set(corpus.lessons.map(({ rec }) => rec.id));
    for (const id of previous.lessonIds as string[]) {
      // Retirement requires the lesson record and its shipped ID to remain in the corpus.
      // A deleted record is not evidence of retirement and must not bypass this check.
      const retired = !listed.has(id) && authored.has(id) && corpus.shippedIds.has(id);
      if (!retired) required.add(id);
    }
  }
  if (afterG3) {
    for (const { rec: track } of corpus.tracks) {
      for (const id of track.units.slice(0, 9)) {
        const unit = corpus.units.find(({ rec }) => rec.id === id);
        for (const lesson of unit?.rec.lessons ?? []) required.add(lesson);
      }
    }
  }
  const omitted = [...required].filter((id) => !kept.has(id)).sort();
  const invalid = overrides.filter((id) => !omitted.includes(id));
  if (invalid.length)
    throw new PackError(`override IDs are not omitted required lessons: ${invalid.join(', ')}`);
  const missing = omitted.filter((id) => !overrides.includes(id));
  if (missing.length)
    throw new PackError(`strict release omits required lessons: ${missing.join(', ')}`);
}
