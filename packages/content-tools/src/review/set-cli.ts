// npm run review:set -- <batch file>
// Writes review-email-out/<batch>-set.json from the committed batch file (portal spec section 3).
// The admin loads that file into the portal with `review load`.
import { spawnSync } from 'node:child_process';
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { basename, dirname, join, resolve } from 'node:path';
import { sha256 } from '../hash.ts';
import { discover } from '../layout.ts';
import type { Example, KinRule, Lexeme } from '../records.ts';
import { repoRoot } from './map.ts';
import { buildReviewSet, serialize, type Records } from './set.ts';

const USAGE = 'Usage: npm run review:set -- <batch file>';
const SCHEMA = join(repoRoot, 'content/schema/review/v1/review-set.json');
const BATCH_PATH = /^content\/review\/[^/]+\.md$/;

/** Run git in `cwd`. Returns the output bytes, or null when git fails. */
function git(cwd: string, ...args: string[]): Buffer | null {
  const r = spawnSync('git', args, { cwd, maxBuffer: 16 * 1024 * 1024 });
  return r.status === 0 ? r.stdout : null;
}

const trimmed = (b: Buffer | null) => b?.toString('utf8').trim() ?? '';

interface Committed {
  root: string;
  path: string;
  commit: string;
  bytes: Buffer;
}

/** The batch file as committed (section 3.5, rule 1), or why the tool cannot use it. */
function committed(file: string): Committed | { refusal: string } {
  const dir = dirname(file);
  const name = basename(file);
  const root = trimmed(git(dir, 'rev-parse', '--show-toplevel'));
  if (root === '') return { refusal: `${file} is not in a git repository` };
  const path = `${trimmed(git(dir, 'rev-parse', '--show-prefix'))}${name}`;
  if (!BATCH_PATH.test(path)) return { refusal: `${path} is not a batch file in content/review/` };
  if (git(dir, 'cat-file', '-e', `HEAD:${path}`) === null)
    return { refusal: `${path} is not in HEAD; commit it first` };
  const status = git(dir, 'status', '--porcelain', '--', name);
  if (status === null || status.length > 0)
    return { refusal: `${path} has uncommitted changes; commit them first` };
  const commit = trimmed(git(dir, 'log', '-1', '--format=%H', '--', name));
  const bytes = commit === '' ? null : git(dir, 'show', `${commit}:${path}`);
  if (bytes === null) return { refusal: `git cannot read the commit of ${path}` };
  return { root, path, commit, bytes };
}

function loadRecords(content: string): Records {
  const out: Records = { lexemes: [], examples: [], kinRules: [] };
  for (const f of discover(content).files) {
    const read = () => JSON.parse(readFileSync(f.abs, 'utf8')) as unknown;
    if (f.folder === 'lexemes') out.lexemes.push(read() as Lexeme);
    else if (f.folder === 'examples') out.examples.push(read() as Example);
    else if (f.folder === 'kin') out.kinRules.push(read() as KinRule);
  }
  return out;
}

/** Warnings about the repository. They do not stop the set. */
function repoWarnings(source: Committed): string[] {
  const out: string[] = [];
  const main = git(source.root, 'rev-parse', '--verify', '-q', 'origin/main');
  if (
    main !== null &&
    git(source.root, 'merge-base', '--is-ancestor', source.commit, 'origin/main') === null
  )
    out.push(`the commit ${source.commit} of the batch file is not on origin/main`);
  const records = git(source.root, 'status', '--porcelain', '--', 'content', ':!content/review');
  if (records !== null && records.length > 0)
    out.push('content/ has uncommitted changes; the context comes from the files on disk');
  return out;
}

function main(argv: string[]): number {
  const [file, ...rest] = argv;
  if (file === undefined || rest.length > 0 || file.startsWith('--')) {
    console.error(USAGE);
    return 2;
  }
  const source = committed(resolve(file));
  if ('refusal' in source) {
    console.error(`Refused: ${source.refusal}`);
    return 2;
  }
  const result = buildReviewSet({
    path: source.path,
    text: source.bytes.toString('utf8'),
    sha256: sha256(source.bytes),
    commit: source.commit,
    records: loadRecords(join(source.root, 'content')),
    schema: JSON.parse(readFileSync(SCHEMA, 'utf8')) as object,
  });
  if ('refusal' in result) {
    console.error(`Refused: ${result.refusal}`);
    return 2;
  }
  const { set, warnings } = result;
  const out = join(source.root, 'review-email-out', `${set.batch}-set.json`);
  mkdirSync(dirname(out), { recursive: true });
  writeFileSync(out, serialize(set), 'utf8');
  for (const w of [...repoWarnings(source), ...warnings]) console.error(`WARNING: ${w}`);
  console.log(
    `Wrote ${out}\n${set.items.length} open row(s) for ${set.reviewer}. Batch file SHA-256 ${set.source.sha256}, commit ${set.source.commit}.`,
  );
  return 0;
}

process.exitCode = main(process.argv.slice(2));
