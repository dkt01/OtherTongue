/**
 * The festival skins that this build has drawings for, by language (docs/specs/festivals.md
 * section 6, rule 3). A festival whose skin is not in the list has the culture note only.
 *
 * This build has no festival skin. Bead OtherTongue-cdta.36 makes the list from the drawing files
 * (spec section 10).
 */
const SKINS: Record<string, readonly string[]> = {};

/**
 * The skins of a test. Only the `--mode e2e` build reads them, so that a test can show the parts
 * of a culture note that need a skin. Remove this when the build has a skin of its own.
 */
function testSkins(): unknown {
  try {
    return JSON.parse(localStorage.getItem('otE2eSkins') ?? '[]');
  } catch {
    return [];
  }
}

/** True if the app has the drawings of the skin. */
export function hasSkin(language: string, skin: string | undefined): boolean {
  if (!skin) return false;
  if (SKINS[language]?.includes(skin)) return true;
  if (import.meta.env.MODE !== 'e2e') return false;
  const skins = testSkins();
  return Array.isArray(skins) && skins.includes(skin);
}
