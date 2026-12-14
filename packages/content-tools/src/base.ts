/** Read the content tree at a base commit, for the rules of ADR-0008 section 14, check 9. */
import { execFileSync } from 'node:child_process';
import { relative, sep } from 'node:path';
import { isBatchFileName, parseBatch } from './batches.ts';
import type { BatchSet } from './batches.ts';
import { SKIPPED_FOLDERS, TYPE_FOLDERS } from './layout.ts';
import { parseShippedIds, SHIPPED_FILE } from './shipped-ids.ts';
import type { ShippedId } from './shipped-ids.ts';

export interface BaseTree {
  /** The full hash of the commit that the ref names. */
  commit: string;
  /** The parsed record files, by path relative to the content root. */
  records: Map<string, Record<string, unknown>>;
  /** Record files of the base that do not hold a JSON object. */
  unreadable: Set<string>;
  /** The entries of `shipped-ids.json`. Empty if the base has no such file. */
  shippedIds: ShippedId[];
  /** The batch files of the review folder. */
  batches: BatchSet;
  /** The text of each batch file, by name without `.md`. The audio rules compare rows by text. */
  batchTexts: Map<string, string>;
  /** The text of each JSON file under `audio/`, by path relative to the content root. */
  audio: Map<string, string>;
}

export function git(cwd: string, args: string[], input?: string): Buffer {
  return execFileSync('git', args, {
    cwd,
    input,
    maxBuffer: 256 * 1024 * 1024,
    stdio: ['pipe', 'pipe', 'pipe'],
  });
}

/** `root` as git names it from the working folder `cwd`. Empty if they are the same folder. */
export const repoPath = (root: string, cwd: string): string =>
  relative(cwd, root).split(sep).join('/');

/** The commit that `ref` names. Throws if git cannot read it. */
function resolveCommit(ref: string, cwd: string): string {
  const fail = (why: string, cause?: unknown) =>
    new Error(`Cannot read the base "${ref}": ${why}`, { cause });
  if (ref === '' || ref.startsWith('-')) throw fail('it is not a git ref');
  try {
    return git(cwd, ['rev-parse', '--verify', '--quiet', '--end-of-options', `${ref}^{commit}`])
      .toString('utf8')
      .trim();
  } catch (e) {
    const stderr = String((e as { stderr?: unknown }).stderr ?? '').trim();
    throw fail(stderr || 'git finds no such commit in this repository', e);
  }
}

/** True for the path of a record file: `<lang>/language.json` or `<lang>/<record folder>/*.json`. */
function isRecordPath(path: string): boolean {
  const [language = '', second = '', third, ...rest] = path.split('/');
  if ((SKIPPED_FOLDERS as readonly string[]).includes(language) || rest.length > 0) return false;
  if (third === undefined) return second === 'language.json';
  return Object.hasOwn(TYPE_FOLDERS, second) && third.endsWith('.json');
}

/** True for a JSON file of the audio manifest (ADR-0009 section 3). */
function isAudioPath(path: string): boolean {
  return path.startsWith('audio/') && path.endsWith('.json');
}

/** The name of a batch file, without `.md`, for a path such as `review/<name>.md`. */
function batchName(path: string): string | undefined {
  const [folder, file = '', ...rest] = path.split('/');
  if (folder !== 'review' || rest.length > 0 || !isBatchFileName(file)) return undefined;
  return file.slice(0, -'.md'.length);
}

/** The text of each blob, in the order of `oids`. One `git` process reads all of them. */
export function readBlobs(oids: string[], cwd: string): string[] {
  if (oids.length === 0) return [];
  const out = git(cwd, ['cat-file', '--batch'], oids.map((oid) => `${oid}\n`).join(''));
  const texts: string[] = [];
  let at = 0;
  for (const oid of oids) {
    // Each answer is `<oid> blob <size>\n<size bytes>\n`.
    const end = out.indexOf('\n', at);
    const [, type, size] = out.toString('utf8', at, end).split(' ');
    if (type !== 'blob') throw new Error(`Cannot read the git object ${oid}`);
    const start = end + 1;
    texts.push(out.toString('utf8', start, start + Number(size)));
    at = start + Number(size) + 1;
  }
  return texts;
}

export function parseJson(text: string): unknown {
  return JSON.parse(text.replace(/^\uFEFF/, ''));
}

/**
 * Read the record files, the batch files and the shipped ID file of the content folder `root` at
 * the commit `ref`. `cwd` is the git working folder (default: `root`). Throws if git cannot read
 * the ref, or if the shipped ID file of the base is not valid.
 */
export function readBase(ref: string, root: string, cwd: string = root): BaseTree {
  const commit = resolveCommit(ref, cwd);
  const prefix = repoPath(root, cwd);
  const listing = git(cwd, ['ls-tree', '-r', '-z', commit, '--', prefix || '.']).toString('utf8');
  const wanted: { path: string; oid: string }[] = [];
  for (const line of listing.split('\0')) {
    const m = /^100\d{3} blob ([0-9a-f]+)\t([\s\S]+)$/.exec(line);
    if (!m) continue; // The end of the list, or a symbolic link or submodule.
    const [, oid = '', full = ''] = m;
    const path = prefix ? full.slice(prefix.length + 1) : full;
    if (
      path === SHIPPED_FILE ||
      isRecordPath(path) ||
      batchName(path) !== undefined ||
      isAudioPath(path)
    ) {
      wanted.push({ path, oid });
    }
  }

  const tree: BaseTree = {
    commit,
    records: new Map(),
    unreadable: new Set(),
    shippedIds: [],
    batches: { files: new Map() },
    batchTexts: new Map(),
    audio: new Map(),
  };
  const texts = readBlobs(
    wanted.map((w) => w.oid),
    cwd,
  );
  wanted.forEach(({ path }, i) => {
    const text = texts[i] as string;
    const batch = batchName(path);
    if (isAudioPath(path)) {
      tree.audio.set(path, text);
      return;
    }
    if (batch !== undefined) {
      tree.batchTexts.set(batch, text);
      // The head checks report the problems of a batch file. Here only its rows count.
      tree.batches.files.set(batch, parseBatch(batch, path, text).file);
      return;
    }
    if (path === SHIPPED_FILE) {
      try {
        tree.shippedIds = parseShippedIds(parseJson(text));
      } catch (e) {
        throw new Error(
          `Cannot read ${SHIPPED_FILE} at the base "${ref}": ${(e as Error).message}`,
          {
            cause: e,
          },
        );
      }
      return;
    }
    let data: unknown;
    try {
      data = parseJson(text);
    } catch {
      data = null;
    }
    if (typeof data === 'object' && data !== null && !Array.isArray(data)) {
      tree.records.set(path, data as Record<string, unknown>);
    } else {
      tree.unreadable.add(path);
    }
  });
  return tree;
}
