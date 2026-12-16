/** Fixtures for the audio validator tests (ADR-0009 section 4). No audio file is written. */
import { createHash } from 'node:crypto';
import { audioId } from '../src/audio/key.ts';
import { FILES, rec, runTree, validTree } from './helpers.ts';
import type { Json, Tree } from './helpers.ts';

export const sha = (seed: string): string => createHash('sha256').update(seed).digest('hex');

export const RECIPE_BASE = {
  key_version: 1,
  language_id: 'te',
  kind: 'tts',
  text: '',
  tts_text: null,
  text_prep: 'te-final-stop-v1',
  engine: 'parler-tts',
  model: {
    repo: 'ai4bharat/indic-parler-tts',
    revision: '660bc53c64ae83150613264111708a0465211237',
    text_encoder: {
      repo: 'google/flan-t5-large',
      revision: '0613663d0d48ea86ba8cb3d7a44f0f65dc596a2a',
    },
  },
  runtime: { python: '3.11', torch: '2.6.0' },
  voice: { preset: 'te-lalitha-v1', speaker: 'Lalitha', description: 'Lalitha speaks Telugu.' },
  seed: 0,
  generation: { do_sample: false },
  post: { trim: 'trim-40db-100ms-v1', loudness: 'example', master: 'flac-16-v1' },
};

export interface Clip {
  id: string;
  /** The path of the entry under `content/`. */
  path: string;
  entry: Json;
}

interface ClipOptions {
  seed?: number;
  status?: string;
  ttsText?: string | null;
  language?: string;
}

/** A valid entry for a text. `seed` gives a second entry (and key) for the same text. */
export function makeClip(text: string, options: ClipOptions = {}): Clip {
  const seed = options.seed ?? 0;
  const language = options.language ?? 'te';
  const recipe = {
    ...RECIPE_BASE,
    language_id: language,
    text,
    tts_text: options.ttsText ?? null,
    seed,
  };
  const id = audioId(recipe);
  const entry: Json = {
    id,
    recipe,
    master: {
      sha256: sha(`master ${text} ${seed} ${language}`),
      bytes: 52114,
      duration_ms: 960,
      sample_rate: 24000,
    },
    renditions: [
      { profile: 'webm-opus-32k-v1', sha256: sha(`rendition ${text} ${seed}`), bytes: 3120 },
    ],
    rendered: {
      date: '2026-12-20',
      tool_commit: 'a'.repeat(64),
      image_digest: `sha256:${'b'.repeat(64)}`,
      toolchain: { ffmpeg: '7.0', arch: 'x86_64' },
    },
    screening: {
      profile: 'screen-v1',
      asr: { repo: 'vasista22/whisper-telugu-medium', revision: 'b'.repeat(40) },
      transcript: text,
      cer: '0.00',
      flags: [],
      verdict: 'pass',
    },
    status: options.status ?? 'screened',
    superseded_by: null,
    reviews: [],
  };
  return { id, path: `audio/${language}/entries/${id.slice(0, 2)}/${id}.json`, entry };
}

export const masterOf = (clip: Clip): string => (clip.entry.master as { sha256: string }).sha256;
export const renditionOf = (clip: Clip): string =>
  (clip.entry.renditions as { sha256: string }[])[0]!.sha256;

/** A review record for a row of a batch. */
export function review(
  clip: Clip,
  batch: string,
  item: string,
  verdict = 'approve',
  scores: [number, number] = verdict === 'approve' ? [5, 4] : [2, 4],
): Json {
  const base = { verdict, reviewer: 'ns-1', batch, item, date: '2026-12-27' };
  const hashes = { master_sha256: masterOf(clip), rendition_sha256: renditionOf(clip) };
  if (verdict === 'withdraw') return { ...base, ...hashes };
  return {
    ...base,
    scores: { correct_sounds: scores[0], natural: scores[1] },
    wrong_sound: false,
    ...hashes,
  };
}

/** The stores file of a clip that lists its master and renditions. */
export function storeClip(tree: Tree, clip: Clip): void {
  const language = (clip.entry.recipe as { language_id: string }).language_id;
  const tag = `audio-${language}-20261220-1`;
  const path = `audio/${language}/stores/${tag}.json`;
  const old = tree.get(path) as { assets: Json[] } | undefined;
  const assets = [
    ...(old?.assets ?? []),
    { name: `${masterOf(clip)}.flac`, sha256: masterOf(clip), bytes: 52114 },
    ...(clip.entry.renditions as { sha256: string; bytes: number }[]).map((r) => ({
      name: `${r.sha256}.webm`,
      sha256: r.sha256,
      bytes: r.bytes,
    })),
  ];
  const byName = new Map(assets.map((a) => [String((a as Json).name), a]));
  tree.set(path, {
    tag,
    language_id: language,
    replaced_by: null,
    assets: [...byName.keys()].sort().map((name) => byName.get(name)!),
  });
}

/** Put a clip in the tree, and optionally give it to a holder (a record file of the tree). */
export function addClip(tree: Tree, clip: Clip, holders: string[] = []): Clip {
  tree.set(clip.path, clip.entry);
  storeClip(tree, clip);
  for (const file of holders) rec(tree, file).audio = [clip.id];
  return clip;
}

/** The clip of the lexeme te-kannu. */
export function kannuClip(tree: Tree, options: ClipOptions = {}): Clip {
  return addClip(tree, makeClip(String(rec(tree, FILES.kannu).script), options), [FILES.kannu]);
}

export const HEADER =
  '**Bars:** correct=4 natural=3\n**Pair floor:** 3\n**Noise:** 2/3\n\n| Row | Master SHA-256 | Rendition SHA-256 | Repeat of | Choices | Your score: correct sounds | Your score: natural | Your answer: wrong sound | Your verdict |\n|---|---|---|---|---|---|---|---|---|\n';

export type Answer = [string, string, string, string];

export interface Row {
  id: string;
  clip: Clip;
  repeat?: string;
  choices?: string;
  /** The four answer cells. */
  answer?: Answer;
}

/** An audio batch file with the current values of ADR-0006 D4. */
export function batchFile(batch: string, rows: Row[], reviewer = 'ns-1'): string {
  const cells = rows.map(
    (r) =>
      `| ${r.id} | ${masterOf(r.clip)} | ${renditionOf(r.clip)} | ${r.repeat ?? ''} | ${r.choices ?? 'approve / reject'} | ${(r.answer ?? ['', '', '', '']).join(' | ')} |`,
  );
  return `**Batch:** ${batch}\n**Reviewer:** ${reviewer}\n${HEADER}${cells.join('\n')}\n`;
}

export const rowId = (batch: string, n: number) => `${batch}-${String(n).padStart(3, '0')}`;

/** One repeat pair for each clip. The rows of clip i are 2i+1 and 2i+2. */
export function pairRows(
  batch: string,
  clips: Clip[],
  answers?: (Answer | undefined)[],
  start = 0,
): Row[] {
  return clips.flatMap((clip, i) => {
    const a = rowId(batch, start + 2 * i + 1);
    const b = rowId(batch, start + 2 * i + 2);
    return [
      { id: a, clip, repeat: b, answer: answers?.[i] },
      { id: b, clip, repeat: a, answer: answers?.[i] },
    ];
  });
}

export const APPROVE: Answer = ['5', '4', 'no', 'approve'];
export const REJECT: Answer = ['2', '4', 'no', 'reject'];

export const NAME = '2026-12-27-audio-batch-1';

/** Texts for the clips that pad a batch to the pair floor. The tree holds no item with them. */
export const FILLERS = ['చేప', 'పండు', 'ఇల్లు', 'పాలు', 'నీరు', 'గాలి'];

export interface Scenario {
  /** The first clip is the one that te-kannu holds. */
  clips: Clip[];
  name: string;
  batch: string;
}

/**
 * Three clips (te-kannu and two fillers) with an audio batch file of three repeat pairs. With
 * `answers`, the file is answered. With `records`, the entries have their review records and
 * the status that follows from them. That is the tree after the PR that records the answers.
 */
export function scenario(
  tree: Tree,
  options: {
    answers?: Answer;
    records?: boolean;
    name?: string;
    batch?: string;
    texts?: string[];
    status?: string;
  } = {},
): Scenario {
  const name = options.name ?? NAME;
  const batch = options.batch ?? 'A1';
  const texts = options.texts ?? FILLERS.slice(0, 2);
  const first = kannuClip(tree, { status: options.status });
  const clips = [
    first,
    ...texts.map((text) => addClip(tree, makeClip(text, { status: options.status }))),
  ];
  const answer = options.answers;
  tree.set(
    `review/${name}.md`,
    batchFile(
      batch,
      pairRows(
        batch,
        clips,
        clips.map(() => answer),
      ),
    ),
  );
  if (options.records) {
    const verdict = answer?.[3] ?? 'approve';
    const status = verdict === 'approve' ? 'approved' : 'rejected';
    clips.forEach((clip, i) => {
      clip.entry.reviews = [review(clip, name, rowId(batch, 2 * i + 1), verdict)];
      clip.entry.status = status;
      tree.set(clip.path, clip.entry);
    });
  }
  return { clips, name, batch };
}

/** The errors of a tree, as `file: id: field: problem` lines. */
export function audioErrors(tree: Tree): string[] {
  return runTree(tree).errors.map((e) => `${e.file}: ${e.id}: ${e.field}: ${e.problem}`);
}

/** Give the record of `file` a clip of its own `script`, and put the entry in the tree. */
export function giveClip(tree: Tree, file: string, options: ClipOptions = {}): Clip {
  const record = rec(tree, file);
  return addClip(tree, makeClip(String(record.script), options), [file]);
}

/** The clip of the lexeme te-kannu, as it is in the valid tree. */
export const kannuEntry = (): Clip => makeClip(String(rec(validTree(), FILES.kannu).script));

/** Put the entry of te-kannu in the tree, with no holder. The test sets `audio` later. */
export const withKannuEntry = (tree: Tree): void => void addClip(tree, kannuEntry());
