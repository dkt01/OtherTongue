const CORE = String.raw`(0|[1-9]\d*)\.(0|[1-9]\d*)\.(0|[1-9]\d*)`;
const RELEASE = new RegExp(`^${CORE}$`);
// The app version can have a pre-release or build suffix. It does not count here.
const WITH_SUFFIX = new RegExp(`^${CORE}(?:[-+][0-9A-Za-z.+-]+)?$`);

function parts(version: string, pattern: RegExp): number[] | undefined {
  const numbers = pattern.exec(version)?.slice(1).map(Number);
  return numbers?.every(Number.isSafeInteger) ? numbers : undefined;
}

/** True if an app of version `app` can read a pack that asks for `minAppVersion`. */
export function supportsApp(minAppVersion: unknown, app: string): boolean {
  if (typeof minAppVersion !== 'string') return false;
  const min = parts(minAppVersion, RELEASE);
  const own = parts(app, WITH_SUFFIX);
  if (!min || !own) return false;
  const first = min.findIndex((n, i) => n !== own[i]);
  return first === -1 || min[first]! < own[first]!;
}
