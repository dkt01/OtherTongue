import type { Corpus } from '../records.ts';
import { PackError } from './build.ts';
import type { BuiltPack } from './build.ts';
import type { PackManifest } from './format.ts';

/** The fields of a released manifest that the release check reads. */
type PreviousManifest = Pick<PackManifest, 'packId' | 'version' | 'sha256' | 'mode' | 'lessonIds'>;

function isPreviousManifest(data: unknown): data is PreviousManifest {
  if (typeof data !== 'object' || data === null) return false;
  const { packId, version, sha256, mode, lessonIds } = data as Record<string, unknown>;
  if (typeof packId !== 'string' || typeof sha256 !== 'string') return false;
  if (!Number.isSafeInteger(version) || (version as number) < 1) return false;
  if (!/^[a-f0-9]{64}$/.test(sha256) || (mode !== 'strict' && mode !== 'alpha')) return false;
  const prefix = `${packId.replace(/-core$/, '')}-`;
  return (
    Array.isArray(lessonIds) &&
    lessonIds.every((id) => typeof id === 'string' && id.startsWith(prefix))
  );
}

/**
 * Match each previous manifest to a current pack. A pack can have two: one of each mode. Every
 * current pack needs at least one, unless `newPacks` names it: a missing manifest would leave its
 * language unchecked.
 */
function matchPrevious(
  packs: BuiltPack[],
  previous: unknown[],
  newPacks: string[],
): { prior: PreviousManifest; current: PackManifest }[] {
  const current = new Map(packs.map(({ manifest }) => [manifest.packId, manifest]));
  const seen = new Set<string>();
  const modes = new Set<string>();
  const matched = previous.map((prior) => {
    if (!isPreviousManifest(prior)) {
      throw new PackError(
        'a previous manifest is not valid: it needs packId, version, sha256, mode and the lessonIds of its pack',
      );
    }
    const manifest = current.get(prior.packId);
    if (manifest === undefined) {
      throw new PackError(`a previous manifest names no current pack: ${prior.packId}`);
    }
    if (modes.has(`${prior.packId} ${prior.mode}`)) {
      throw new PackError(
        `two ${prior.mode} previous manifests for ${prior.packId}. Pass at most one of each mode for a pack`,
      );
    }
    modes.add(`${prior.packId} ${prior.mode}`);
    seen.add(prior.packId);
    return { prior, current: manifest };
  });
  const wrong = newPacks.filter((id) => !current.has(id) || seen.has(id));
  if (wrong.length > 0) {
    throw new PackError(
      `a new pack must be a current pack with no previous manifest: ${wrong.join(', ')}`,
    );
  }
  const unchecked = [...current.keys()].filter((id) => !seen.has(id) && !newPacks.includes(id));
  if (unchecked.length > 0) {
    throw new PackError(
      `no previous manifest for: ${unchecked.join(', ')}. Pass --previous-manifest for each released pack, or --new-pack <pack id> for a pack with no release.`,
    );
  }
  return matched;
}

/**
 * Check a release against the last released manifests: the version order against each of them.
 * In strict mode, it also checks for lessons of a strict manifest that the build leaves out. Lessons
 * of an alpha manifest do not count (ADR-0014 section 8). The caller chooses the source of the
 * manifests, the override IDs and the new pack IDs.
 */
export function checkRelease(
  packs: BuiltPack[],
  corpus: Corpus,
  previous: unknown[],
  afterG3: boolean,
  overrides: string[],
  newPacks: string[] = [],
): void {
  const listed = new Set(corpus.units.flatMap(({ rec }) => rec.lessons));
  const authored = new Set(corpus.lessons.map(({ rec }) => rec.id));
  const kept = new Set(packs.flatMap(({ manifest }) => manifest.lessonIds));
  const required = new Set<string>();
  for (const { prior, current } of matchPrevious(packs, previous, newPacks)) {
    if (
      prior.version > current.version ||
      (prior.version === current.version &&
        (prior.mode !== current.mode || prior.sha256 !== current.sha256))
    ) {
      throw new PackError(
        `${prior.packId}: changed pack needs a version higher than the previous release`,
      );
    }
    if (current.mode === 'alpha' || prior.mode === 'alpha') continue;
    for (const id of prior.lessonIds) {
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

/** Write the checked overrides of each language into its manifest. The pack hash does not change. */
export function recordOverrides(packs: BuiltPack[], overrides: string[]): void {
  for (const built of packs) {
    built.manifest.leftOutOverride = overrides
      .filter((id) => id.startsWith(`${built.pack.language}-`))
      .sort();
    built.manifestBytes = Buffer.from(JSON.stringify(built.manifest), 'utf8');
  }
}
