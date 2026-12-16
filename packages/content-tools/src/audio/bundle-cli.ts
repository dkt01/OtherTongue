// npm run content:audio-bundle -- --language <id> --store <folder> (<key>... | --keys-file <file>)
// Writes a review batch into content/review/, and the listening list and private map into a
// git-ignored folder.
import { existsSync, readFileSync } from 'node:fs';
import { isAbsolute, join, relative, resolve } from 'node:path';
import { DEFAULT_OUT, repoRoot } from '../review/map.ts';
import { makeBundle } from './bundle.ts';

const USAGE =
  'Usage: npm run content:audio-bundle -- --language <id> --store <folder> (<key>... | --keys-file <file>) [--replacement <key>]... [--reviewer <role id>] [--out <folder>] [--root <content folder>]';

/** A guess for one clip, to see if a list fits in one session. */
const SECONDS_PER_CLIP = 30;
const SESSION_MINUTES = 40;

function inside(dir: string, folder: string): boolean {
  const rel = relative(folder, dir);
  return rel === '' || (!rel.startsWith('..') && !isAbsolute(rel));
}

/** The local date, not the UTC date (docs/factory.md rule 11). */
function today(): string {
  const d = new Date();
  const two = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${two(d.getMonth() + 1)}-${two(d.getDate())}`;
}

try {
  const keys: string[] = [];
  const flags = new Map<string, string>();
  const replacements: string[] = [];
  const argv = process.argv.slice(2);
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i]!;
    if (/^--(language|store|keys-file|reviewer|out|root)$/.test(a) && argv[i + 1] !== undefined)
      flags.set(a.slice(2), argv[++i]!);
    else if (a === '--replacement' && argv[i + 1] !== undefined) replacements.push(argv[++i]!);
    else if (!a.startsWith('--')) keys.push(a);
    else throw new Error(`Unknown argument: ${a}\n${USAGE}`);
  }
  const keysFile = flags.get('keys-file');
  if (keysFile) {
    if (!existsSync(resolve(keysFile))) throw new Error(`No keys file: ${resolve(keysFile)}`);
    keys.push(...readFileSync(resolve(keysFile), 'utf8').split(/\s+/).filter(Boolean));
  }
  // A replacement candidate is in the batch, also when the key list does not name it.
  keys.push(...new Set(replacements.filter((k) => !keys.includes(k))));
  const language = flags.get('language');
  const store = flags.get('store');
  if (!language || !store || !keys.length) throw new Error(USAGE);
  const root = resolve(flags.get('root') ?? join(repoRoot, 'content'));
  const out = flags.get('out');
  const outFor = (name: string) => {
    const dir = out ? resolve(out) : join(DEFAULT_OUT, name);
    // The private map must not get into git.
    if (inside(dir, root)) throw new Error('Do not write the bundle into the content folder.');
    if (inside(dir, repoRoot) && !inside(dir, DEFAULT_OUT))
      throw new Error(`In the repository, write the bundle only under ${DEFAULT_OUT}.`);
    return dir;
  };
  const bundle = makeBundle({
    root,
    language,
    keys,
    store: resolve(store),
    outFor,
    date: today(),
    reviewer: flags.get('reviewer'),
    replacements,
  });
  const minutes = Math.ceil((bundle.rows * SECONDS_PER_CLIP) / 60);
  console.log(`Batch file (commit it):  ${bundle.batchFile}`);
  console.log(`For the speaker:         ${join(bundle.out, 'send')}`);
  console.log(`Private map (keep it):   ${join(bundle.out, 'private-map.md')}`);
  console.log(
    `Clips to hear: ${bundle.rows}. Repeat pairs: ${bundle.pairs}. Sets: ${bundle.sets}. About ${minutes} minutes at ${SECONDS_PER_CLIP} s for each clip.`,
  );
  if (minutes > SESSION_MINUTES)
    console.log(
      `Warning: more than ${SESSION_MINUTES} minutes. Delete the batch file and the bundle folder, then run again with fewer keys.`,
    );
} catch (error) {
  console.error(error instanceof Error ? error.message : String(error));
  process.exitCode = 1;
}
