// npm run review:parse -- <batch file> <reply.txt> [--patch] [--write]
// Prints a proposed fill. It changes the batch file only with --write, and only the human runs that.
import { readFileSync, writeFileSync } from 'node:fs';
import { relative, resolve } from 'node:path';
import { fillAnswers, parseBatch, unifiedPatch } from './batch.ts';
import { parseReply } from './reply.ts';

const USAGE = 'Usage: npm run review:parse -- <batch file> <reply.txt> [--patch] [--write]';

function main(argv: string[]): number {
  const files: string[] = [];
  let patch = false;
  let write = false;
  for (const a of argv) {
    if (a === '--patch') patch = true;
    else if (a === '--write') write = true;
    else if (!a.startsWith('--')) files.push(a);
    else {
      console.error(`Unknown argument: ${a}\n${USAGE}`);
      return 2;
    }
  }
  if (files.length !== 2) {
    console.error(USAGE);
    return 2;
  }
  const [batchFile, replyFile] = files as [string, string];
  let source: string;
  let reply: string;
  try {
    source = readFileSync(resolve(batchFile), 'utf8');
    reply = readFileSync(resolve(replyFile), 'utf8');
  } catch (e) {
    console.error(`Cannot read file: ${(e as Error).message}`);
    return 2;
  }
  const batch = parseBatch(source);
  const res = parseReply(batch, reply);
  const open = batch.rows.filter((r) => r.open);
  console.log(`Batch: ${batchFile}`);
  console.log(`Open rows: ${open.length}. Answers read: ${res.answers.size}.\n`);
  console.log('Row ID -> proposed answer');
  for (const r of open) {
    const a = res.answers.get(r.id);
    if (a !== undefined) console.log(`  ${r.number}\t${r.id}\t${a}`);
  }
  const list = (title: string, items: string[]) => {
    if (items.length > 0) console.log(`\n${title}\n${items.map((i) => `  ${i}`).join('\n')}`);
  };
  list('Rows with NO answer (still open):', res.noAnswer);
  list(
    'Answers for rows that are not open or not in this file (not used):',
    res.unknown.map((u) => `${u.ref}: ${u.answer}`),
  );
  list('Rows that already have an answer (not changed):', [...new Set(res.alreadyAnswered)]);
  list('Rows answered twice (the last answer is used):', [...new Set(res.duplicates)]);
  list(
    'Lines I cannot read (check them by hand):',
    res.unreadable.map((u) => `line ${u.line}: ${u.text}`),
  );
  if (res.quotedIgnored > 0)
    console.log(`\nIgnored ${res.quotedIgnored} quoted line(s) that are not answers.`);
  const after = fillAnswers(batch, res.answers);
  if (patch) {
    const rel = relative(process.cwd(), resolve(batchFile)).replace(/\\/g, '/');
    console.log(`\n${unifiedPatch(rel, batch.lines, after)}`);
  }
  if (write) {
    if (res.answers.size === 0) {
      console.log('\nNothing to write.');
      return 0;
    }
    writeFileSync(resolve(batchFile), after.join(batch.eol), 'utf8');
    console.log(`\nWrote ${res.answers.size} answer(s) into ${batchFile}. Review with git diff.`);
  } else {
    console.log('\nNothing was written. Use --patch to see a patch, or --write to fill the file.');
  }
  return 0;
}

process.exitCode = main(process.argv.slice(2));
