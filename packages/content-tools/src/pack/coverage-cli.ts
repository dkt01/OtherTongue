/**
 * Lists the audio state of a pack. Run it with
 * `npm run content:audio-coverage [-- [--mode strict|alpha] [--items] [--root <content folder>]]`.
 *
 * - It prints the same audio counts as `content:pack` (`formatAudioReport`), then the share of
 *   lesson items with no audio in each unit. The unit rows are information only.
 * - Only `--items` lists the items: one line for each item with an audio slot, with its lesson
 *   (or `dictionary only`) and its clip state: `approved`, the status of its manifest entry,
 *   `no entry` (the key has no manifest entry) or `no key` (the item has no audio key).
 * - Default mode: `alpha`. The content folder defaults to `content/`.
 * - It downloads the approved clips of the pack from the public release assets of
 *   `$GITHUB_REPOSITORY` (default `dkt01/OtherTongue`), because the pack build needs their files.
 *   It writes no file.
 * - Exit code 0, except: 1 when the content has errors, or when `--mode strict` is selected and the
 *   whole pack is above the 5 % no-audio limit of its lesson items (ADR-0006 D6 rule 4, the same
 *   rule as the release check), or has a dialogue line or an audio quiz with no clip. Alpha mode
 *   has no limit. 2 for a bad argument or a missing content folder.
 */
import { existsSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { holdersOf } from '../audio/holders.ts';
import type { Manifest } from '../audio/manifest.ts';
import { publicAsset } from '../audio/release-net.ts';
import { formatError } from '../errors.ts';
import type { Corpus } from '../records.ts';
import { validateContent } from '../validate.ts';
import { fetchClips, formatAudioReport, percent, type NoAudio } from './audio.ts';
import {
  aboveNoAudioLimit,
  audioSlots,
  buildPack,
  compare,
  lessonSlots,
  packClips,
  PackError,
} from './build.ts';
import type { Pack, PackMode } from './format.ts';

const repoRoot = resolve(fileURLToPath(import.meta.url), '../../../../..');
const USAGE =
  'Usage: npm run content:audio-coverage -- [--mode strict|alpha] [--items] [--root <content folder>]';

export interface Args {
  mode: PackMode;
  root: string;
  items: boolean;
}

/** The arguments, or the text of the error that names the bad argument. */
export function parseArgs(argv: string[], defaultRoot: string): Args | { error: string } {
  const args: Args = { mode: 'alpha', root: defaultRoot, items: false };
  for (let i = 0; i < argv.length; i++) {
    const name = argv[i]!;
    const value = argv[i + 1];
    if (name === '--items') args.items = true;
    else if (name === '--mode') {
      if (value !== 'strict' && value !== 'alpha')
        return { error: `--mode needs strict or alpha, not ${value ?? 'nothing'}` };
      args.mode = value;
      i++;
    } else if (name === '--root') {
      if (value === undefined) return { error: '--root needs a folder' };
      args.root = resolve(value);
      i++;
    } else return { error: `unknown argument: ${name}` };
  }
  return args;
}

export interface UnitRow extends NoAudio {
  id: string;
}

export interface ItemRow {
  id: string;
  type: string;
  /** The first lesson of the pack that uses the item. */
  lesson: string | undefined;
  /** `approved`, the manifest status, `no entry` or `no key`. */
  clip: string;
}

export interface Coverage {
  units: UnitRow[];
  /** Lesson items of the whole pack. */
  lesson: NoAudio;
  items: ItemRow[];
}

/** The clip state of one item that has no clip in the pack. */
function clipState(keys: string[] | undefined, entries: Manifest['entries']): string {
  if (keys === undefined || keys.length === 0) return 'no key';
  return keys.map((key) => entries.get(key)?.entry.status ?? 'no entry').join(', ');
}

/** The counts of a built pack. It does no I/O. */
export function coverageOf(
  corpus: Corpus,
  pack: Pack,
  entries: Manifest['entries'] = new Map(),
): Coverage {
  const slots = audioSlots(pack.items);
  const keysOf = new Map(
    holdersOf(corpus)
      .filter((h) => !h.retired)
      .map((h) => [h.id, h.audio]),
  );
  const firstLesson = new Map<string, string>();
  for (const lesson of pack.lessons)
    for (const { id } of lessonSlots(corpus, slots, [lesson]))
      if (!firstLesson.has(id)) firstLesson.set(id, lesson.id);
  const noAudio = (list: { audio?: string }[]): NoAudio => ({
    total: list.length,
    missing: list.filter((slot) => slot.audio === undefined).length,
  });
  const units = pack.units.map((unit) => ({
    id: unit.id,
    ...noAudio(
      lessonSlots(
        corpus,
        slots,
        pack.lessons.filter((lesson) => unit.lessons.includes(lesson.id)),
      ),
    ),
  }));
  const items = [...slots.entries()]
    .sort(([a], [b]) => compare(a, b))
    .map(([id, slot]) => ({
      id,
      type: slot.type,
      lesson: firstLesson.get(id),
      clip: slot.audio !== undefined ? 'approved' : clipState(keysOf.get(id), entries),
    }));
  return { units, lesson: noAudio(lessonSlots(corpus, slots, pack.lessons)), items };
}

/** Exit code of one pack. Strict mode only: the limit of the whole pack, as the release check. */
export function exitCodeOf(mode: PackMode, lesson: NoAudio, stop: string | undefined): number {
  return mode === 'strict' && (stop !== undefined || aboveNoAudioLimit(lesson)) ? 1 : 0;
}

/** The text of one pack: the audio report, the unit rows and, with `items`, the item rows. */
export function formatCoverage(
  packId: string,
  report: Parameters<typeof formatAudioReport>[1],
  coverage: Coverage,
  items: boolean,
): string {
  const lines = [formatAudioReport(packId, report), 'Lesson items with no audio, by unit:'];
  for (const unit of coverage.units)
    lines.push(
      `  ${unit.id}: ${unit.missing} of ${unit.total} (${percent(unit.missing, unit.total)})${aboveNoAudioLimit(unit) ? ', above 5 %' : ''}`,
    );
  if (coverage.units.length === 0) lines.push('  no unit has a lesson in this pack mode');
  if (items)
    for (const item of coverage.items)
      lines.push(`  ${item.id}\t${item.type}\t${item.lesson ?? 'dictionary only'}\t${item.clip}`);
  return lines.join('\n');
}

async function run(argv: string[]): Promise<number> {
  const args = parseArgs(argv, join(repoRoot, 'content'));
  if ('error' in args) {
    console.error(`${args.error}\n${USAGE}`);
    return 2;
  }
  const { mode, root } = args;
  if (!existsSync(root)) {
    console.error(`Content folder not found: ${root}`);
    return 2;
  }
  const { errors, corpus, audio } = validateContent({
    root,
    schemaDir: join(repoRoot, 'content', 'schema', 'v1'),
  });
  if (errors.length > 0) {
    for (const e of errors) console.error(formatError(e));
    return 1;
  }
  const repo = process.env.GITHUB_REPOSITORY ?? 'dkt01/OtherTongue';
  let code = 0;
  for (const language of corpus.languages.map((l) => l.rec.language).sort(compare)) {
    const clips = [...packClips(corpus, language, audio).values()];
    const files = await fetchClips(clips, (tag, name, limit) =>
      publicAsset(repo, tag, name, limit),
    );
    const build = (checkAudio: boolean) =>
      buildPack({
        corpus,
        language,
        version: 1,
        mode,
        audio: { manifest: audio, files },
        checkAudio,
      });
    // A strict build stops on an audio quiz with no clip: print that, and still print the report.
    let stop: string | undefined;
    let built;
    try {
      built = build(true);
      stop = built.releaseStop;
    } catch (e) {
      if (!(e instanceof PackError)) throw e;
      stop = e.message;
      built = build(false);
    }
    const coverage = coverageOf(corpus, built.pack, audio.entries);
    console.log(
      `Pack ${built.pack.packId} (${mode} mode):\n${formatCoverage(built.pack.packId, built.audio, coverage, args.items)}`,
    );
    if (stop !== undefined) console.log(`A release check would stop: ${stop}`);
    code = Math.max(code, exitCodeOf(mode, coverage.lesson, stop));
  }
  return code;
}

// Run only as a program, not when a test imports the module.
if (process.argv[1] !== undefined && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  run(process.argv.slice(2)).then(
    (code) => {
      process.exitCode = code;
    },
    (e: Error) => {
      console.error(e.message);
      process.exitCode = 1;
    },
  );
}
