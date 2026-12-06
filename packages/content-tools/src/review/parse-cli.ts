// npm run review:parse -- <batch file> <reply.txt> [--map <map.json>] [--patch] [--write] [--force]
// Prints a proposed fill. It changes the batch file only with --write, and only the human runs that
// (hard rule 7 in docs/factory.md).
import { spawnSync } from 'node:child_process';
import { readFileSync, writeFileSync } from 'node:fs';
import { basename, dirname, relative, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { fillAnswers, parseBatch, unifiedPatch, unsupportedReason } from './batch.ts';
import { readMap, sha256 } from './map.ts';
import { parseReply } from './reply.ts';

const repoRoot = resolve(fileURLToPath(import.meta.url), '../../../../..');
const USAGE =
  'Usage: npm run review:parse -- <batch file> <reply.txt> [--map <map.json>] [--patch] [--write] [--force]';

/** True when git says the file has uncommitted changes. False when clean or when git cannot tell. */
function hasUncommittedChanges(file: string): boolean {
  const r = spawnSync('git', ['status', '--porcelain', '--', basename(file)], {
    cwd: dirname(file),
    encoding: 'utf8',
  });
  return r.status === 0 && r.stdout.trim() !== '';
}

function main(argv: string[]): number {
  const files: string[] = [];
  let patch = false;
  let write = false;
  let force = false;
  let mapArg: string | undefined;
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i] as string;
    if (a === '--patch') patch = true;
    else if (a === '--write') write = true;
    else if (a === '--force') force = true;
    else if (a === '--map' && argv[i + 1] !== undefined) mapArg = argv[++i];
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
  const batchPath = resolve(batchFile);
  const mapPath = resolve(
    mapArg ??
      resolve(
        repoRoot,
        'review-email-out',
        `${basename(batchFile).replace(/\.md$/i, '')}-map.json`,
      ),
  );
  const read = (p: string, what: string): string | undefined => {
    try {
      return readFileSync(p, 'utf8');
    } catch (e) {
      console.error(`Cannot read ${what} ${p}: ${(e as Error).message}`);
      return undefined;
    }
  };
  const source = read(batchPath, 'batch file');
  const reply = read(resolve(replyFile), 'reply file');
  const mapText = read(mapPath, 'map file (run review:email first, or pass --map)');
  if (source === undefined || reply === undefined || mapText === undefined) return 2;
  let map;
  try {
    map = readMap(mapText);
  } catch (e) {
    console.error(`Bad map file ${mapPath}: ${(e as Error).message}`);
    return 2;
  }
  const batch = parseBatch(source);
  const why = unsupportedReason(batch);
  if (why) {
    console.error(why);
    return 2;
  }
  const res = parseReply(batch, reply, map);
  console.log(`Batch: ${batchFile}`);
  console.log(`Map: ${mapPath}`);
  if (map.batchSha256 !== sha256(source))
    console.log(
      'Note: the batch file changed after the emails were made (for example you wrote part 1). Rows are still found by the map and the row ID. Rows that have an answer now are not changed.',
    );
  console.log(
    `Answers read: ${res.answers.size}.${res.parts.length > 0 ? ` Part(s): ${res.parts.join(', ')}.` : ''}\n`,
  );
  console.log('Number\tRow ID\tproposed answer');
  const numberOf = new Map(Object.entries(map.rows).map(([n, id]) => [id, n]));
  for (const [id, a] of res.answers) console.log(`  ${numberOf.get(id) ?? '-'}\t${id}\t${a}`);
  const list = (title: string, items: string[]) => {
    if (items.length > 0) console.log(`\n${title}\n${items.map((i) => `  ${i}`).join('\n')}`);
  };
  list(
    'CHECK THESE (read them twice):',
    res.check.map((c) => `${c.id}: ${c.answer}  [${c.reason}]`),
  );
  list('Rows still open with NO answer in the part(s) she answered:', res.noAnswer);
  list(
    'Numbers or IDs that match no row (not used):',
    res.unknown.map((u) => `${u.ref}: ${u.answer}`),
  );
  list('Already answered (not changed):', [...new Set(res.alreadyAnswered)]);
  list('Rows answered twice (the last answer is used):', [...new Set(res.duplicates)]);
  list(
    'Lines I cannot read (check them by hand):',
    res.unreadable.map((u) => `line ${u.line}: ${u.text}`),
  );
  list(
    'Table rows with no row ID (not filled, fill them by hand):',
    batch.skipped.map((s) => `line ${s.line}: ${s.text}`),
  );
  if (res.quotedIgnored > 0)
    console.log(`\nIgnored ${res.quotedIgnored} quoted line(s) (they start with ">").`);
  const after = fillAnswers(batch, res.answers);
  if (patch) {
    const rel = relative(process.cwd(), batchPath).replace(/\\/g, '/');
    console.log(`\n${unifiedPatch(rel, batch.lines, after, batch.eol)}`);
  }
  if (!write) {
    console.log('\nNothing was written. Use --patch to see a patch, or --write to fill the file.');
    return 0;
  }
  if (process.env['CLAUDECODE']) {
    console.error('\nRefused: --write is for the human, not for an agent (hard rule 7).');
    return 2;
  }
  if (res.unreadable.length > 0 || res.duplicates.length > 0) {
    console.error(
      '\nRefused: there are unreadable lines or rows answered twice. Fix the reply file (or ask her), then run again.',
    );
    return 2;
  }
  if (!force && hasUncommittedChanges(batchPath)) {
    console.error(
      '\nRefused: the batch file has uncommitted changes. Commit or stash them first, or add --force.',
    );
    return 2;
  }
  if (res.answers.size === 0) {
    console.log('\nNothing to write.');
    return 0;
  }
  writeFileSync(batchPath, after.join(batch.eol), 'utf8');
  console.log(`\nWrote ${res.answers.size} answer(s) into ${batchFile}. Review with git diff.`);
  return 0;
}

process.exitCode = main(process.argv.slice(2));
