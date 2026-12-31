/**
 * Usage: npm run fix-bylines -w packages/content-tools
 *
 * Moves the writer of each record in `byline-moves.json` from `author` to `byline`, and puts the
 * publisher in `author`. The byline is an exact copy of the old author. A second run changes
 * nothing. The list holds record IDs only, not writer names.
 *
 * An open collection PR runs it after a rebase: add the IDs of its records under their publisher in
 * `byline-moves.json`, then run it. `content:validate --base` checks a change that moves the name
 * of a record that is on the base (`check-move.ts`). Such a change cannot also add a source or edit
 * a citation. New records of the PR do not start this check.
 */
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { fixBylines } from './fix.ts';
import type { Moves } from './fix.ts';

const here = resolve(fileURLToPath(import.meta.url), '..');
const root = resolve(here, '../../../../content');
const moves = JSON.parse(readFileSync(resolve(here, 'byline-moves.json'), 'utf8')) as Moves;

try {
  const changed = fixBylines(root, moves);
  for (const file of changed) console.log(file);
  console.log(`Changed ${changed.length} record(s).`);
} catch (e) {
  console.error((e as Error).message);
  process.exitCode = 1;
}
