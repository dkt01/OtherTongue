/** Move the writer of a listed source record from `author` to `byline` (ADR-0008, rule S5). */
import { readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { parseJson } from '../base.ts';

/** The record IDs by publisher, which becomes `author`. See `byline-moves.json`. */
export type Moves = Record<string, string[]>;

export const readMoves = (): Moves =>
  JSON.parse(readFileSync(new URL('./byline-moves.json', import.meta.url), 'utf8')) as Moves;

type Json = Record<string, unknown>;

/**
 * A copy of the record with the old `author` in `byline` and `publisher` in `author`. The `byline`
 * key comes directly after the `author` key. Returns undefined if `author` is `publisher` already.
 */
export function moveByline(record: Json, publisher: string): Json | undefined {
  const { author, byline } = record;
  if (author === publisher) return undefined;
  if (typeof author !== 'string') throw new Error('the record has no author to move');
  if (byline !== undefined && byline !== author) {
    throw new Error('the record has a byline that differs from its author');
  }
  return Object.fromEntries(
    Object.entries(record)
      .filter(([key]) => key !== 'byline')
      .flatMap(([key, value]) =>
        key === 'author'
          ? [
              ['author', publisher],
              ['byline', author],
            ]
          : [[key, value]],
      ),
  );
}

/**
 * Apply the list to the content folder `root` and return the changed files. It writes nothing if a
 * listed record cannot be moved.
 */
export function fixBylines(root: string, moves: Moves): string[] {
  const writes: { file: string; text: string }[] = [];
  const problems: string[] = [];
  for (const [publisher, ids] of Object.entries(moves)) {
    for (const id of ids) {
      // The ID starts with its language: `te-src-...`.
      const file = `${id.split('-')[0]}/sources/${id}.json`;
      try {
        const next = moveByline(
          parseJson(readFileSync(join(root, file), 'utf8')) as Json,
          publisher,
        );
        if (next) writes.push({ file, text: `${JSON.stringify(next, null, 2)}\n` });
      } catch (e) {
        problems.push(`${file}: ${(e as Error).message}`);
      }
    }
  }
  if (problems.length > 0) throw new Error(problems.join('\n'));
  for (const { file, text } of writes) writeFileSync(join(root, file), text);
  return writes.map((w) => w.file);
}
