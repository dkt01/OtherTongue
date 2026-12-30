import { existsSync, readFileSync } from 'node:fs';
import { formatLessonStates } from '../lesson-states.ts';
import type { PackMode } from './format.ts';
import { checkRelease, recordOverrides } from './release.ts';
import { join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { escapeControl, formatError } from '../errors.ts';
import { validateContent } from '../validate.ts';
import { buildPack, packClips, PackError, shippedIdsOf } from './build.ts';
import { publicAsset } from '../audio/release-net.ts';
import { fetchClips, formatAudioReport } from './audio.ts';
import { readShippedIds, writeShippedIds } from '../shipped-ids.ts';
import type { BuiltPack } from './build.ts';
import { LOCK_FILE, lockProblem, readLock, writeLock } from './lock.ts';
import { removeOtherPacks, writePack } from './write.ts';

const repoRoot = resolve(fileURLToPath(import.meta.url), '../../../../..');
const USAGE =
  'Usage: npm run content:pack [-- --root <content folder>] [--out <folder>] [--mode strict|alpha] [--previous-manifest <file>] [--new-pack <pack id>] [--after-g3] [--override-lesson <id>] [--allow-audio-gap] [--bump [--register] [--advance] | --dev]';
const BUMP =
  'Run "npm run content:pack -- --bump --register" and commit both JSON files (content/pack-version.json and content/shipped-ids.json).';

interface Options {
  root: string;
  out: string;
  /** Give each changed pack the next version, and record it. */
  bump: boolean;
  advance: boolean;
  /** For the dev server: problems are warnings, so that it can start. */
  dev: boolean;
  register: boolean;
  mode: PackMode;
  previous: string[];
  /** Packs that have no released manifest yet. */
  newPacks: string[];
  afterG3: boolean;
  overrides: string[];
  allowAudioGap: boolean;
}

function parseArgs(argv: string[]): Options | null {
  const options: Options = {
    root: join(repoRoot, 'content'),
    out: join(repoRoot, 'apps', 'web', 'public', 'packs'),
    bump: false,
    advance: false,
    dev: false,
    register: false,
    mode: 'strict',
    previous: [],
    newPacks: [],
    afterG3: false,
    overrides: [],
    allowAudioGap: false,
  };
  for (let i = 0; i < argv.length; i++) {
    const name = argv[i];
    if (name === '--mode' && argv[i + 1] !== undefined) {
      const mode = argv[++i];
      if (mode !== 'strict' && mode !== 'alpha') {
        console.error(`unknown --mode '${mode}': use strict or alpha`);
        return null;
      }
      options.mode = mode;
    } else if (name === '--previous-manifest' && argv[i + 1] !== undefined)
      options.previous.push(resolve(argv[++i] as string));
    else if (name === '--new-pack' && argv[i + 1] !== undefined)
      options.newPacks.push(argv[++i] as string);
    else if (name === '--after-g3') options.afterG3 = true;
    else if (name === '--allow-audio-gap') options.allowAudioGap = true;
    else if (name === '--override-lesson' && argv[i + 1] !== undefined)
      options.overrides.push(argv[++i] as string);
    else if (name === '--bump') options.bump = true;
    else if (name === '--register') options.register = true;
    else if (name === '--advance') options.advance = true;
    else if (name === '--dev') options.dev = true;
    else if ((name === '--root' || name === '--out') && argv[i + 1] !== undefined) {
      options[name === '--root' ? 'root' : 'out'] = resolve(argv[++i] as string);
    } else return null;
  }
  const strictOnly = options.afterG3 || options.overrides.length > 0 || options.allowAudioGap;
  if (options.mode === 'alpha' && strictOnly) {
    console.error('--after-g3, --override-lesson and --allow-audio-gap need strict mode');
    return null;
  }
  return (options.bump && options.dev) || ((options.register || options.advance) && !options.bump)
    ? null
    : options;
}

async function main({
  root,
  out,
  bump,
  advance,
  dev,
  register,
  mode,
  previous,
  newPacks,
  afterG3,
  overrides,
  allowAudioGap,
}: Options): Promise<number> {
  if (!existsSync(root)) {
    console.error(`Content folder not found: ${root}`);
    return 2;
  }

  // Only validated content goes into a pack. `npm run content:validate` prints the warnings.
  const { errors, corpus, lessons, audio } = validateContent({
    root,
    schemaDir: join(repoRoot, 'content', 'schema', 'v1'),
  });
  if (errors.length > 0) {
    for (const e of errors) console.error(formatError(e));
    console.error(`No pack built: the content has ${errors.length} error(s).`);
    return dev ? 0 : 1;
  }

  console.log(formatLessonStates(lessons));
  const languages = corpus.languages.map((l) => l.rec.language).sort();
  if (languages.length === 0) throw new PackError('no language found in the content folder');

  // A clip is the same in both modes, so each file is downloaded once.
  const clips = languages.flatMap((language) => [...packClips(corpus, language, audio).values()]);
  const repo = process.env.GITHUB_REPOSITORY ?? 'dkt01/OtherTongue';
  const files = await fetchClips(clips, (tag, name, limit) =>
    publicAsset(repo, tag, name, limit),
  ).catch((e: Error) => {
    throw new PackError(`cannot get the audio: ${e.message}`);
  });

  const lock = readLock(root);
  const problems: string[] = [];
  let bumped = false;
  // Only a build that gets a release check can ship, so only it has the limits of a shipped pack.
  const releaseCheck =
    previous.length > 0 || newPacks.length > 0 || afterG3 || overrides.length > 0;
  // Build and check every pack before the first write, so that a failure changes nothing.
  const allModes: BuiltPack[] = [];
  const packs: BuiltPack[] = languages.map((language) => {
    const packId = `${language}-core`;
    const entry = lock[packId];
    // The lock needs both hashes, so an alpha run also builds the strict pack. The audio guard
    // runs only when strict mode is selected: it must not stop an alpha build. So the lock can
    // hold the hash of a strict pack that a strict build refuses.
    const make = (version: number, packMode: PackMode) =>
      buildPack({
        corpus,
        language,
        version,
        mode: packMode,
        audio: { manifest: audio, files },
        checkAudio: mode === 'strict',
        allowAudioGap,
        shipLimits: releaseCheck,
      });
    let strict = make(entry?.version ?? 1, 'strict');
    let alpha = make(entry?.version ?? 1, 'alpha');
    const problem = lockProblem(entry, packId, strict.contentSha256, alpha.contentSha256);
    if ((problem !== null || advance) && bump) {
      const version = entry === undefined ? 1 : entry.version + 1;
      lock[packId] = { version, sha256: strict.contentSha256, alphaSha256: alpha.contentSha256 };
      bumped = true;
      strict = make(version, 'strict');
      alpha = make(version, 'alpha');
    } else if (problem !== null) problems.push(problem);
    allModes.push(strict, alpha);
    return mode === 'strict' ? strict : alpha;
  });

  if (releaseCheck) {
    const prior: unknown[] = previous.map((path) => JSON.parse(readFileSync(path, 'utf8')));
    checkRelease(packs, corpus, prior, afterG3, overrides, newPacks);
    if (overrides.length > 0) console.log(`Lesson removal overrides: ${overrides.join(', ')}`);
    recordOverrides(packs, overrides);
  }

  if (problems.length > 0) {
    for (const p of problems) console.error(`${dev ? 'warning: ' : ''}${p}. ${BUMP}`);
    if (!dev) return 1;
  }
  const shipped = readShippedIds(root);
  const listed = new Set(shipped.map((entry) => entry.id));
  const missing = (register ? allModes : packs).flatMap((built) =>
    shippedIdsOf(built.pack)
      .filter((id) => !listed.has(id))
      .map((id) => ({
        id,
        first_pack: { packId: built.pack.packId, version: built.pack.version },
      })),
  );
  if (missing.length > 0 && !register) {
    console.error(
      `${dev ? 'warning: ' : ''}shipped-ids.json does not list: ${missing.map((entry) => entry.id).join(', ')}. Run "npm run content:pack -- --bump --register" and commit both JSON files.`,
    );
    return dev ? 0 : 1;
  }
  if (bumped) writeLock(root, lock);
  if (missing.length > 0) {
    const unique = new Map(missing.map((entry) => [entry.id, entry]));
    writeShippedIds(root, [...shipped, ...unique.values()]);
  }
  if (register) return 0;

  removeOtherPacks(
    out,
    packs.map((b) => b.manifest.packId),
  );
  for (const built of packs) {
    writePack(out, built);
    const { packId, version, itemCount, byteLength } = built.manifest;
    const reasons = new Map<string, number>();
    for (const { reason } of built.leftOut) reasons.set(reason, (reasons.get(reason) ?? 0) + 1);
    const left = [...reasons].map(([reason, n]) => `${n} ${reason}`).join(', ') || 'none';
    console.log(
      `Pack ${packId} version ${version}: ${itemCount} item(s), ${byteLength} bytes. Left out: ${left}.`,
    );
    for (const festival of built.festivalsLeftOut) {
      console.log(
        `Festival left out of pack ${packId}: ${festival.id} (not shipped: ${festival.because.join(', ')})`,
      );
    }
    console.log(formatAudioReport(packId, built.audio));
    if (built.releaseStop !== undefined) {
      console.log(`warning: a release check would stop: ${escapeControl(built.releaseStop)}`);
    }
    if (itemCount === 0) {
      console.log(
        `warning: pack ${packId} is empty. Only agent-checked and native-verified items ship.`,
      );
    }
  }
  if (bumped) console.log(`Wrote ${LOCK_FILE}. Commit it with the content change.`);
  return 0;
}

const options = parseArgs(process.argv.slice(2));
if (options === null) {
  console.error(`Bad arguments.\n${USAGE}`);
  process.exitCode = 2;
} else {
  try {
    process.exitCode = await main(options);
  } catch (e) {
    console.error(
      `The pack build failed: ${escapeControl(e instanceof Error ? e.message : String(e))}`,
    );
    if (e instanceof PackError) process.exitCode = options.dev ? 0 : 1;
    else process.exitCode = 2;
  }
}
