/**
 * Usage: npm run fix-bylines -w packages/content-tools
 *
 * For each record in `byline-moves.json`, the script copies `author` to `byline` without a change.
 * Then it sets `author` to the publisher. A second run changes nothing. The list holds record IDs
 * only, not writer names.
 *
 * If you have an open collection PR, rebase it first. Add the IDs of its records to
 * `byline-moves.json`, under their publisher. Then run the script. `content:validate --base` checks
 * a change that moves the name of a record that is on the base (`check-move.ts`). Such a change
 * cannot also add a source or edit a citation. New records of the PR do not start this check.
 */
import { resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { fixBylines, readMoves } from './fix.ts';

const here = resolve(fileURLToPath(import.meta.url), '..');
const root = resolve(here, '../../../../content');

try {
  const changed = fixBylines(root, readMoves());
  for (const file of changed) console.log(file);
  console.log(`Changed ${changed.length} record(s).`);
} catch (e) {
  console.error((e as Error).message);
  process.exitCode = 1;
}
