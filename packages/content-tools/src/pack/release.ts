import type { Corpus } from '../records.ts';
import { PackError } from './build.ts';
import type { BuiltPack } from './build.ts';

/** Check strict release omissions. The caller chooses the source of the override IDs. */
export function checkRelease(
  packs: BuiltPack[],
  corpus: Corpus,
  previous: unknown[],
  afterG3: boolean,
  overrides: string[],
  mode: 'strict' | 'alpha' = 'strict',
): void {
  const listed = new Set(corpus.units.flatMap(({ rec }) => rec.lessons));
  const kept = new Set(packs.flatMap(({ manifest }) => manifest.lessonIds));
  const required = new Set<string>();
  const seenPacks = new Set<string>();
  for (const prior of previous) {
    if (
      typeof prior !== 'object' ||
      prior === null ||
      !('packId' in prior) ||
      typeof prior.packId !== 'string' ||
      !packs.some(({ manifest }) => manifest.packId === prior.packId) ||
      seenPacks.has(prior.packId) ||
      !('version' in prior) ||
      !Number.isSafeInteger(prior.version) ||
      (prior.version as number) < 1 ||
      !('sha256' in prior) ||
      typeof prior.sha256 !== 'string' ||
      !/^[a-f0-9]{64}$/.test(prior.sha256) ||
      !('mode' in prior) ||
      (prior.mode !== 'strict' && prior.mode !== 'alpha') ||
      !('lessonIds' in prior) ||
      !Array.isArray(prior.lessonIds) ||
      !prior.lessonIds.every(
        (id: unknown) =>
          typeof id === 'string' && id.startsWith(`${(prior.packId as string).slice(0, -5)}-`),
      )
    ) {
      throw new PackError(
        'previous manifest must identify one current pack and list its lessonIds',
      );
    }
    seenPacks.add(prior.packId);
    const current = packs.find(({ manifest }) => manifest.packId === prior.packId)!.manifest;
    if (
      (prior.version as number) > current.version ||
      ((prior.version as number) === current.version &&
        (prior.mode !== current.mode || prior.sha256 !== current.sha256))
    ) {
      throw new PackError(
        `${prior.packId}: changed pack needs a version higher than the previous release`,
      );
    }
    if (mode === 'alpha') continue;
    const authored = new Set(corpus.lessons.map(({ rec }) => rec.id));
    for (const id of prior.lessonIds as string[]) {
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
