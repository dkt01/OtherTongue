// The map that review:email writes next to the emails and review:parse reads.
// It fixes each number to a row ID, so a number never moves to another row later.
import { createHash } from 'node:crypto';
import { basename, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import type { Batch } from './batch.ts';
import type { Email } from './render.ts';

export interface ReviewMap {
  version: 1;
  /** File name of the batch file. */
  batch: string;
  /** SHA-256 of the batch file when the emails were made. */
  batchSha256: string;
  parts: { part: number; first: number; last: number }[];
  /** Number (as text) to row ID. */
  rows: Record<string, string>;
}

export const sha256 = (s: string) => createHash('sha256').update(s, 'utf8').digest('hex');

export function makeMap(
  batchName: string,
  source: string,
  batch: Batch,
  emails: Email[],
): ReviewMap {
  const rows: Record<string, string> = {};
  for (const r of batch.rows) if (r.open) rows[String(r.number)] = r.id;
  return {
    version: 1,
    batch: batchName,
    batchSha256: sha256(source),
    parts: emails.map((e) => ({ part: e.part, first: e.first, last: e.last })),
    rows,
  };
}

export function readMap(text: string): ReviewMap {
  const m = JSON.parse(text) as Partial<ReviewMap>;
  if (
    m.version !== 1 ||
    typeof m.batch !== 'string' ||
    typeof m.batchSha256 !== 'string' ||
    !Array.isArray(m.parts) ||
    typeof m.rows !== 'object' ||
    m.rows === null
  )
    throw new Error('This is not a review map file.');
  return m as ReviewMap;
}

export const repoRoot = resolve(fileURLToPath(import.meta.url), '../../../../..');
/** The git-ignored folder for emails, maps and replies. */
export const DEFAULT_OUT = resolve(repoRoot, 'review-email-out');
/** File name of the map of a batch file, for example `2026-12-06-batch2-map.json`. */
export const mapFileName = (batchFile: string) =>
  `${basename(batchFile).replace(/\.md$/i, '')}-map.json`;
