// npm run review:parse -- <batch file> <reply.txt> [--map <map.json>] [--patch] [--write] [--force]
// Prints a proposed fill. It changes the batch file only with --write, and only the human runs that
// (hard rule 7 in docs/factory.md).
import { spawnSync } from 'node:child_process';
import { readFileSync, writeFileSync } from 'node:fs';
import { basename, dirname, relative, resolve } from 'node:path';
import { fillAnswers, parseBatch, unifiedPatch, unsupportedReason, type Batch } from './batch.ts';
import { DEFAULT_OUT, mapFileName, readMap, sha256, type ReviewMap } from './map.ts';
import { parseReply, WRAPPED_REASON, type ReplyResult } from './reply.ts';

const USAGE =
  'Usage: npm run review:parse -- <batch file> <reply.txt> [--map <map.json>] [--patch] [--write] [--force]';

interface Args {
  batchFile: string;
  replyFile: string;
  mapArg: string | undefined;
  patch: boolean;
  write: boolean;
  force: boolean;
}

function parseArgs(argv: string[]): Args | string {
  const files: string[] = [];
  const args = {
    patch: false,
    write: false,
    force: false,
    mapArg: undefined as string | undefined,
  };
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i] as string;
    if (a === '--patch') args.patch = true;
    else if (a === '--write') args.write = true;
    else if (a === '--force') args.force = true;
    else if (a === '--map' && argv[i + 1] !== undefined) args.mapArg = argv[++i];
    else if (!a.startsWith('--')) files.push(a);
    else return `Unknown argument: ${a}\n${USAGE}`;
  }
  if (files.length !== 2) return USAGE;
  return { ...args, batchFile: files[0] as string, replyFile: files[1] as string };
}

/** True when git says the file has uncommitted changes. False when clean or when git cannot tell. */
function hasUncommittedChanges(file: string): boolean {
  const r = spawnSync('git', ['status', '--porcelain', '--', basename(file)], {
    cwd: dirname(file),
    encoding: 'utf8',
  });
  return r.status === 0 && r.stdout.trim() !== '';
}

function printReport(
  args: Args,
  mapPath: string,
  map: ReviewMap,
  source: string,
  batch: Batch,
  res: ReplyResult,
): void {
  console.log(`Batch: ${args.batchFile}`);
  console.log(`Map: ${mapPath}`);
  if (map.batch !== basename(args.batchFile))
    console.log(
      `WARNING: this map was made for ${map.batch}, not for ${basename(args.batchFile)}. Check that it is the right map.`,
    );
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
}

/** Why --write must not run, or undefined when it may. */
function refuseWriteReason(args: Args, batchPath: string, res: ReplyResult): string | undefined {
  if (process.env['CLAUDECODE']) return '--write is for the human, not for an agent (hard rule 7).';
  if (res.unreadable.length > 0 || res.duplicates.length > 0)
    return 'there are unreadable lines or rows answered twice. Fix the reply file (or ask her), then run again.';
  if (!args.force) {
    if (res.check.some((c) => c.reason === WRAPPED_REASON))
      return 'an answer spans several lines (see CHECK THESE). Fix the reply file, or add --force after you read it.';
    if (res.unknown.length > 0)
      return 'some numbers or IDs match no row. Fix the reply file, or add --force after you read them.';
    if (hasUncommittedChanges(batchPath))
      return 'the batch file has uncommitted changes. Commit or stash them first, or add --force.';
  }
  return undefined;
}

function readText(path: string, what: string): string | undefined {
  try {
    return readFileSync(path, 'utf8');
  } catch (e) {
    console.error(`Cannot read ${what} ${path}: ${(e as Error).message}`);
    return undefined;
  }
}

function main(argv: string[]): number {
  const args = parseArgs(argv);
  if (typeof args === 'string') {
    console.error(args);
    return 2;
  }
  const batchPath = resolve(args.batchFile);
  const mapPath = resolve(args.mapArg ?? resolve(DEFAULT_OUT, mapFileName(args.batchFile)));
  const source = readText(batchPath, 'batch file');
  const reply = readText(resolve(args.replyFile), 'reply file');
  const mapText = readText(mapPath, 'map file (run review:email first, or pass --map)');
  if (source === undefined || reply === undefined || mapText === undefined) return 2;
  let map: ReviewMap;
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
  printReport(args, mapPath, map, source, batch, res);
  const after = fillAnswers(batch, res.answers);
  if (args.patch) {
    const rel = relative(process.cwd(), batchPath).replace(/\\/g, '/');
    console.log(`\n${unifiedPatch(rel, batch.lines, after, batch.eol)}`);
  }
  if (!args.write) {
    console.log('\nNothing was written. Use --patch to see a patch, or --write to fill the file.');
    return 0;
  }
  const refusal = refuseWriteReason(args, batchPath, res);
  if (refusal) {
    console.error(`\nRefused: ${refusal}`);
    return 2;
  }
  if (res.answers.size === 0) {
    console.log('\nNothing to write.');
    return 0;
  }
  writeFileSync(batchPath, after.join(batch.eol), 'utf8');
  console.log(
    `\nWrote ${res.answers.size} answer(s) into ${args.batchFile}. Review with git diff.`,
  );
  return 0;
}

process.exitCode = main(process.argv.slice(2));
