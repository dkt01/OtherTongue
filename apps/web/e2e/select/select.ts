import { ALL, APP, MAP, NOT_APP, SMOKE } from './map.ts';

/** The specs that run alone, in their own Playwright projects. */
export const TIMING = ['fold-time.spec.ts', 'keyboard-timing.spec.ts', 'tti.spec.ts'];

export interface Selection {
  /** Specs that run in Chromium, Firefox and WebKit. */
  smoke: string[];
  /**
   * Specs that run in Chromium. A smoke spec is not repeated here. A spec of `WEBKIT_ONLY` in map.ts,
   * such as lesson-install.spec.ts, runs in WebKit instead.
   */
  chromium: string[];
  /** Timing specs that run, each in its own project. */
  timing: string[];
  /** Why each part of the selection is there. */
  reasons: string[];
}

const SPEC = /^apps\/web\/e2e\/([^/]+\.spec\.ts)$/;

/** The key of the map that covers a file, if any. */
const mapKey = (file: string) =>
  Object.keys(MAP).find((key) => (key.endsWith('/') ? file.startsWith(key) : file === key));

/**
 * `files` are the changed paths from the repository root. `specs` are the file names of the
 * specs that exist in e2e/.
 */
export function select(files: string[], specs: string[]): Selection {
  const chosen = new Set<string>();
  const reasons: string[] = [];
  let all = false;
  const add = (file: string, names: string[], why: string) => {
    for (const name of names) chosen.add(name);
    reasons.push(`${file}: ${why}`);
  };
  for (const file of files) {
    const spec = SPEC.exec(file)?.[1];
    if (spec) {
      // A deleted spec has nothing to run.
      if (specs.includes(spec)) add(file, [spec], 'changed spec');
      continue;
    }
    const key = mapKey(file);
    // A mapped file counts even if NOT_APP matches it, such as the privacy note.
    if (key === undefined && !APP.some((place) => file.startsWith(place))) continue;
    if (NOT_APP.some((pattern) => pattern.test(file)) && key !== file) continue;
    const mapped = key === undefined ? ALL : MAP[key]!;
    if (mapped === ALL) {
      all = true;
      reasons.push(
        `${file}: ${key === undefined ? 'no entry in the map' : key}, so all Chromium specs`,
      );
    } else add(file, mapped, `${key} selects ${mapped.join(', ')}`);
  }
  if (all) for (const name of specs) if (!TIMING.includes(name)) chosen.add(name);
  const sorted = [...chosen].sort();
  return {
    smoke: SMOKE,
    chromium: sorted.filter((name) => !SMOKE.includes(name) && !TIMING.includes(name)),
    timing: sorted.filter((name) => TIMING.includes(name)),
    reasons,
  };
}
