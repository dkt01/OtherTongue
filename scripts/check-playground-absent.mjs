// Fail if the web build contains the keyboard playground (bead 6l7.9, keyboard spec KB-5b).
// The playground is for manual use with VITE_PLAYGROUND=true. Run after `npm run build`:
//   node scripts/check-playground-absent.mjs [dist directory]
// `--expect-present` is the opposite check, for a build made with VITE_PLAYGROUND=true.
import { existsSync, readdirSync, readFileSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

/** The text in apps/web/src/lib/keyboard/Playground.svelte. */
export const MARKER = 'ot-keyboard-playground-marker';
const TEXT_FILE = /\.(js|css|html|map|json|webmanifest)$/;

/** The files under `dir` that hold the marker. */
export function findMarker(dir) {
  const found = [];
  for (const name of readdirSync(dir)) {
    const path = join(dir, name);
    if (statSync(path).isDirectory()) found.push(...findMarker(path));
    else if (TEXT_FILE.test(name) && readFileSync(path, 'utf8').includes(MARKER)) found.push(path);
  }
  return found;
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const args = process.argv.slice(2);
  const expectPresent = args.includes('--expect-present');
  const dist = args.find((arg) => !arg.startsWith('--')) ?? join('apps', 'web', 'dist');
  if (!existsSync(dist)) {
    console.error(`No build in ${dist}. Run "npm run build" first.`);
    process.exit(1);
  }
  const found = findMarker(dist);
  if (expectPresent === Boolean(found.length)) {
    console.log(`OK   playground ${expectPresent ? 'is' : 'is not'} in ${dist}`);
  } else {
    console.error(
      expectPresent
        ? `FAIL the build has no playground (VITE_PLAYGROUND=true was set?)`
        : `FAIL the playground is in the production build: ${found.join(', ')}`,
    );
    process.exit(1);
  }
}
