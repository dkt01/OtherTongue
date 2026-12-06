// npm run review:email -- <batch file> [--max-minutes 30] [--out <folder>]
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { basename, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { parseBatch } from './batch.ts';
import { renderEmails } from './render.ts';

const repoRoot = resolve(fileURLToPath(import.meta.url), '../../../../..');
const USAGE = 'Usage: npm run review:email -- <batch file> [--max-minutes 30] [--out <folder>]';

function main(argv: string[]): number {
  let file: string | undefined;
  let max = 30;
  let out = resolve(repoRoot, 'review-email-out');
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i] as string;
    if (a === '--max-minutes' && argv[i + 1] !== undefined) max = Number(argv[++i]);
    else if (a === '--out' && argv[i + 1] !== undefined) out = resolve(argv[++i] as string);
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
  } catch {
    console.error(`Cannot read batch file: ${file}`);
    return 2;
  }
  const batch = parseBatch(source);
  const emails = renderEmails(batch, max);
  if (emails.length === 0) {
    console.log('No open rows in this batch. Nothing to send.');
    return 0;
  }
  if (
    /content[\\/]/.test(resolve(out).slice(repoRoot.length)) &&
    resolve(out).startsWith(resolve(repoRoot, 'content'))
  ) {
    console.error('Do not write email files into content/. Use another folder.');
    return 2;
  }
  mkdirSync(out, { recursive: true });
  const stem = basename(file).replace(/\.md$/i, '');
  for (const e of emails) {
    const base = resolve(out, `${stem}-email-${e.part}-of-${e.parts}`);
    writeFileSync(`${base}.txt`, e.text, 'utf8');
    writeFileSync(`${base}.html`, e.html, 'utf8');
    console.log(`${base}.txt  (rows ${e.first} to ${e.last}, about ${e.minutes} min)`);
  }
  console.log(
    `Wrote ${emails.length} email(s). Paste the .txt text into your mail app. Send it from your own mail account.`,
  );
  return 0;
}

process.exitCode = main(process.argv.slice(2));
