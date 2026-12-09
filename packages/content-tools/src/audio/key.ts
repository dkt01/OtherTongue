import { sha256 } from '../hash.ts';

/** Serialize a JSON value with RFC 8785 property ordering and string rules. */
export function canonicalize(value: unknown): string {
  if (value === null || typeof value === 'boolean') return JSON.stringify(value);
  if (typeof value === 'number') {
    if (!Number.isSafeInteger(value)) throw new Error('Recipe numbers must be safe integers');
    return JSON.stringify(value);
  }
  if (typeof value === 'string') {
    if (/[\uD800-\uDBFF](?![\uDC00-\uDFFF])|(?<![\uD800-\uDBFF])[\uDC00-\uDFFF]/u.test(value)) {
      throw new Error('Recipe strings must not contain lone surrogates');
    }
    if (value.normalize('NFC') !== value) throw new Error('Recipe strings must be NFC');
    return JSON.stringify(value);
  }
  if (Array.isArray(value)) return `[${value.map(canonicalize).join(',')}]`;
  if (typeof value === 'object') {
    const object = value as Record<string, unknown>;
    if (Object.getPrototypeOf(object) !== Object.prototype) throw new Error('Expected JSON object');
    return `{${Object.keys(object)
      .sort()
      .map((key) => `${canonicalize(key)}:${canonicalize(object[key])}`)
      .join(',')}}`;
  }
  throw new Error('Expected a JSON value');
}

/** Compute the stable audio ID for a recipe. */
export const audioId = (recipe: unknown): string => sha256(canonicalize(recipe));
