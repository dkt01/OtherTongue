import { existsSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { escapeControl, formatError } from '../errors.ts';
import { validateContent } from '../validate.ts';
import { buildPack, idsOf, PackError } from './build.ts';
import { readShippedIds, writeShippedIds } from '../shipped-ids.ts';
import type { BuiltPack } from './build.ts';
import { LOCK_FILE, lockProblem, readLock, writeLock } from './lock.ts';
import { removeOtherPacks, writePack } from './write.ts';

const repoRoot = resolve(fileURLToPath(import.meta.url), '../../../../..');
const USAGE =
  'Usage: npm run content:pack [-- --root <content folder>] [--out <folder>] [--bump [--register] | --dev]';
const BUMP =
  'Run "npm run content:pack -- --bump --register" and commit both JSON files (content/pack-version.json and content/shipped-ids.json).';

interface Options {
  root: string;
  out: string;
  /** Give each changed pack the next version, and record it. */
  bump: boolean;
  /** For the dev server: problems are warnings, so that it can start. */
  dev: boolean;
  register: boolean;
}

function parseArgs(argv: string[]): Options | null {
  const options: Options = {
    root: join(repoRoot, 'content'),
    out: join(repoRoot, 'apps', 'web', 'public', 'packs'),
    bump: false,
    dev: false,
    register: false,
  };
  for (let i = 0; i < argv.length; i++) {
    const name = argv[i];
    if (name === '--bump') options.bump = true;
    else if (name === '--register') options.register = true;
    else if (name === '--dev') options.dev = true;
    else if ((name === '--root' || name === '--out') && argv[i + 1] !== undefined) {
      options[name === '--root' ? 'root' : 'out'] = resolve(argv[++i] as string);
    } else return null;
  }
  return (options.bump && options.dev) || (options.register && !options.bump) ? null : options;
}

function main({ root, out, bump, dev, register }: Options): number {
  if (!existsSync(root)) {
    console.error(`Content folder not found: ${root}`);
    return 2;
  }

  // Only validated content goes into a pack. `npm run content:validate` prints the warnings.
  const { errors, corpus } = validateContent({
    root,
    schemaDir: join(repoRoot, 'content', 'schema', 'v1'),
  });
  if (errors.length > 0) {
    for (const e of errors) console.error(formatError(e));
    console.error(`No pack built: the content has ${errors.length} error(s).`);
    return dev ? 0 : 1;
  }

  const languages = corpus.languages.map((l) => l.rec.language).sort();
  if (languages.length === 0) throw new PackError('no language found in the content folder');

  const lock = readLock(root);
  const problems: string[] = [];
  let bumped = false;
  // Build and check every pack before the first write, so that a failure changes nothing.
  const packs: BuiltPack[] = languages.map((language) => {
    const packId = `${language}-core`;
    const entry = lock[packId];
    const built = buildPack({ corpus, language, version: entry?.version ?? 1 });
    const problem = lockProblem(entry, packId, built.contentSha256);
    if (problem === null) return built;
    if (!bump) {
      problems.push(problem);
      return built;
    }
    const version = entry === undefined ? 1 : entry.version + 1;
    lock[packId] = { version, sha256: built.contentSha256 };
    bumped = true;
    return buildPack({ corpus, language, version });
  });

  if (problems.length > 0) {
    for (const p of problems) console.error(`${dev ? 'warning: ' : ''}${p}. ${BUMP}`);
    if (!dev) return 1;
  }
  const shipped = readShippedIds(root);
  const listed = new Set(shipped.map((entry) => entry.id));
  const missing = packs.flatMap((built) =>
    built.pack.items
      .flatMap(idsOf)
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
  if (missing.length > 0) writeShippedIds(root, [...shipped, ...missing]);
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
    process.exitCode = main(options);
  } catch (e) {
    console.error(
      `The pack build failed: ${escapeControl(e instanceof Error ? e.message : String(e))}`,
    );
    if (e instanceof PackError) process.exitCode = options.dev ? 0 : 1;
    else process.exitCode = 2;
  }
}
