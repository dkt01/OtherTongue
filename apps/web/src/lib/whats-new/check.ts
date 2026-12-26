/**
 * The rules of the release text file `releases.json` (docs/specs/whats-new.md section 2). A test
 * runs this check, so `npm test` fails on a bad file. The app does not import it.
 */
import { compareReleases, RELEASE_VERSION } from '../events/release';

/** One entry of `releases.json`: the changes of one release that a user can see. */
export interface ReleaseText {
  version: string;
  items: string[];
}

const MIN_ITEMS = 2;
const MAX_ITEMS = 5;
const MAX_ITEM_LENGTH = 140;
/** The same characters are correct as plain text in the app and in Markdown. No Telugu script. */
const ITEM = /^[A-Z][A-Za-z0-9 .,:;'"()!?%/-]*\.$/;
const WEB_ADDRESS = /:\/\/|www\./i;

function itemErrors(item: unknown, where: string): string[] {
  if (typeof item !== 'string') return [`${where} is not a text`];
  const errors: string[] = [];
  if (item.length > MAX_ITEM_LENGTH) {
    errors.push(`${where} has more than ${MAX_ITEM_LENGTH} characters`);
  }
  if (!ITEM.test(item)) {
    errors.push(`${where} must start with a capital, end with a period and use plain characters`);
  }
  if (item.includes('  ')) errors.push(`${where} has two spaces together`);
  if (WEB_ADDRESS.test(item)) errors.push(`${where} has a web address`);
  return errors;
}

/** What is wrong with the content of the file. An empty list means that the file is correct. */
export function releaseFileErrors(data: unknown): string[] {
  if (!Array.isArray(data)) return ['the file is not a list'];
  const errors: string[] = [];
  let previous: string | null = null;
  for (const [index, entry] of (data as unknown[]).entries()) {
    const where = `entry ${index + 1}`;
    if (typeof entry !== 'object' || entry === null || Array.isArray(entry)) {
      errors.push(`${where} is not an object`);
      continue;
    }
    const { version, items, ...others } = entry as Record<string, unknown>;
    for (const field of Object.keys(others)) errors.push(`${where} has the field "${field}"`);

    if (typeof version !== 'string' || !RELEASE_VERSION.test(version)) {
      errors.push(`${where} has no correct version`);
    } else {
      if (previous !== null && compareReleases(version, previous) >= 0) {
        errors.push(`${where}: version ${version} is not lower than ${previous}`);
      }
      previous = version;
    }

    if (!Array.isArray(items) || items.length < MIN_ITEMS || items.length > MAX_ITEMS) {
      errors.push(`${where} does not have ${MIN_ITEMS} to ${MAX_ITEMS} items`);
    }
    if (Array.isArray(items)) {
      errors.push(...items.flatMap((item, i) => itemErrors(item, `${where}, item ${i + 1}`)));
    }
  }
  return errors;
}
