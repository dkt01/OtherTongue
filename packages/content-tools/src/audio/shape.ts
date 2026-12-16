/**
 * The fixed form of the JSON files under `content/audio/` (ADR-0009 section 3, rules 3 and 4):
 * the fields, their types and their key order, and the order of the sorted lists.
 */
import { GIT_ID } from './hash.ts';

export type Shape =
  | { type: 'string'; pattern?: RegExp; nullable?: boolean }
  | { type: 'int'; min?: number; max?: number; nullable?: boolean }
  | { type: 'bool'; nullable?: boolean }
  /** The key order of `fields` is the key order of the file. */
  | { type: 'object'; fields: Record<string, Shape>; optional?: string[]; nullable?: boolean }
  | { type: 'list'; of: Shape; max?: number; nullable?: boolean }
  /** An object with no fixed keys. Its keys are sorted. */
  | { type: 'map'; nullable?: boolean };

export interface ShapeProblem {
  field: string;
  problem: string;
}

const str: Shape = { type: 'string' };
const int: Shape = { type: 'int', min: 0 };
const hex: Shape = { type: 'string', pattern: /^[a-f0-9]{64}$/ };
const language: Shape = { type: 'string', pattern: /^[a-z]{2,3}$/ };
const TAG = /^audio-[a-z]{2,3}-[0-9]{8}-[0-9]{1,3}$/;
const tag: Shape = { type: 'string', pattern: TAG };
const seed: Shape = { type: 'int', min: 0, max: 99 };
const score: Shape = { type: 'int', min: 1, max: 5, nullable: true };
const obj = (fields: Record<string, Shape>, optional?: string[]): Shape => ({
  type: 'object',
  fields,
  optional,
});
const list = (of: Shape): Shape => ({ type: 'list', of });
const oneOf = (...values: string[]): Shape => ({
  type: 'string',
  pattern: new RegExp(`^(${values.join('|')})$`),
});

export const STATUSES = [
  'generated',
  'screen-failed',
  'screen-borderline',
  'screened',
  'approved',
  'rejected',
  'superseded',
  'withdrawn',
];

const model = obj({ repo: str, revision: str });
const matching = (pattern: RegExp): Shape => ({ type: 'string', pattern });
/** A screening result names its ASR model: a Hugging Face repository and commit. */
const asr = obj({
  repo: matching(/^[\w.-]{1,96}\/[\w.-]{1,96}$/),
  revision: matching(GIT_ID),
});
/** The flags of `tools/tts/screening.py`. */
const FLAGS = [
  'duration-ratio',
  'encode-check-failed',
  'long-trailing-silence',
  'low-peak',
  'near-silent',
  'very-short',
];

export const RECIPE: Shape = obj({
  key_version: int,
  language_id: language,
  kind: str,
  text: str,
  tts_text: { type: 'string', nullable: true },
  text_prep: str,
  engine: str,
  model: obj({ repo: str, revision: str, text_encoder: model }),
  runtime: { type: 'map' },
  voice: obj({ preset: str, speaker: str, description: str }),
  seed,
  generation: { type: 'map' },
  post: obj({ trim: str, loudness: str, master: str }),
});

const review = obj(
  {
    verdict: oneOf('approve', 'reject', 'withdraw'),
    reviewer: str,
    batch: str,
    item: str,
    date: str,
    scores: obj({ correct_sounds: score, natural: score }),
    wrong_sound: { type: 'bool', nullable: true },
    master_sha256: hex,
    rendition_sha256: hex,
  },
  // A withdraw record has neither. `check-status.ts` checks which record must have them.
  ['scores', 'wrong_sound'],
);

export const ENTRY: Shape = obj({
  id: hex,
  recipe: RECIPE,
  master: obj({ sha256: hex, bytes: int, duration_ms: int, sample_rate: int }),
  renditions: list(obj({ profile: str, sha256: hex, bytes: int })),
  rendered: obj({
    date: matching(/^[0-9]{4}-[0-9]{2}-[0-9]{2}$/),
    tool_commit: matching(GIT_ID),
    image_digest: matching(/^sha256:[a-f0-9]{64}$/),
    toolchain: obj({
      ffmpeg: matching(/^[\w.+~-]{1,32}$/),
      arch: matching(/^\w{1,16}$/),
    }),
  }),
  screening: {
    ...(obj({
      profile: matching(/^[a-z0-9-]{1,32}$/),
      asr,
      // What the ASR model heard: no control character, and a bounded length.
      transcript: matching(/^(?:[^\p{Cc}]|[\t\n]){0,2000}$/u),
      cer: matching(/^[0-9]{1,4}\.[0-9]{2}$/),
      flags: { type: 'list', of: oneOf(...FLAGS), max: FLAGS.length },
      verdict: oneOf('pass', 'borderline', 'removed'),
    }) as Extract<Shape, { type: 'object' }>),
    nullable: true,
  },
  status: oneOf(...STATUSES),
  superseded_by: { type: 'string', pattern: /^[a-f0-9]{64}$/, nullable: true },
  reviews: list(review),
});

export const STORE: Shape = obj({
  tag,
  language_id: language,
  replaced_by: { type: 'string', pattern: TAG, nullable: true },
  assets: list(
    obj({
      name: { type: 'string', pattern: /^[a-f0-9]{64}\.(flac|webm)$/ },
      sha256: hex,
      bytes: int,
    }),
  ),
});

export const REQUESTS: Shape = obj({
  language_id: language,
  requests: list(
    obj({ text: str, tts_text: { type: 'string', nullable: true }, seed, preset: str }),
  ),
});

export const TAKEDOWNS: Shape = obj({ language_id: language, takedowns: list(hex) });

export const OVERRIDES: Shape = obj({
  language_id: language,
  overrides: list(obj({ text: str, seed, preset: str })),
});

export const VECTORS: Shape = obj({
  vectors: list(obj({ name: str, recipe: RECIPE, expected_id: hex })),
});

/** Compare by Unicode code point (not by UTF-16 code unit). */
export function byCodePoint(a: string, b: string): number {
  const x = Array.from(a, (c) => c.codePointAt(0)!);
  const y = Array.from(b, (c) => c.codePointAt(0)!);
  for (let i = 0; i < Math.min(x.length, y.length); i++) {
    if (x[i] !== y[i]) return x[i]! - y[i]!;
  }
  return x.length - y.length;
}

export const isSorted = <T>(items: T[], compare: (a: T, b: T) => number): boolean =>
  items.every((item, i) => i === 0 || compare(items[i - 1]!, item) <= 0);

const isObject = (v: unknown): v is Record<string, unknown> =>
  typeof v === 'object' && v !== null && !Array.isArray(v);

const join = (path: string, key: string) => (path ? `${path}.${key}` : key);

/** Rule 4.8.4: every string (also a key) is NFC, and every number is an integer. */
export function checkValues(value: unknown, path = ''): ShapeProblem[] {
  const bad = (problem: string) => [{ field: path, problem }];
  if (typeof value === 'string') {
    return value.normalize('NFC') === value ? [] : bad('text must be NFC (rule 4.8.4)');
  }
  if (typeof value === 'number') {
    return Number.isSafeInteger(value) ? [] : bad('every number must be an integer (rule 4.8.4)');
  }
  if (Array.isArray(value)) return value.flatMap((v, i) => checkValues(v, `${path}[${i}]`));
  if (!isObject(value)) return [];
  return Object.entries(value).flatMap(([key, v]) => [
    ...(key.normalize('NFC') === key ? [] : bad('a key must be NFC (rule 4.8.4)')),
    ...checkValues(v, join(path, key)),
  ]);
}

/** In a free object, keys are sorted at every level, and so is each list of strings. */
function checkMap(value: unknown, path: string): ShapeProblem[] {
  if (Array.isArray(value)) {
    const strings = value.every((v): v is string => typeof v === 'string');
    return [
      ...(strings && !isSorted(value, byCodePoint)
        ? [{ field: path, problem: 'a list of strings must be sorted by code point' }]
        : []),
      ...value.flatMap((v, i) => checkMap(v, `${path}[${i}]`)),
    ];
  }
  if (!isObject(value)) return [];
  const keys = Object.keys(value);
  return [
    ...(isSorted(keys, byCodePoint)
      ? []
      : [{ field: path, problem: 'the keys must be sorted by code point' }]),
    ...keys.flatMap((key) => checkMap(value[key], join(path, key))),
  ];
}

/** The fields, types and key order of `value`. */
export function checkShape(value: unknown, shape: Shape, path = ''): ShapeProblem[] {
  const bad = (problem: string) => [{ field: path, problem }];
  if (value === null) return shape.nullable ? [] : bad('must not be null');
  switch (shape.type) {
    case 'string':
      if (typeof value !== 'string') return bad('must be a string');
      return shape.pattern && !shape.pattern.test(value)
        ? bad(`value does not match the pattern ${String(shape.pattern)}`)
        : [];
    case 'int':
      if (!Number.isSafeInteger(value)) return bad('must be an integer');
      return (value as number) < (shape.min ?? -Infinity) ||
        (value as number) > (shape.max ?? Infinity)
        ? bad('number is out of range')
        : [];
    case 'bool':
      return typeof value === 'boolean' ? [] : bad('must be true or false');
    case 'map':
      return isObject(value) ? checkMap(value, path) : bad('must be an object');
    case 'list': {
      if (!Array.isArray(value)) return bad('must be a list');
      if (value.length > (shape.max ?? Infinity)) return bad('the list is too long');
      const items = value.flatMap((v, i) => checkShape(v, shape.of, `${path}[${i}]`));
      const strings = shape.of.type === 'string' && items.length === 0;
      return strings && !isSorted(value as string[], byCodePoint)
        ? bad('a list of strings must be sorted by code point')
        : items;
    }
    case 'object': {
      if (!isObject(value)) return bad('must be an object');
      const problems: ShapeProblem[] = [];
      const known = Object.keys(shape.fields);
      for (const key of Object.keys(value)) {
        if (!known.includes(key))
          problems.push({ field: join(path, key), problem: 'unknown field' });
      }
      for (const key of known) {
        if (Object.hasOwn(value, key)) {
          problems.push(...checkShape(value[key], shape.fields[key]!, join(path, key)));
        } else if (!shape.optional?.includes(key)) {
          problems.push({ field: join(path, key), problem: 'missing field' });
        }
      }
      const order = Object.keys(value).filter((key) => known.includes(key));
      if (!isSorted(order, (a, b) => known.indexOf(a) - known.indexOf(b))) {
        problems.push({
          field: path,
          problem: `wrong key order; the order is ${known.join(', ')} (rule 4.8.4)`,
        });
      }
      return problems;
    }
  }
}
