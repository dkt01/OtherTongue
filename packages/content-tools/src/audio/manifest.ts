/**
 * Read the files under `content/audio/` (ADR-0009 section 3). This module checks each file on its
 * own: its place, its canonical form (rule 4.8.4), its kind (rule 4.8.14) and its key (rule 4.8.3).
 * The other check modules read only the files that pass.
 */
import { lstatSync, readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import type { Report } from '../report.ts';
import { audioId } from './key.ts';
import {
  byCodePoint,
  checkShape,
  checkValues,
  ENTRY,
  isSorted,
  OVERRIDES,
  REQUESTS,
  STORE,
  TAKEDOWNS,
  VECTORS,
} from './shape.ts';
import type { Shape } from './shape.ts';

export interface Recipe {
  language_id: string;
  kind: string;
  text: string;
  tts_text: string | null;
  engine: string;
  model: { repo: string; revision: string };
  voice: { preset: string };
  seed: number;
  post: { master: string };
}

export interface Review {
  verdict: 'approve' | 'reject' | 'withdraw';
  reviewer: string;
  batch: string;
  item: string;
  date: string;
  scores?: { correct_sounds: number | null; natural: number | null };
  wrong_sound?: boolean | null;
  master_sha256: string;
  rendition_sha256: string;
}

export interface Entry {
  id: string;
  recipe: Recipe;
  master: { sha256: string; bytes: number; duration_ms: number; sample_rate: number };
  renditions: { profile: string; sha256: string; bytes: number }[];
  rendered: { tool_commit: string };
  screening: { verdict: 'pass' | 'borderline' | 'removed' } | null;
  status: string;
  superseded_by: string | null;
  reviews: Review[];
}

export interface Request {
  text: string;
  tts_text: string | null;
  seed: number;
  preset: string;
}

export interface Placed {
  file: string;
  entry: Entry;
}

/** One file of a release. */
export interface Asset {
  name: string;
  sha256: string;
  bytes: number;
}

export interface Store {
  tag: string;
  language_id: string;
  replaced_by: string | null;
  assets: Asset[];
}

export interface Manifest {
  /** The valid entries by key. */
  entries: Map<string, Placed>;
  /** Keys whose entry file has an error. The other checks do not report them as missing. */
  broken: Set<string>;
  /** The requests of each language. */
  requests: { file: string; language: string; requests: Request[] }[];
  takedowns: Map<string, { file: string; hashes: string[] }>;
  /** The `stores/` files by path. */
  stores: Map<string, { file: string; store: Store }>;
}

const ENTRY_PATH = /^audio\/([a-z]{2,3})\/entries\/([a-f0-9]{2})\/([a-f0-9]{64})\.json$/;
const STORE_PATH = /^audio\/([a-z]{2,3})\/stores\/([a-z0-9-]+)\.json$/;
const LIST_PATH = /^audio\/([a-z]{2,3})\/(requests|overrides|takedowns)\.json$/;
const VECTOR_PATH = 'audio/key-vectors.json';

/** The key in the name of an entry file, or undefined. */
export const entryKeyOf = (path: string): string | undefined => ENTRY_PATH.exec(path)?.[3];

/** Every file under `content/audio/`, as `audio/...` paths. A symbolic link is not followed. */
export function listAudioFiles(root: string, report: Report): string[] {
  const out: string[] = [];
  const walk = (rel: string) => {
    for (const e of readdirSync(join(root, rel), { withFileTypes: true })) {
      const path = `${rel}/${e.name}`;
      if (e.isSymbolicLink()) report.error(path, e.name, '', 'symbolic links are not allowed');
      else if (e.isDirectory()) walk(path);
      else out.push(path);
    }
  };
  let top;
  try {
    top = lstatSync(join(root, 'audio'));
  } catch {
    return out; // no audio folder: nothing to check
  }
  if (top.isDirectory()) walk('audio');
  else report.error('audio', 'audio', '', 'must be a folder, not a file or a symbolic link');
  return out.sort(byCodePoint);
}

function shapeOf(path: string): Shape | undefined {
  if (path === VECTOR_PATH) return VECTORS;
  if (ENTRY_PATH.test(path)) return ENTRY;
  if (STORE_PATH.test(path)) return STORE;
  const list = LIST_PATH.exec(path)?.[2];
  if (list) return list === 'requests' ? REQUESTS : list === 'takedowns' ? TAKEDOWNS : OVERRIDES;
  return undefined;
}

const compareRequests = (a: Request, b: Request) =>
  byCodePoint(a.text, b.text) || a.seed - b.seed || byCodePoint(a.preset, b.preset);

/** The sort orders of the lists that section 3, rule 3 names. */
function checkOrder(path: string, data: unknown): string[] {
  const d = data as {
    assets: { name: string }[];
    requests: Request[];
    overrides: { text: string }[];
    vectors: { name: string }[];
  };
  if (STORE_PATH.test(path) && !isSorted(d.assets, (a, b) => byCodePoint(a.name, b.name)))
    return ['assets must be sorted by name'];
  const list = LIST_PATH.exec(path)?.[2];
  if (list === 'requests' && !isSorted(d.requests, compareRequests))
    return ['requests must be sorted by text, then seed, then preset'];
  if (list === 'overrides') {
    if (!isSorted(d.overrides, (a, b) => byCodePoint(a.text, b.text)))
      return ['overrides must be sorted by text'];
    if (new Set(d.overrides.map((o) => o.text)).size !== d.overrides.length)
      return ['at most one override for each text'];
  }
  if (list === 'takedowns') {
    const hashes = (data as { takedowns: string[] }).takedowns;
    if (new Set(hashes).size !== hashes.length) return ['takedowns must not contain duplicates'];
  }
  if (path === VECTOR_PATH && !isSorted(d.vectors, (a, b) => byCodePoint(a.name, b.name)))
    return ['vectors must be sorted by name'];
  return [];
}

/** The name and folder of a file agree with its content. */
function checkPlace(path: string, data: unknown): { field: string; problem: string }[] {
  const out: { field: string; problem: string }[] = [];
  const same = (field: string, value: string, want: string) => {
    if (value !== want) out.push({ field, problem: `must be "${want}", as the path says` });
  };
  const entry = ENTRY_PATH.exec(path);
  if (entry) {
    const [, language = '', folder = '', key = ''] = entry;
    const e = data as Entry;
    same('id', e.id, key);
    same('recipe.language_id', e.recipe.language_id, language);
    if (!key.startsWith(folder))
      out.push({ field: 'id', problem: 'the folder must be the first 2 characters of the key' });
  }
  const store = STORE_PATH.exec(path);
  if (store) {
    same('language_id', (data as { language_id: string }).language_id, store[1]!);
    same('tag', (data as { tag: string }).tag, store[2]!);
    const assets = (data as { assets: { name: string; sha256: string }[] }).assets;
    assets.forEach((asset, i) => same(`assets[${i}].name`, asset.name.slice(0, 64), asset.sha256));
  }
  const list = LIST_PATH.exec(path);
  if (list) same('language_id', (data as { language_id: string }).language_id, list[1]!);
  return out;
}

/** Check one file. Returns its parsed content if it has no problem. */
function checkAudioFile(path: string, bytes: Buffer, report: Report): unknown {
  const id = (path.split('/').pop() ?? path).replace(/\.json$/, '');
  const before = report.errors.length;
  const fail = (field: string, problem: string) => report.error(path, id, field, problem);
  const shape = shapeOf(path);
  if (!shape) {
    fail(
      '',
      'unexpected file; allowed: key-vectors.json, <language>/entries/<2 characters>/<key>.json, <language>/stores/<tag>.json, <language>/requests.json, <language>/overrides.json, <language>/takedowns.json',
    );
    return undefined;
  }
  let data: unknown;
  try {
    data = JSON.parse(bytes.toString('utf8'));
  } catch (e) {
    fail('', `invalid JSON: ${(e as Error).message}`);
    return undefined;
  }
  if (!Buffer.from(`${JSON.stringify(data, null, 2)}\n`).equals(bytes)) {
    fail(
      '',
      'not in the canonical form: JSON.stringify(value, null, 2) and one line feed, in UTF-8 with no byte order mark (rule 4.8.4)',
    );
  }
  // Rule 4.8.14 comes first: a recording has other recipe fields, so its shape would only confuse.
  const kind = (data as { recipe?: { kind?: unknown } } | null)?.recipe?.kind;
  if (ENTRY_PATH.test(path) && typeof kind === 'string' && kind !== 'tts') {
    fail('recipe.kind', `kind "${kind}" is not allowed; only "tts" is (rule 4.8.14)`);
    return undefined;
  }
  for (const p of checkValues(data)) fail(p.field, p.problem);
  const problems = checkShape(data, shape);
  for (const p of problems) fail(p.field, p.problem);
  if (problems.length === 0) {
    for (const problem of checkOrder(path, data)) fail('', `${problem} (rule 4.8.4)`);
    for (const p of checkPlace(path, data)) fail(p.field, p.problem);
  }
  return report.errors.length === before ? data : undefined;
}

/** Rule 4.8.3: the key equals the hash of the recipe. */
function checkKey(file: string, field: string, key: string, recipe: unknown, report: Report) {
  const want = audioId(recipe);
  if (key !== want) {
    report.error(
      file,
      key,
      field,
      `the key does not equal the hash of the recipe, which is ${want} (rule 4.8.3)`,
    );
  }
}

export function loadManifest(root: string, report: Report): Manifest {
  const manifest: Manifest = {
    entries: new Map(),
    broken: new Set(),
    requests: [],
    takedowns: new Map(),
    stores: new Map(),
  };
  for (const path of listAudioFiles(root, report)) {
    const data = checkAudioFile(path, readFileSync(join(root, path)), report);
    const key = entryKeyOf(path);
    if (data === undefined) {
      if (key) manifest.broken.add(key);
      continue;
    }
    if (key) {
      const entry = data as Entry;
      checkKey(path, 'id', entry.id, entry.recipe, report);
      manifest.entries.set(entry.id, { file: path, entry });
    } else if (path === VECTOR_PATH) {
      const { vectors } = data as { vectors: { recipe: unknown; expected_id: string }[] };
      vectors.forEach((v, i) =>
        checkKey(path, `vectors[${i}].expected_id`, v.expected_id, v.recipe, report),
      );
    } else if (path.endsWith('/requests.json')) {
      const { language_id: language, requests } = data as {
        language_id: string;
        requests: Request[];
      };
      manifest.requests.push({ file: path, language, requests });
    } else if (STORE_PATH.test(path)) {
      manifest.stores.set(path, { file: path, store: data as Store });
    } else if (path.endsWith('/takedowns.json')) {
      const { language_id: language, takedowns: hashes } = data as {
        language_id: string;
        takedowns: string[];
      };
      manifest.takedowns.set(language, { file: path, hashes });
    }
  }
  return manifest;
}
