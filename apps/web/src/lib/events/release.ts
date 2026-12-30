/**
 * The version of a release text (docs/specs/progress.md section 2.1, rules 1 and 2). The file
 * check and the decision of the "What's new" popup must use the same pattern and order
 * (docs/specs/whats-new.md section 6, rule 5).
 */

/** Equal to the `pattern` of `schemas/events/release.seen.v1.schema.json`. A test compares them. */
export const RELEASE_VERSION =
  /^(0|[1-9][0-9]{0,3})\.(0|[1-9][0-9]{0,3})\.(0|[1-9][0-9]{0,3})(-alpha\.[1-9][0-9]{0,3})?$/;

/**
 * Negative if `a` is lower than `b`, 0 if they are equal, positive if `a` is higher. Both must
 * match `RELEASE_VERSION`. The added `-z` sorts a version with no `-alpha.N` above each alpha.
 */
export const compareReleases = (a: string, b: string): number =>
  (a + '-z').localeCompare(b + '-z', 'en', { numeric: true });

/** The higher of the two versions. `null` is "no value". */
export function higherRelease(a: string | null, b: string): string {
  return a && compareReleases(a, b) > 0 ? a : b;
}
