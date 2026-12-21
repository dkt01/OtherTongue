/**
 * Lists every item that has an audio slot, with its clip state, and the share of items with no
 * audio for each unit (ADR-0006 D6 rule 4). Run it with
 * `npm run content:audio-coverage [-- --mode strict|alpha] [--items]`.
 * It reads the content and the audio manifest, and it writes no file.
 */
import { join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { publicAsset } from '../audio/release-net.ts';
import { formatError } from '../errors.ts';
import { lessonRefs } from '../lesson-model.ts';
import { validateContent } from '../validate.ts';
import { fetchClips } from './audio.ts';
import { buildPack, packClips } from './build.ts';
import type { PackMode } from './format.ts';

const repoRoot = resolve(fileURLToPath(import.meta.url), '../../../../..');
const USAGE =
  'Usage: npm run content:audio-coverage -- [--mode strict|alpha] [--items] [--root <content folder>]';
const LIMIT = 0.05;

const percent = (part: number, whole: number) =>
  whole === 0 ? 'n/a' : `${((100 * part) / whole).toFixed(1)} %`;

async function run(argv: string[]): Promise<number> {
  let mode: PackMode = 'alpha';
  let root = join(repoRoot, 'content');
  let listItems = false;
  for (let i = 0; i < argv.length; i++) {
    const name = argv[i];
    if (name === '--items') listItems = true;
    else if (name === '--mode' && (argv[i + 1] === 'strict' || argv[i + 1] === 'alpha'))
      mode = argv[++i] as PackMode;
    else if (name === '--root' && argv[i + 1] !== undefined) root = resolve(argv[++i] as string);
    else {
      console.error(USAGE);
      return 2;
    }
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
  let failed = false;
  for (const language of corpus.languages.map((l) => l.rec.language).sort()) {
    const clips = [...packClips(corpus, language, audio).values()];
    const files = await fetchClips(clips, (tag, name, limit) =>
      publicAsset(repo, tag, name, limit),
    );
    const { pack } = buildPack({
      corpus,
      language,
      version: 1,
      mode,
      audio: { manifest: audio, files },
    });
    // An item has an audio slot when it is an example, a lexeme or a form of a lexeme.
    const slots = new Map<string, { type: string; clip: string | undefined }>();
    for (const item of pack.items) {
      if (item.type === 'example') slots.set(item.id, { type: 'example', clip: item.audio });
      else if (item.type === 'lexeme')
        for (const part of [item, ...(item.forms ?? [])])
          slots.set(part.id, { type: 'lexeme', clip: part.audio });
    }
    console.log(`Pack ${pack.packId} (${mode} mode): ${slots.size} items with an audio slot.`);
    const lessonsById = new Map(corpus.lessons.map(({ rec }) => [rec.id, rec]));
    const unitRows: string[] = [];
    const inLesson = new Map<string, string>();
    for (const unit of pack.units) {
      const ids = new Set<string>();
      for (const lessonId of unit.lessons) {
        const lesson = lessonsById.get(lessonId);
        if (lesson === undefined) continue;
        for (const id of lessonRefs(corpus, lesson)) {
          if (!slots.has(id)) continue;
          ids.add(id);
          inLesson.set(id, lessonId);
        }
      }
      const silent = [...ids].filter((id) => slots.get(id)?.clip === undefined).length;
      const over = ids.size > 0 && silent > ids.size * LIMIT;
      if (over) failed = true;
      unitRows.push(
        `  ${unit.id}: ${silent} of ${ids.size} lesson items with no audio (${percent(silent, ids.size)})${over ? ' ABOVE 5 %' : ''}`,
      );
    }
    console.log(
      unitRows.length > 0 ? unitRows.join('\n') : '  no unit has a lesson in this pack mode',
    );
    const all = [...slots.entries()];
    const noClip = all.filter(([, slot]) => slot.clip === undefined);
    console.log(`  all items: ${noClip.length} of ${all.length} with no clip`);
    console.log(
      `  lesson items: ${[...inLesson.keys()].filter((id) => slots.get(id)?.clip === undefined).length} of ${inLesson.size} with no clip`,
    );
    if (listItems)
      for (const [id, slot] of all.sort(([a], [b]) => (a < b ? -1 : 1)))
        console.log(
          `  ${id}\t${slot.type}\t${inLesson.get(id) ?? 'dictionary only'}\t${slot.clip ?? 'no clip'}`,
        );
  }
  return failed ? 1 : 0;
}

run(process.argv.slice(2)).then(
  (code) => {
    process.exitCode = code;
  },
  (e: Error) => {
    console.error(e.message);
    process.exitCode = 1;
  },
);
