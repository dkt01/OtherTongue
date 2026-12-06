// npm run review:email -- <batch file> [--max-minutes 30] [--out <folder>] [--force]
// Writes the emails (.txt and .html) and the map file (number -> row ID) into the folder.
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { basename, isAbsolute, relative, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { parseBatch, unsupportedReason } from './batch.ts';
import { makeMap, readMap } from './map.ts';
import { renderEmails } from './render.ts';

const repoRoot = resolve(fileURLToPath(import.meta.url), '../../../../..');
const USAGE =
  'Usage: npm run review:email -- <batch file> [--max-minutes 30] [--out <folder>] [--force]';

function insideContent(dir: string): boolean {
  const rel = relative(resolve(repoRoot, 'content'), resolve(dir));
  return rel === '' || (!rel.startsWith('..') && !isAbsolute(rel));
}

function main(argv: string[]): number {
  let file: string | undefined;
  let max = 30;
  let force = false;
  let out = resolve(repoRoot, 'review-email-out');
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i] as string;
    if (a === '--max-minutes' && argv[i + 1] !== undefined) max = Number(argv[++i]);
    else if (a === '--out' && argv[i + 1] !== undefined) out = resolve(argv[++i] as string);
    else if (a === '--force') force = true;
    else if (!a.startsWith('--') && file === undefined) file = a;
    else {
      console.error(`Unknown argument: ${a}\n${USAGE}`);
      return 2;
    }
  }
  if (file === undefined || !Number.isFinite(max) || max <= 0) {
    console.error(USAGE);
    return 2;
  }
  let source: string;
  try {
    source = readFileSync(resolve(file), 'utf8');
  } catch (e) {
    console.error(`Cannot read batch file ${file}: ${(e as Error).message}`);
    return 2;
  }
  const batch = parseBatch(source);
  const why = unsupportedReason(batch);
  if (why) {
    console.error(why);
    return 2;
  }
  const emails = renderEmails(batch, max);
  if (emails.length === 0) {
    console.log('No open rows in this batch. Nothing to send.');
    return 0;
  }
  if (insideContent(out)) {
    console.error('Do not write email files into content/. Use another folder.');
    return 2;
  }
  const stem = basename(file).replace(/\.md$/i, '');
  const mapFile = resolve(out, `${stem}-map.json`);
  const map = makeMap(basename(file), source, batch, emails);
  if (existsSync(mapFile) && !force) {
    // The old numbers may be in sent emails. A new map must not change them silently.
    let old: ReturnType<typeof readMap> | undefined;
    try {
      old = readMap(readFileSync(mapFile, 'utf8'));
    } catch {
      old = undefined;
    }
    if (old && JSON.stringify(old.rows) !== JSON.stringify(map.rows)) {
      console.error(
        `A map for this batch exists and its numbers differ from the new ones:\n  ${mapFile}\nEmails that you sent use the old numbers. Read those replies first, or add --force to replace the map.`,
      );
      return 2;
    }
  }
  mkdirSync(out, { recursive: true });
  for (const e of emails) {
    const base = resolve(out, `${stem}-email-${e.part}-of-${e.parts}`);
    writeFileSync(`${base}.txt`, e.text, 'utf8');
    writeFileSync(`${base}.html`, e.html, 'utf8');
    console.log(`${base}.txt  (numbers ${e.first} to ${e.last}, about ${e.minutes} min)`);
  }
  writeFileSync(mapFile, `${JSON.stringify(map, null, 2)}\n`, 'utf8');
  console.log(`Map (keep it, review:parse needs it): ${mapFile}`);
  if (batch.skipped.length > 0)
    console.log(
      `\nNot in the emails (no row ID, or a wrong cell count). Ask about them another way:\n${batch.skipped.map((s) => `  line ${s.line}: ${s.text}`).join('\n')}`,
    );
  console.log(
    `\nWrote ${emails.length} email(s). Paste the .txt text into your mail app. Send it from your own mail account.`,
  );
  return 0;
}

process.exitCode = main(process.argv.slice(2));
