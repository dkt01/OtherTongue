// npm run review:set -- <batch file>
// Writes review-email-out/<batch>-set.json from the committed batch file (portal spec section 3,
// and section 13.4 for an audio batch). The admin loads that file into the portal with
// `review load`.
import { existsSync, mkdirSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { basename, dirname, join, resolve } from 'node:path';
import { files, read, safePath, type Entry } from '../audio/tool.ts';
import { sha256 } from '../hash.ts';
import { discover } from '../layout.ts';
import type { Example, KinRule, Lexeme } from '../records.ts';
import { buildAudioSet, type AudioSet } from './audio-set.ts';
import { parseBatch } from './batch.ts';
import { git } from './git.ts';
import { repoRoot } from './map.ts';
import { buildReviewSet, serialize, type Records, type ReviewSet } from './set.ts';

const USAGE = 'Usage: npm run review:set -- <batch file>';
const SCHEMAS = join(repoRoot, 'content/schema/review/v1');
const schema = (name: string) => JSON.parse(readFileSync(join(SCHEMAS, name), 'utf8')) as object;
const BATCH_PATH = /^content\/review\/[^/]+\.md$/;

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
    const record = () => JSON.parse(readFileSync(f.abs, 'utf8')) as unknown;
    if (f.folder === 'lexemes') out.lexemes.push(record() as Lexeme);
    else if (f.folder === 'examples') out.examples.push(record() as Example);
    else if (f.folder === 'kin') out.kinRules.push(record() as KinRule);
  }
  return out;
}

/** The audio entries of every language (content/audio/<language>/entries). */
function loadEntries(content: string): { entries: Entry[] } | { refusal: string } {
  const audio = join(content, 'audio');
  safePath(content, audio);
  if (!existsSync(audio)) return { entries: [] };
  const paths = readdirSync(audio, { withFileTypes: true })
    .filter((d) => d.isDirectory())
    .flatMap((d) => {
      const entries = join(audio, d.name, 'entries');
      safePath(content, entries);
      return files(entries);
    });
  const entries: Entry[] = [];
  for (const path of paths) {
    try {
      entries.push(read<Entry>(path));
    } catch (error) {
      return { refusal: `cannot read the audio entry ${path}: ${(error as Error).message}` };
    }
  }
  return { entries };
}

/** Warnings about the repository. They do not stop the set. */
function repoWarnings(source: Committed, fromDisk: string): string[] {
  const out: string[] = [];
  const main = git(source.root, 'rev-parse', '--verify', '-q', 'origin/main');
  if (
    main !== null &&
    git(source.root, 'merge-base', '--is-ancestor', source.commit, 'origin/main') === null
  )
    out.push(`the commit ${source.commit} of the batch file is not on origin/main`);
  const records = git(source.root, 'status', '--porcelain', '--', 'content', ':!content/review');
  if (records !== null && records.length > 0)
    out.push(`content/ has uncommitted changes; ${fromDisk} from the files on disk`);
  return out;
}

function write(source: Committed, set: ReviewSet | AudioSet, warnings: string[], count: string) {
  const out = join(source.root, 'review-email-out', `${set.batch}-set.json`);
  mkdirSync(dirname(out), { recursive: true });
  writeFileSync(out, serialize(set), 'utf8');
  for (const w of warnings) console.error(`WARNING: ${w}`);
  console.log(
    `Wrote ${out}\n${count} for ${set.reviewer}. Batch file SHA-256 ${set.source.sha256}, commit ${set.source.commit}.`,
  );
}

function refuse(refusal: string): number {
  console.error(`Refused: ${refusal}`);
  return 2;
}

function audioSet(source: Committed, text: string): number {
  const content = join(source.root, 'content');
  const { lexemes, examples } = loadRecords(content);
  const loaded = loadEntries(content);
  if ('refusal' in loaded) return refuse(loaded.refusal);
  const result = buildAudioSet({
    path: source.path,
    text,
    sha256: sha256(source.bytes),
    commit: source.commit,
    entries: loaded.entries,
    lexemes,
    examples,
    setSchema: schema('review-set.json'),
    schema: schema('review-audio-set.json'),
  });
  if ('refusal' in result) return refuse(result.refusal);
  const warnings = repoWarnings(source, 'the audio entries and the records come');
  write(source, result.set, warnings, `${result.set.clips.length} clip(s)`);
  return 0;
}

function main(argv: string[]): number {
  const [file, ...rest] = argv;
  if (file === undefined || rest.length > 0 || file.startsWith('--')) {
    console.error(USAGE);
    return 2;
  }
  const source = committed(resolve(file));
  if ('refusal' in source) return refuse(source.refusal);
  const text = source.bytes.toString('utf8');
  if (parseBatch(text).audio) return audioSet(source, text);
  const result = buildReviewSet({
    path: source.path,
    text,
    sha256: sha256(source.bytes),
    commit: source.commit,
    records: loadRecords(join(source.root, 'content')),
    schema: schema('review-set.json'),
  });
  if ('refusal' in result) return refuse(result.refusal);
  const { set } = result;
  const warnings = [...repoWarnings(source, 'the context comes'), ...result.warnings];
  write(source, set, warnings, `${set.items.length} open row(s)`);
  return 0;
}

process.exitCode = main(process.argv.slice(2));
