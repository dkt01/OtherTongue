/**
 * The audio of a pack (ADR-0009 section 10, as ADR-0017 sections 4 to 6 change it). Only a
 * rendition of an `approved` entry that an `approve` record names ships, in both pack modes. The
 * build takes each file from a live `stores/` file and checks its size, its SHA-256 and its format.
 */
import { approvedRenditions } from '../audio/check-status.ts';
import { takenDown } from '../audio/check-takedowns.ts';
import { checkFormat, extensionOf } from '../audio/format/index.ts';
import { sha256 } from '../audio/hash.ts';
import type { Entry, Manifest } from '../audio/manifest.ts';
import type { ClipStatus } from '../lesson-states.ts';
import { PACK_ATTRIBUTION } from './format.ts';

/** The rendition profile of a pack (ADR-0006 D7). */
export const PACK_PROFILE = 'webm-opus-32k-v1';
export const CREDITS_PATH = 'credits.txt';

/** The credit line of `spikes/tts/samples/NOTICE.md`, word for word (ADR-0006 D10 rule 1). */
export const PARLER_CREDIT =
  'Telugu audio generated with Indic Parler-TTS by AI4Bharat, IIT Madras (https://huggingface.co/ai4bharat/indic-parler-tts), licensed under Apache-2.0, based on Parler-TTS by Hugging Face. Training data includes GLOBE (CC0), Rasa, IndicVoices and IndicVoices-R (AI4Bharat, CC BY 4.0), SYSPIN/LIMMITS (SPIRE Lab, IISc, CC BY 4.0) and the Indic TTS database: COPYRIGHT 2016 TTS Consortium, TDIL, MeitY, represented by Hema A Murthy & S Umesh, Department of Computer Science and Engineering and Electrical Engineering, IIT Madras. Other Tongue generated the audio from its own text. No endorsement is implied. Provided without warranty.';

/** A clip that a pack ships, and where its file is. */
export interface PackClip {
  /** Relative to the folder of the pack version. */
  path: string;
  sha256: string;
  byteLength: number;
  /** The live `stores/` file that lists it. */
  tag: string;
  name: string;
  synthetic: true;
  /** `<engine>:<model repo>@<model revision>:<preset ID>` (ADR-0009 section 10, rule 6). */
  generator: string;
}

/** The recipe fields that the key type does not name. The entry schema requires them. */
type FullRecipe = Entry['recipe'] & {
  engine: string;
  model: { repo: string; revision: string };
};

/** The status of each key, for the lesson states (ADR-0010 section 6). */
export const clipStatusOf =
  (manifest: Manifest): ClipStatus =>
  (key) =>
    manifest.entries.get(key)?.entry.status;

/**
 * The clip of each of these keys that ships, by key. A key with no entry, or with an entry that is
 * not `approved`, has no clip. A problem with an approved clip stops the build.
 */
export function clipsOf(
  manifest: Manifest,
  language: string,
  keys: Iterable<string>,
): Map<string, PackClip> {
  const taken = takenDown(manifest);
  const stored = new Map<string, string>();
  for (const { store } of manifest.stores.values()) {
    if (store.language_id !== language || store.replaced_by !== null) continue;
    for (const { name } of store.assets) stored.set(name, store.tag);
  }
  const clips = new Map<string, PackClip>();
  for (const key of [...new Set(keys)].sort()) {
    const entry = manifest.entries.get(key)?.entry;
    if (entry?.status !== 'approved') continue;
    const fail = (problem: string): never => {
      throw new Error(`clip ${key}: ${problem}`);
    };
    const files = [entry.master.sha256, ...entry.renditions.map((r) => r.sha256)];
    if (files.some((hash) => taken.has(hash))) fail('a file of the entry is taken down');
    const heard = new Set(approvedRenditions(entry));
    const rendition =
      entry.renditions.find((r) => r.profile === PACK_PROFILE && heard.has(r.sha256)) ??
      fail(`no approve record names a ${PACK_PROFILE} rendition`);
    const name = `${rendition.sha256}.${extensionOf(PACK_PROFILE)}`;
    const recipe = entry.recipe as FullRecipe;
    // The only engine with an approved credit line (ADR-0006 D10).
    if (recipe.engine !== 'parler-tts') fail(`no credit line for the engine ${recipe.engine}`);
    clips.set(key, {
      path: `audio/${name}`,
      sha256: rendition.sha256,
      byteLength: rendition.bytes,
      tag: stored.get(name) ?? fail(`no live stores file lists ${name}`),
      name,
      synthetic: true,
      generator: `${recipe.engine}:${recipe.model.repo}@${recipe.model.revision}:${recipe.voice.preset}`,
    });
  }
  return clips;
}

/** Gives the bytes of one release asset, and at most `limit` bytes. */
export type FetchAsset = (tag: string, name: string, limit: number) => Promise<Uint8Array>;

const PARALLEL = 8;

/** Download each clip once, and check it. The result is by SHA-256. */
export async function fetchClips(
  clips: Iterable<PackClip>,
  fetchAsset: FetchAsset,
): Promise<Map<string, Uint8Array>> {
  const queue = [...new Map([...clips].map((clip) => [clip.sha256, clip])).values()];
  const files = new Map<string, Uint8Array>();
  let next = 0;
  const worker = async () => {
    while (next < queue.length) {
      const clip = queue[next++]!;
      const bytes = await fetchAsset(clip.tag, clip.name, clip.byteLength);
      if (bytes.byteLength !== clip.byteLength) throw new Error(`wrong size: ${clip.name}`);
      if (sha256(bytes) !== clip.sha256) throw new Error(`wrong SHA-256: ${clip.name}`);
      checkFormat(bytes, PACK_PROFILE);
      files.set(clip.sha256, bytes);
    }
  };
  await Promise.all(Array.from({ length: PARALLEL }, worker));
  return files;
}

/** The credits file of a pack with audio (ADR-0006 D10 rule 2). */
export const creditsFile = (): Buffer =>
  Buffer.from(`${PARLER_CREDIT}\n\n${PACK_ATTRIBUTION}\n`, 'utf8');

/** The no-audio count of one line (ADR-0018 section 6, rule 2). */
export interface NoAudio {
  total: number;
  missing: number;
}

export interface AudioReport {
  lesson: NoAudio;
  dictionary: NoAudio;
  /** The number of entries of the language in each state. */
  states: Record<string, number>;
  /** Screened entries that failed, or that the speaker gave 2 or less for "correct sounds". */
  bad: number;
  rejected: number;
}

export function entryCounts(
  manifest: Manifest | undefined,
  language: string,
): Pick<AudioReport, 'states' | 'bad' | 'rejected'> {
  const entries = [...(manifest?.entries.values() ?? [])]
    .map(({ entry }) => entry)
    .filter((entry) => entry.recipe.language_id === language);
  const states: Record<string, number> = {};
  for (const { status } of entries) states[status] = (states[status] ?? 0) + 1;
  const bad = entries.filter(
    (e) =>
      e.status === 'screen-failed' || e.reviews.some((r) => (r.scores?.correct_sounds ?? 5) <= 2),
  ).length;
  return { states, bad, rejected: states.rejected ?? 0 };
}

const percent = (part: number, total: number): string =>
  total === 0 ? '0.0 %' : `${((100 * part) / total).toFixed(1)} %`;

export function formatAudioReport(packId: string, report: AudioReport): string {
  const line = (name: string, { missing, total }: NoAudio) =>
    `  ${name} items with no audio: ${missing} of ${total} (${percent(missing, total)})`;
  const total = Object.values(report.states).reduce((sum, n) => sum + n, 0);
  const states = Object.entries(report.states)
    .sort(([a], [b]) => (a < b ? -1 : 1))
    .map(([state, n]) => `${n} ${state}`);
  return [
    `Audio of pack ${packId}:`,
    line('lesson', report.lesson),
    line('dictionary', report.dictionary),
    `  clips by state: ${states.join(', ') || 'none'}; bad ${percent(report.bad, total)}, rejected ${percent(report.rejected, total)}`,
  ].join('\n');
}
