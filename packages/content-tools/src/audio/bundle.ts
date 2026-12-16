// The audio review bundle (ADR-0009 section 3, rule 10, and rules 4.8.19 and 4.8.20):
// a batch file for git, a listening list for the speaker, and a private map for the human.
import { randomInt } from 'node:crypto';
import {
  existsSync,
  mkdirSync,
  readdirSync,
  readFileSync,
  rmSync,
  statSync,
  writeFileSync,
} from 'node:fs';
import { join, resolve } from 'node:path';
import { loadBatches } from '../batches.ts';
import { sha256 } from '../hash.ts';
import { splitBatch } from './batch.ts';
import { ASKABLE, BATCH_VALUES, choicesFor } from './check-batch-changes.ts';
import { listHtml, listText } from './listening.ts';
import type { ListClip } from './listening.ts';
import { files, read, safePath, textGroup } from './tool.ts';
import type { Entry } from './tool.ts';

const CLIP_FILE = /^([a-f0-9]{64})\.(webm|m4a|ogg|opus)$/;
/** The least distance between the two copies of a pair, as in spikes/tts/generate.py. */
const REPEAT_MIN_GAP = 15;

export interface BundleOptions {
  /** The content folder. */
  root: string;
  language: string;
  /** Audio keys (entry IDs). */
  keys: string[];
  /** A folder with the renditions, each named `<sha256>.<ext>`. Subfolders are searched. */
  store: string;
  /** The output folder. It must not exist or must be empty. */
  outFor: (batchName: string) => string;
  /** The local date for the batch file name, `YYYY-MM-DD`. */
  date: string;
  reviewer?: string;
  /**
   * Keys that are planned replacement candidates (ADR-0009 section 4, rule 6). Only these can
   * join a batch when their text already has an approved entry (ADR-0019 section 5, rule 6).
   * Each one is also in `keys`.
   */
  replacements?: string[];
  /** Returns an integer from 0 to n - 1. Tests replace it. */
  random?: (n: number) => number;
}

export interface Bundle {
  name: string;
  batchFile: string;
  out: string;
  rows: number;
  pairs: number;
  sets: number;
}

interface Clip {
  text: string;
  group: string;
  master: string;
  rendition: string;
  choices: ReturnType<typeof choicesFor>;
  file: { ext: string; data: Uint8Array };
}

interface Row {
  id: string;
  repeat: string;
  clip: Clip;
}

function shuffle<T>(items: T[], random: (n: number) => number): T[] {
  const out = [...items];
  for (let i = out.length - 1; i > 0; i--) {
    const j = random(i + 1);
    [out[i], out[j]] = [out[j]!, out[i]!];
  }
  return out;
}

/** Find the files of a store by name. The name of a stored file is its SHA-256. */
function indexStore(dir: string): Map<string, { path: string; ext: string }> {
  const found = new Map<string, { path: string; ext: string }>();
  for (const entry of readdirSync(dir, { withFileTypes: true, recursive: true })) {
    const match = entry.isFile() ? CLIP_FILE.exec(entry.name) : null;
    if (match) found.set(match[1]!, { path: join(entry.parentPath, entry.name), ext: match[2]! });
  }
  return found;
}

/** Masters in open rows (all four answer cells empty) of the audio batches on disk. */
function openMasters(root: string, batchNames: string[]): Map<string, string> {
  const open = new Map<string, string>();
  for (const name of batchNames) {
    const text = readFileSync(join(root, 'review', `${name}.md`), 'utf8');
    for (const cells of splitBatch(text).rows) {
      if (cells.slice(5).every((c) => c === '')) open.set((cells[1] ?? '').toLowerCase(), name);
    }
  }
  return open;
}

function loadClips(options: BundleOptions, batchNames: string[]): Clip[] {
  const { root, language, keys } = options;
  const dir = join(root, 'audio', language, 'entries');
  safePath(root, dir);
  const entries = new Map<string, Entry>();
  for (const path of files(dir)) {
    const entry = read<Entry>(path);
    entries.set(entry.id, entry);
  }
  const chosen = keys.map((key) => {
    const entry = entries.get(key);
    if (!entry) throw new Error(`No audio entry for key: ${key}`);
    if (!ASKABLE.includes(entry.status))
      throw new Error(`A ${entry.status} entry cannot be reviewed: ${key}`);
    return entry;
  });
  const groupOf = (entry: Entry) => textGroup(String(entry.recipe.text));

  const approvedGroups = new Set(
    [...entries.values()].filter((e) => e.status === 'approved').map(groupOf),
  );
  const replacements = new Set(options.replacements);
  for (const key of replacements) {
    const entry = entries.get(key);
    if (!keys.includes(key) || !entry)
      throw new Error(`A replacement candidate is not in the key list: ${key}`);
    if (entry.status === 'approved' || !approvedGroups.has(groupOf(entry)))
      throw new Error(
        `Not a replacement candidate (it must be not approved, and its text must have an approved clip): ${key}`,
      );
  }

  const open = openMasters(resolve(root), batchNames);
  const openGroups = new Map<string, string>();
  for (const entry of entries.values()) {
    const batch = open.get(entry.master.sha256);
    if (batch) openGroups.set(groupOf(entry), batch);
  }

  if (!existsSync(options.store) || !statSync(options.store).isDirectory())
    throw new Error(`No store folder: ${options.store}`);
  const store = indexStore(options.store);
  const seen = new Set<string>();
  return chosen.map((entry) => {
    const group = groupOf(entry);
    const waiting = openGroups.get(group);
    if (waiting)
      throw new Error(
        `${entry.id}: its text already has an open question in content/review/${waiting}.md`,
      );
    if (entry.status !== 'approved' && approvedGroups.has(group) && !replacements.has(entry.id))
      throw new Error(
        `${entry.id}: its text already has an approved clip. Add it only as a planned replacement, with --replacement`,
      );
    const master = entry.master.sha256;
    if (seen.has(master)) throw new Error(`Two keys have one master: ${entry.id}`);
    seen.add(master);
    const same = chosen.filter((other) => groupOf(other) === group);
    if (same.length > 1 && same.some((other) => other.status === 'approved'))
      throw new Error(
        `An approved clip cannot be in a batch with another clip of the same text: ${entry.id}`,
      );
    const rendition = entry.renditions.at(-1)?.sha256;
    if (!rendition) throw new Error(`No rendition in entry: ${entry.id}`);
    const found = store.get(rendition);
    if (!found) throw new Error(`Not in the store: ${rendition} (key ${entry.id})`);
    const data = readFileSync(found.path);
    if (sha256(data) !== rendition)
      throw new Error(`The stored file does not match its SHA-256: ${found.path}`);
    return {
      text: String(entry.recipe.text),
      group,
      master,
      rendition,
      choices: choicesFor(entry.status, same.length),
      file: { ext: found.ext, data },
    };
  });
}

/** Choose the clips that are heard twice. A clip in a set is never repeated. */
function choosePairs(clips: Clip[], random: (n: number) => number): Set<Clip> {
  if (clips.every((c) => c.choices === 'approve / withdraw')) return new Set();
  const shuffled = (choices: Clip['choices']) =>
    shuffle(
      clips.filter((c) => c.choices === choices),
      random,
    );
  const eligible = [...shuffled('approve / reject'), ...shuffled('approve / withdraw')];
  const floor = BATCH_VALUES.pairFloor;
  if (eligible.length < floor)
    throw new Error(
      `A batch needs ${floor} repeat pairs. Only ${eligible.length} of these clips can repeat (a clip in a set cannot). Add more keys.`,
    );
  return new Set(eligible.slice(0, floor));
}

/** Rows in the batch file. The order is by text, so it says nothing about the listening order. */
function makeRows(batch: string, clips: Clip[], repeated: Set<Clip>): Row[] {
  const sorted = [...clips].sort((a, b) =>
    a.group === b.group ? (a.master < b.master ? -1 : 1) : a.group < b.group ? -1 : 1,
  );
  const rows: Row[] = [];
  const id = () => `${batch}-${String(rows.length + 1).padStart(3, '0')}`;
  for (const clip of sorted) {
    const first: Row = { id: id(), repeat: '', clip };
    rows.push(first);
    if (!repeated.has(clip)) continue;
    const second: Row = { id: id(), repeat: first.id, clip };
    first.repeat = second.id;
    rows.push(second);
  }
  if (rows.length > 999) throw new Error('A batch can have at most 999 rows. Use fewer keys.');
  return rows;
}

/** What the listening order needs from a row. */
export interface OrderRow {
  id: string;
  repeat: string;
  clip: { choices: string; group: string };
}

/**
 * Random listening order. The rows of a set stay together. The two copies of a pair are at least
 * `min(15, floor(rows / 2))` positions apart.
 */
export function listeningOrder<T extends OrderRow>(rows: T[], random: (n: number) => number): T[] {
  const gap = Math.min(REPEAT_MIN_GAP, Math.floor(rows.length / 2));
  const units = new Map<string, T[]>();
  for (const row of rows) {
    const unit = row.clip.choices === 'pick / reject' ? `set ${row.clip.group}` : row.id;
    units.set(unit, [...(units.get(unit) ?? []), row]);
  }
  const farApart = (order: T[]) => {
    const at = new Map(order.map((row, i) => [row.id, i]));
    return order.every((row, i) => row.repeat === '' || Math.abs(at.get(row.repeat)! - i) >= gap);
  };
  for (let attempt = 0; attempt < 1000; attempt++) {
    const order = shuffle([...units.values()], random).flatMap((unit) => shuffle(unit, random));
    if (farApart(order)) return order;
  }
  // Very unlikely, but it cannot fail: one copy of each pair first, the other copy last, in the
  // same pair order. Then each distance is rows - pairs, which is at least half of the rows.
  const pairs = shuffle(
    rows.filter((row) => row.repeat !== '' && row.id < row.repeat),
    random,
  ).map((row) => shuffle([row, rows.find((other) => other.id === row.repeat)!], random));
  const middle = shuffle(
    [...units.values()].filter((unit) => unit[0]!.repeat === ''),
    random,
  ).flatMap((unit) => shuffle(unit, random));
  return [...pairs.map((p) => p[0]!), ...middle, ...pairs.map((p) => p[1]!)];
}

function batchMarkdown(batch: string, reviewer: string, rows: Row[]): string {
  const { correct, natural, pairFloor, noise } = BATCH_VALUES;
  return `# Audio review batch ${batch}

The speaker does not see this file. After this file merges, only the empty answer cells can change ([ADR-0009](../../docs/adr/0009-generated-audio-build-storage-and-pinning.md) section 3, rule 10).

**Batch:** ${batch}
**Reviewer:** ${reviewer}
**Bars:** correct=${correct} natural=${natural}
**Pair floor:** ${pairFloor}
**Noise:** ${noise}

| Row | Master SHA-256 | Rendition SHA-256 | Repeat of | Choices | Your score: correct sounds | Your score: natural | Your answer: wrong sound | Your verdict |
|---|---|---|---|---|---|---|---|---|
${rows.map((r) => `| ${r.id} | ${r.clip.master} | ${r.clip.rendition} | ${r.repeat} | ${r.clip.choices} | | | | |`).join('\n')}
`;
}

function privateMap(language: string, name: string, order: Row[]): string {
  const lines = order.map((row, i) => {
    const [yes, no] = row.clip.choices.split(' / ');
    return `| ${i + 1} | ${row.id} | ${row.clip.text.replace(/\|/g, '\\|')} | ${yes} | ${no} |`;
  });
  return `# PRIVATE map for ${name}

Do not send this file to the speaker. Do not commit it. Keep it until the answers are recorded.

For each clip, find its row in \`content/review/${name}.md\` and fill the four answer cells:

- Correct sounds and natural: her numbers, 1 to 5.
- Wrong sound: \`yes\` or \`no\`.
- Verdict: the word in one of the last two columns below.
- She does not approve, and some or all of the other answers are missing: write \`-\` in each missing cell.
- She approves, but a number or "wrong sound" is missing: ask her. The key tool refuses this approval.
- She gives numbers, but not "approve" or "not approve": ask her.
- No answer, "skip", or no reply to your question: write \`-\` in all four cells.

Fill every row of the file in one PR. Then run:

\`npm run content:audio -- --language ${language} --record ${name} --date <date of her listening session>\`

| Clip | Row | Text | Verdict if she approves | Verdict if she does not approve |
|---|---|---|---|---|
${lines.join('\n')}
`;
}

/** Make the bundle. It checks everything first, so an error writes nothing. */
export function makeBundle(options: BundleOptions): Bundle {
  const { root, language, keys, date } = options;
  const random = options.random ?? ((n: number) => randomInt(n));
  const reviewer = options.reviewer ?? 'ns-1';
  if (!/^[a-z]{2,3}$/.test(language)) throw new Error('Invalid language ID');
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) throw new Error('The date must be YYYY-MM-DD');
  if (!keys.length) throw new Error('No keys');
  const bad = keys.find((k) => !/^[a-f0-9]{64}$/.test(k));
  if (bad !== undefined) throw new Error(`Not an audio key: ${bad}`);
  if (new Set(keys).size !== keys.length) throw new Error('A key is in the list twice');

  const reviewersPath = join(root, 'reviewers.json');
  safePath(root, reviewersPath);
  if (!existsSync(reviewersPath)) throw new Error(`No reviewers file: ${reviewersPath}`);
  const { reviewers } = read<{ reviewers: { id: string; kind: string; languages: string[] }[] }>(
    reviewersPath,
  );
  if (
    !reviewers.some(
      (r) => r.id === reviewer && r.kind === 'native-speaker' && r.languages.includes(language),
    )
  )
    throw new Error(`Not a native speaker for ${language}: ${reviewer}`);

  safePath(root, join(root, 'review'));
  const loaded = loadBatches(root);
  // A file with an error can hide an open question or a used number.
  if (loaded.errors.length)
    throw new Error(
      `Fix the batch files first:\n${loaded.errors.map((e) => `${e.file}: ${e.problem}`).join('\n')}`,
    );
  const batches = [...loaded.set.files.values()].filter((f) => /^A\d+$/.test(f.batch ?? ''));
  const number = Math.max(0, ...batches.map((f) => Number(f.batch!.slice(1)))) + 1;
  const batch = `A${number}`;
  const name = `${date}-audio-batch-${number}`;
  const batchFile = join(root, 'review', `${name}.md`);
  const out = options.outFor(name);

  const clips = loadClips(
    options,
    batches.map((f) => f.name),
  );
  const repeated = choosePairs(clips, random);
  const rows = makeRows(batch, clips, repeated);
  const order = listeningOrder(rows, random);

  const setNumbers = new Map<string, number>();
  const list: ListClip[] = order.map((row, i) => {
    let set: number | null = null;
    if (row.clip.choices === 'pick / reject') {
      set = setNumbers.get(row.clip.group) ?? setNumbers.size + 1;
      setNumbers.set(row.clip.group, set);
    }
    return {
      position: i + 1,
      text: row.clip.text,
      set,
      file: `${String(i + 1).padStart(3, '0')}.${row.clip.file.ext}`,
      data: row.clip.file.data,
    };
  });
  const title = `Telugu listening check, list ${number}`;

  if (existsSync(batchFile)) throw new Error(`The batch file exists: ${batchFile}`);
  // An old map must not change: a list that was sent uses its numbers.
  if (existsSync(out) && readdirSync(out).length)
    throw new Error(`The output folder is not empty: ${out}`);
  const send = join(out, 'send');
  try {
    mkdirSync(join(send, 'clips'), { recursive: true });
    writeFileSync(join(out, 'private-map.md'), privateMap(language, name, order), 'utf8');
    for (const clip of list) writeFileSync(join(send, 'clips', clip.file), clip.data);
    writeFileSync(join(send, 'listening-list.html'), listHtml(title, list), 'utf8');
    writeFileSync(join(send, 'listening-list.txt'), listText(title, list), 'utf8');
    mkdirSync(join(root, 'review'), { recursive: true });
    const markdown = batchMarkdown(batch, reviewer, rows);
    writeFileSync(batchFile, markdown, { encoding: 'utf8', flag: 'wx' });
  } catch (error) {
    // The folder was empty or missing, so all of it is from this run.
    rmSync(out, { recursive: true, force: true });
    throw error;
  }
  return { name, batchFile, out, rows: rows.length, pairs: repeated.size, sets: setNumbers.size };
}
