/**
 * The one strict format check (ADR-0017 section 2, rule 5). The import tool, the content CI job and
 * the pack build call it. It never changes the bytes. It throws `FormatError`.
 *
 * The list of a profile ID never changes. A new list needs a new profile ID, so a file that passed
 * once always passes.
 */
import { check } from './error.ts';
import { checkFlac } from './flac.ts';
import { checkWebm } from './webm.ts';

export { FormatError } from './error.ts';

const PROFILES: Record<string, { extension: string; check: (data: Buffer) => unknown }> = {
  /** `post.master` of a recipe. */
  'flac-16-v1': { extension: 'flac', check: checkFlac },
  /** `profile` of a rendition. */
  'webm-opus-32k-v1': { extension: 'webm', check: checkWebm },
};

/** The file extension of a profile. Throws for a profile with no check. */
export function extensionOf(profile: string): string {
  check(Object.hasOwn(PROFILES, profile), `no format check for the profile ${profile}`);
  return PROFILES[profile]!.extension;
}

/** The profile of a master or rendition file with this name in a `stores/` file. */
export function profileOfName(name: string): string {
  const extension = name.slice(name.lastIndexOf('.') + 1);
  const found = Object.keys(PROFILES).filter((id) => PROFILES[id]!.extension === extension);
  check(found.length === 1, `no one profile for ${name}: take the profile from the entry`);
  return found[0]!;
}

export function checkFormat(data: Uint8Array, profile: string): void {
  extensionOf(profile);
  PROFILES[profile]!.check(Buffer.from(data.buffer, data.byteOffset, data.byteLength));
}
