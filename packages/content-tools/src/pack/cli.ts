import { execFileSync } from 'node:child_process';
import { existsSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { escapeControl, formatError } from '../errors.ts';
import { validateContent } from '../validate.ts';
import { buildPack, PackError } from './build.ts';
import { writePack } from './write.ts';

const repoRoot = resolve(fileURLToPath(import.meta.url), '../../../../..');
const USAGE =
  'Usage: npm run content:pack [-- --root <content folder>] [--out <folder>] [--version <n>]';

/** The commit time of HEAD in seconds. It grows with each merge and is equal for equal commits. */
function commitTime(): string {
  try {
    return execFileSync('git', ['log', '-1', '--format=%ct'], {
      cwd: repoRoot,
      encoding: 'utf8',
      stdio: ['ignore', 'pipe', 'ignore'],
    }).trim();
  } catch {
    throw new PackError(
      'cannot read the commit time from git; give the pack version with --version or OT_PACK_VERSION',
    );
  }
}

function main(argv: string[]): number {
  let root = join(repoRoot, 'content');
  let out = join(repoRoot, 'apps', 'web', 'public', 'packs');
  let version: string | undefined = process.env.OT_PACK_VERSION || undefined;
  for (let i = 0; i < argv.length; i += 2) {
    const name = argv[i];
    const value = argv[i + 1];
    if (value === undefined || !['--root', '--out', '--version'].includes(name ?? '')) {
      console.error(`Bad argument: ${name}\n${USAGE}`);
      return 2;
    }
    if (name === '--root') root = resolve(value);
    else if (name === '--out') out = resolve(value);
    else version = value;
  }
  if (!existsSync(root)) {
    console.error(`Content folder not found: ${root}`);
    return 2;
  }
  version ??= commitTime();
  if (!/^[1-9][0-9]*$/.test(version)) {
    console.error(`The pack version must be a positive integer.\n${USAGE}`);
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
    return 1;
  }

  const languages = corpus.languages.map((l) => l.rec.language).sort();
  // Build every pack before the first write, so that a failure leaves the old output.
  const packs = languages.map((language) =>
    buildPack({ corpus, language, version: Number(version) }),
  );
  for (const built of packs) {
    writePack(out, built);
    const { packId, itemCount, byteLength } = built.manifest;
    console.log(
      `Pack ${packId} version ${version}: ${itemCount} item(s), ${byteLength} bytes, ${built.leftOut.length} left out.`,
    );
    if (itemCount === 0) {
      console.log(
        `warning: pack ${packId} is empty. Only agent-checked and native-verified items ship.`,
      );
    }
  }
  return 0;
}

try {
  process.exitCode = main(process.argv.slice(2));
} catch (e) {
  console.error(
    `The pack build failed: ${escapeControl(e instanceof Error ? e.message : String(e))}`,
  );
  process.exitCode = e instanceof PackError ? 1 : 2;
}
