/**
 * The modes `screen-only` and `add-rendition` (ADR-0017 section 1, rule 8; ADR-0009 section 7.5).
 * They work on entries that exist, so no recipe is rebuilt from the current profile.
 */
import { createHash } from 'node:crypto';
import { existsSync, readFileSync, statSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { audioId } from './key.ts';
import { checkText, MAX_KEYS } from './plan.ts';
import type { Recipe, RenderProfile } from './plan.ts';
import { AudioTool } from './tool.ts';

export type Mode = 'screen-only' | 'add-rendition';

type File = { sha256: string };
export interface Entry {
  id: string;
  recipe: Recipe & { language_id: string };
  master: File;
  renditions: (File & { profile: string })[];
  status: string;
  screening: unknown;
}
export type ReworkProfile = RenderProfile & { encoding: { profile: string } };

const SHA256 = /^[a-f0-9]{64}$/;
/** The largest file of each kind, in bytes (ADR-0009 section 7.4, step 1). */
const MAX_BYTES = { flac: 20_000_000, webm: 2_000_000 };
const DOWNLOAD_MS = 120_000;
const sha256 = (bytes: Uint8Array) => createHash('sha256').update(bytes).digest('hex');

/**
 * The checks of an entry that a mode works on. It must have the canonical file form, so the tool
 * changes nothing else.
 */
function checkEntry(key: string, text: string, entry: Entry, language: string): Entry {
  const bad = (problem: string) => new Error(`The entry of ${key} ${problem}`);
  if (JSON.stringify(entry, null, 2) + '\n' !== text) throw bad('has not the canonical file form');
  const { recipe, master, renditions } = entry;
  if (entry.id !== key || audioId(recipe) !== key)
    throw bad('does not have the hash of its recipe as its key');
  if (recipe.language_id !== language) throw bad('has another language');
  if (
    !Array.isArray(renditions) ||
    renditions.length === 0 ||
    ![master, ...renditions].every((f) => typeof f?.sha256 === 'string' && SHA256.test(f.sha256))
  )
    throw bad('names no valid files');
  // The plan prints these values in the terminal.
  if (!Number.isInteger(recipe.seed) || !/^[\w-]+$/.test(String(recipe.voice?.preset)))
    throw bad('has a bad seed or preset');
  checkText(language, recipe.text, 'sentence', `the entry of ${key}`);
  if (recipe.tts_text !== null) checkText(language, recipe.tts_text, 'tts', `the entry of ${key}`);
  return entry;
}

/**
 * The entries that one mode works on. `root` is the `content` folder of the PR head with its
 * holders and `requests.json`; `entries` maps each key of the head to the text of its entry.
 * An entry that no holder and no request names is skipped. Only a chosen entry gets the full
 * checks, so an old entry that the mode does not take cannot block the run.
 */
export function selectEntries(
  root: string,
  language: string,
  profile: ReworkProfile,
  mode: Mode,
  entries: Map<string, string>,
) {
  const tool = new AudioTool(root, language, profile);
  const held = new Set(
    tool.items.flatMap(({ value }) =>
      [value, ...(value.forms ?? [])].map((holder) => holder.audio?.[0]),
    ),
  );
  const requests = tool.requests.value.requests;
  const items: { id: string; entry: Entry }[] = [];
  const skipped: string[] = [];
  for (const [key, text] of [...entries].sort(([a], [b]) => (a < b ? -1 : 1))) {
    // Not checked yet: an old entry can lack a field.
    const entry = (JSON.parse(text) ?? {}) as Entry;
    const wanted =
      mode === 'screen-only'
        ? entry.status === 'generated' && entry.screening === null
        : !(
            Array.isArray(entry.renditions) &&
            entry.renditions.some((r) => r?.profile === profile.encoding.profile)
          );
    if (!wanted) continue;
    const r = entry.recipe;
    const requested = requests.some(
      (q) =>
        q.text === r?.text &&
        q.tts_text === r.tts_text &&
        q.seed === r.seed &&
        q.preset === r.voice?.preset,
    );
    if (held.has(key) || requested)
      items.push({ id: key, entry: checkEntry(key, text, entry, language) });
    else skipped.push(key);
  }
  if (items.length === 0) throw new Error(`No entry needs ${mode}. Nothing to do.`);
  if (items.length > MAX_KEYS)
    throw new Error(`${items.length} entries. One import holds at most ${MAX_KEYS}.`);
  return { items, skipped };
}

/** The file names that the container needs. */
export function neededFiles(
  items: { entry: Entry }[],
  profile: ReworkProfile,
  mode: Mode,
): string[] {
  return items.flatMap(({ entry }) => {
    const master = `${entry.master.sha256}.flac`;
    if (mode === 'add-rendition') return [master];
    const rendition =
      entry.renditions.find((r) => r.profile === profile.encoding.profile) ?? entry.renditions[0]!;
    return [master, `${rendition.sha256}.webm`];
  });
}

/** The release tag of each asset, from the live `stores/` files. */
export function storeAssets(stores: string[]): Map<string, string> {
  const assets = new Map<string, string>();
  for (const text of stores) {
    const store = JSON.parse(text) as {
      tag: string;
      replaced_by: string | null;
      assets: { name: string }[];
    };
    if (store.replaced_by !== null) continue;
    // The tag and the name become parts of a URL.
    if (!/^audio-[a-z]{2,3}-[0-9]{8}-[0-9]{1,3}$/.test(store.tag))
      throw new Error('A stores file has a bad tag');
    for (const { name } of store.assets)
      if (/^[a-f0-9]{64}\.(flac|webm)$/.test(name)) assets.set(name, store.tag);
  }
  return assets;
}

export interface Sources {
  /** A folder with the files: the host copy, or the output folder of an earlier run. */
  from?: string;
  /** `owner/name` of the repository that has the releases. */
  repo: string;
  assets: Map<string, string>;
  fetch?: typeof fetch;
  /** The time limit of one download. */
  timeoutMs?: number;
}

const tooLarge = (name: string, limit: number) =>
  new Error(`${name} is larger than ${limit / 1_000_000} MB`);

/** Read a response body. Stop as soon as it passes the limit. */
export async function readBody(answer: Response, name: string, limit: number): Promise<Uint8Array> {
  const parts: Uint8Array[] = [];
  let size = 0;
  for await (const part of answer.body ?? []) {
    size += part.length;
    if (size > limit) throw tooLarge(name, limit);
    parts.push(part);
  }
  return Buffer.concat(parts);
}

/**
 * Put each file into the folder `to`, from the local folder or from the release of a live
 * `stores/` file. Each file is checked by its SHA-256, which is its name (ADR-0017 section 1,
 * rule 8). The download needs no credentials: the releases are public.
 */
export async function gatherFiles(names: string[], sources: Sources, to: string): Promise<void> {
  const { from, repo, assets, fetch: get = fetch, timeoutMs = DOWNLOAD_MS } = sources;
  for (const name of new Set(names)) {
    const digest = name.slice(0, 64);
    const local = (from ? [join(from, name), join(from, 'files', name)] : []).find(existsSync);
    const limit = name.endsWith('.flac') ? MAX_BYTES.flac : MAX_BYTES.webm;
    let bytes: Uint8Array;
    if (local) {
      if (statSync(local).size > limit) throw tooLarge(name, limit);
      bytes = readFileSync(local);
    } else {
      const tag = assets.get(name);
      if (!tag)
        throw new Error(
          `No live stores file lists ${name}. Give its folder with the option --from.`,
        );
      const answer = await get(`https://github.com/${repo}/releases/download/${tag}/${name}`, {
        signal: AbortSignal.timeout(timeoutMs),
      });
      if (!answer.ok)
        throw new Error(`The download of ${name} from ${tag} failed: HTTP ${answer.status}`);
      bytes = await readBody(answer, name, limit);
    }
    if (sha256(bytes) !== digest) throw new Error(`${name} does not have its SHA-256`);
    writeFileSync(join(to, name), bytes);
  }
}
