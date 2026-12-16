/**
 * The offline checks of an output folder of the render container (ADR-0017 section 3, step 1;
 * ADR-0009 section 7.4, step 1, and section 7.5). This module never writes or uploads a file.
 *
 * The folder is not trusted. The trusted values are the caller's: the recipes rebuilt with the
 * profile of the tool commit, the entries and the takedown lists of main and of the PR head.
 */
import { lstatSync, readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { isDeepStrictEqual } from 'node:util';
import { Report } from '../report.ts';
import { MAX_ASSETS } from './check-stores.ts';
import { SCREENING_STATUS } from './check-status.ts';
import { checkFlac } from './format/flac.ts';
import { checkFormat, extensionOf } from './format/index.ts';
import { checkWebm } from './format/webm.ts';
import { GIT_ID, sha256 } from './hash.ts';
import { audioId } from './key.ts';
import { loadManifest } from './manifest.ts';
import type { Asset, Entry, Store } from './manifest.ts';
import { MAX_KEYS } from './plan.ts';

export type ImportMode = 'render' | 'screen-only' | 'add-rendition';

/** The file that the import tool itself puts in the output folder. No check reads it as data. */
export const RELEASE_FILE = 'release.json';
/** The largest file that the render can write. */
const MAX_FILE = 16 * 1024 * 1024;
const MAX_JSON = 4 * 1024 * 1024;
/** SHA256SUMS, plan.json, the files, one entry for each key and the draft stores file. */
const MAX_FILES = 2 + MAX_ASSETS + MAX_KEYS + 1;
/** Far above 450 keys of real clips. The checks hold the files in memory. */
const MAX_TOTAL = 2 ** 31;
/** Each path that a render writes. `checkImport` then fixes the language. */
const OUTPUT_PATH =
  /^(SHA256SUMS|plan\.json|files\/[a-f0-9]{64}\.(flac|webm)|content\/audio\/[a-z]{2,3}\/(entries\/[a-f0-9]{2}\/[a-f0-9]{64}|stores\/audio-[a-z]{2,3}-[0-9]{8}-[0-9]{1,3})\.json)$/;
/** How far the rendition can differ in length from its master, in ms (the codec pre-skip). */
const LENGTH_SLACK_MS = 60;

export interface Plan {
  mode: ImportMode;
  language_id: string;
  tool_commit: string;
  pr: number;
  head_sha: string;
  items: { id: string }[];
}

export interface Trusted {
  /** `profile` of an added rendition: `encoding.profile` of the trusted profile. */
  encoding: string;
  /**
   * `render`: the rebuilt recipe of each requested key with no entry. Else: the entry on the PR
   * head of each key that the mode can take.
   */
  items: ReadonlyMap<string, unknown>;
  /** Each master SHA-256 of an entry on main or on the PR head. */
  masters: ReadonlySet<string>;
  takedowns: ReadonlySet<string>;
}

export type { Asset };

export interface Import {
  plan: Plan;
  /** The entries by their path under `content/`, as the bytes of the file. */
  entries: Map<string, Buffer>;
  /** The files to release, sorted by name. Empty for `screen-only`. */
  assets: Asset[];
}

/**
 * The files of the output, without `release.json`. It never follows a link. It checks the names,
 * the number and the sizes of all files before it reads one.
 */
function filesBelow(root: string): Map<string, Buffer> {
  if (!lstatSync(root).isDirectory()) throw new Error('The output must be a real directory');
  const paths: string[] = [];
  let total = 0;
  const walk = (folder: string) => {
    for (const entry of readdirSync(join(root, folder), { withFileTypes: true })) {
      const path = folder ? `${folder}/${entry.name}` : entry.name;
      if (entry.isDirectory()) walk(path);
      else if (!entry.isFile()) throw new Error(`Not a regular file: ${path}`);
      else if (path !== RELEASE_FILE) {
        if (!OUTPUT_PATH.test(path)) throw new Error(`Unexpected file in the output: ${path}`);
        const { size } = lstatSync(join(root, path));
        if (size > (path.endsWith('.json') ? MAX_JSON : MAX_FILE))
          throw new Error(`Too large: ${path}`);
        total += size;
        if (paths.push(path) > MAX_FILES || total > MAX_TOTAL)
          throw new Error('The output has too many files, or too many bytes');
      }
    }
  };
  walk('');
  return new Map(paths.map((path) => [path, readFileSync(join(root, path))]));
}

/** Each file is in SHA256SUMS with its hash, and each name of the list is a file. */
function checkSums(files: ReadonlyMap<string, Buffer>): void {
  const expected = new Map<string, string>();
  const sums = files.get('SHA256SUMS');
  if (!sums) throw new Error('Missing file: SHA256SUMS');
  for (const line of sums.toString('utf8').split('\n').filter(Boolean)) {
    const match = /^([a-f0-9]{64}) {2}([^\r\n]+)$/.exec(line);
    if (!match || match[2] === 'SHA256SUMS' || expected.has(match[2]!))
      throw new Error('Invalid SHA256SUMS');
    expected.set(match[2]!, match[1]!);
  }
  for (const [path, bytes] of files) {
    if (path === 'SHA256SUMS') continue;
    if (expected.get(path) !== sha256(bytes)) throw new Error(`Missing or wrong SHA-256: ${path}`);
    expected.delete(path);
  }
  if (expected.size) throw new Error('SHA256SUMS names missing files');
}

/** `plan.json` of the output folder. The caller needs it before it can rebuild the recipes. */
export function readPlan(text: string): Plan {
  const plan = JSON.parse(text) as Plan;
  if (
    !['render', 'screen-only', 'add-rendition'].includes(plan.mode) ||
    !/^[a-z]{2,3}$/.test(plan.language_id) ||
    !GIT_ID.test(plan.tool_commit) ||
    !GIT_ID.test(plan.head_sha) ||
    !Number.isSafeInteger(plan.pr) ||
    plan.pr < 1 ||
    !Array.isArray(plan.items) ||
    plan.items.length < 1 ||
    plan.items.length > MAX_KEYS
  )
    throw new Error('Invalid plan.json');
  const ids = new Set<string>();
  for (const item of plan.items) {
    if (!/^[a-f0-9]{64}$/.test(item?.id) || ids.has(item.id))
      throw new Error('Invalid or duplicate key in plan.json');
    ids.add(item.id);
  }
  return plan;
}

function checkStatus(entry: Entry): void {
  if (entry.status !== SCREENING_STATUS[entry.screening?.verdict ?? 'null'])
    throw new Error(`Status does not match screening: ${entry.id}`);
}

/** The file of `files/` that an entry names, after the checks of hash, size, format and takedown. */
function checkAsset(
  files: ReadonlyMap<string, Buffer>,
  file: { sha256: string; bytes: number },
  profile: string,
  takedowns: ReadonlySet<string>,
): { asset: Asset; bytes: Buffer } {
  if (takedowns.has(file.sha256)) throw new Error(`A file is taken down: ${file.sha256}`);
  const name = `${file.sha256}.${extensionOf(profile)}`;
  const bytes = files.get(`files/${name}`);
  if (!bytes) throw new Error(`Missing file: files/${name}`);
  if (sha256(bytes) !== file.sha256 || bytes.length !== file.bytes)
    throw new Error(`Wrong hash or size: ${name}`);
  checkFormat(bytes, profile);
  return { asset: { name, sha256: file.sha256, bytes: file.bytes }, bytes };
}

function checkRendered(
  entry: Entry,
  plan: Plan,
  trusted: Trusted,
  files: ReadonlyMap<string, Buffer>,
): Asset[] {
  if (!isDeepStrictEqual(trusted.items.get(entry.id), entry.recipe))
    throw new Error(`The recipe differs from the rebuilt recipe: ${entry.id}`);
  if (entry.rendered.tool_commit !== plan.tool_commit)
    throw new Error(`Wrong tool commit: ${entry.id}`);
  if (entry.reviews.length !== 0 || entry.superseded_by !== null)
    throw new Error(`A new entry has no review and no successor: ${entry.id}`);
  checkStatus(entry);
  if (trusted.masters.has(entry.master.sha256))
    throw new Error(`The master is already in an entry: ${entry.id}`);
  if (entry.renditions.length !== 1 || entry.renditions[0]!.profile !== trusted.encoding)
    throw new Error(`A new entry has one rendition of the current profile: ${entry.id}`);
  const master = checkAsset(files, entry.master, entry.recipe.post.master, trusted.takedowns);
  const rendition = checkAsset(files, entry.renditions[0]!, trusted.encoding, trusted.takedowns);
  const { sampleRate, samples } = checkFlac(master.bytes);
  const ms = (samples * 1000) / sampleRate;
  if (entry.master.sample_rate !== sampleRate || Math.abs(entry.master.duration_ms - ms) > 1)
    throw new Error(`The sample rate or duration differs from the master: ${entry.id}`);
  if (Math.abs(checkWebm(rendition.bytes).durationMs - ms) > LENGTH_SLACK_MS)
    throw new Error(`The rendition and the master differ in length: ${entry.id}`);
  return [master.asset, rendition.asset];
}

/** `screen-only`: `screening` and `status` of a `generated` entry change, and nothing else. */
function checkScreened(entry: Entry, old: Entry): void {
  if (old.status !== 'generated' || old.screening !== null || entry.screening === null)
    throw new Error(`screen-only takes a generated entry and adds its screening: ${entry.id}`);
  checkStatus(entry);
  if (!isDeepStrictEqual({ ...entry, screening: null, status: 'generated' }, old))
    throw new Error(`screen-only changes only screening and status: ${entry.id}`);
}

/** `add-rendition`: one rendition of the current profile is added, and nothing else changes. */
function checkAdded(
  entry: Entry,
  old: Entry,
  trusted: Trusted,
  files: ReadonlyMap<string, Buffer>,
): Asset[] {
  const added = entry.renditions.at(-1);
  if (
    !added ||
    added.profile !== trusted.encoding ||
    old.renditions.some((r) => r.profile === trusted.encoding) ||
    !isDeepStrictEqual({ ...entry, renditions: entry.renditions.slice(0, -1) }, old)
  )
    throw new Error(`add-rendition adds one rendition of the current profile: ${entry.id}`);
  const { asset, bytes } = checkAsset(files, added, trusted.encoding, trusted.takedowns);
  if (Math.abs(checkWebm(bytes).durationMs - entry.master.duration_ms) > LENGTH_SLACK_MS)
    throw new Error(`The rendition and the master differ in length: ${entry.id}`);
  return [asset];
}

/** The draft `stores/` file lists exactly the files of the entries. */
function checkDraft(stores: Store[], assets: Asset[], language: string): void {
  if (stores.length !== (assets.length ? 1 : 0)) throw new Error('Expected one store for assets');
  const [store] = stores;
  if (!store) return;
  if (
    store.language_id !== language ||
    store.replaced_by !== null ||
    !isDeepStrictEqual(store.assets, assets)
  )
    throw new Error('The draft stores file does not list exactly the files of the entries');
}

export function checkImport(root: string, trusted: Trusted): Import {
  const files = filesBelow(root);
  checkSums(files);
  const planFile = files.get('plan.json');
  if (!planFile) throw new Error('Missing file: plan.json');
  const plan = readPlan(planFile.toString('utf8'));
  // The content files are of the language of the plan.
  const folder = `content/audio/${plan.language_id}/`;
  for (const path of files.keys())
    if (path.startsWith('content/') && !path.startsWith(folder))
      throw new Error(`Unexpected file in the output: ${path}`);

  const report = new Report();
  const manifest = loadManifest(join(root, 'content'), report);
  if (report.errors.length)
    throw new Error(
      `An output entry or store does not match its schema: ${report.errors[0]!.file}: ${report.errors[0]!.problem}`,
    );

  const planned = new Set(plan.items.map((item) => item.id));
  const entries = new Map<string, Buffer>();
  const assets = new Map<string, Asset>();
  const masters = new Set<string>();
  for (const [key, { file, entry }] of manifest.entries) {
    const clip = entry;
    if (!planned.has(key)) throw new Error(`The key is not in the plan: ${key}`);
    if (clip.recipe.language_id !== plan.language_id || audioId(clip.recipe) !== key)
      throw new Error(`Wrong language or key: ${key}`);
    const old = trusted.items.get(key) as Entry | undefined;
    if (!old) throw new Error(`The key is not requested, or its entry exists: ${key}`);
    let used: Asset[] = [];
    if (plan.mode === 'render') {
      if (masters.has(clip.master.sha256)) throw new Error(`Two entries share a master: ${key}`);
      masters.add(clip.master.sha256);
      used = checkRendered(clip, plan, trusted, files);
    } else if (plan.mode === 'screen-only') checkScreened(clip, old);
    else used = checkAdded(clip, old, trusted, files);
    for (const asset of used) assets.set(asset.name, asset);
    entries.set(file, files.get(`content/${file}`)!);
  }
  if (entries.size === 0) throw new Error('The output has no entry');
  for (const path of files.keys())
    if (path.startsWith('files/') && !assets.has(path.slice(6)))
      throw new Error(`Unreferenced asset: ${path}`);
  const sorted = [...assets.keys()].sort().map((name) => assets.get(name)!);
  checkDraft(
    [...manifest.stores.values()].map(({ store }) => store),
    sorted,
    plan.language_id,
  );
  return { plan, entries, assets: sorted };
}
