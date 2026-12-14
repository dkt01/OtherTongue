import assert from 'node:assert/strict';
import {
  existsSync,
  linkSync,
  mkdirSync,
  mkdtempSync,
  readdirSync,
  readFileSync,
  rmSync,
  writeFileSync,
} from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { formatError } from '../src/errors.ts';
import type { ContentError } from '../src/errors.ts';
import { validateContent } from '../src/validate.ts';

const here = dirname(fileURLToPath(import.meta.url));
export const repoRoot = resolve(here, '../../..');
export const schemaDir = join(repoRoot, 'content', 'schema', 'v1');

export type Json = Record<string, unknown>;

/** Extract the example files of ADR-0008 section 15: path -> parsed JSON. */
export function adrExamples(): Map<string, Json> {
  const adr = readFileSync(join(repoRoot, 'docs/adr/0008-content-schema.md'), 'utf8');
  const start = adr.indexOf('## 15. Full examples');
  const end = adr.indexOf('### 15.5');
  if (start === -1 || end === -1 || end < start) {
    throw new Error(
      'adrExamples: the headings "## 15. Full examples" and "### 15.5" are not both in docs/adr/0008-content-schema.md; the examples cannot be read',
    );
  }
  const section = adr.slice(start, end);
  const out = new Map<string, Json>();
  for (const m of section.matchAll(/`(content\/[^`]+\.json)`:\n\n```json\n([\s\S]*?)\n```/g)) {
    out.set(m[1] as string, JSON.parse(m[2] as string) as Json);
  }
  return out;
}

export const language: Json = {
  schema_version: 1,
  type: 'language',
  id: 'te',
  language: 'te',
  bcp47: 'te-IN',
  name_en: 'Telugu',
  script_code: 'Telu',
  canonical_romanization: 'iso15919',
};

export const reviewers: Json = {
  schema_version: 1,
  reviewers: [
    { id: 'ns-1', kind: 'native-speaker', languages: ['te'] },
    { id: 'linguist', kind: 'agent', languages: ['te'] },
    { id: 'maintainer-1', kind: 'maintainer', languages: ['te'] },
  ],
};

export const tags: Json = {
  schema_version: 1,
  tags: [
    { id: 'body', label_en: 'Body' },
    { id: 'verbs', label_en: 'Verbs' },
    { id: 'food', label_en: 'Food' },
  ],
};

/** A full valid tree: the ADR examples plus the language, reviewer and tag files. */
export function validTree(): Map<string, Json | string> {
  const tree = new Map<string, Json | string>();
  for (const [p, v] of adrExamples()) tree.set(p.replace(/^content\//, ''), v);
  tree.set('te/language.json', language);
  tree.set('reviewers.json', reviewers);
  tree.set('tags.json', tags);
  // The kin rule example refers to a source and a lexeme that the ADR does not show.
  tree.set('te/sources/te-src-seed-relationships.json', {
    schema_version: 1,
    type: 'source',
    id: 'te-src-seed-relationships',
    language: 'te',
    source_type: 'native-speaker',
    title: 'Seed word list: Relationships, from the native speaker ns-1',
    url: null,
    accessed: '2026-12-05',
  });
  tree.set('te/lexemes/te-bava.json', {
    schema_version: 1,
    type: 'lexeme',
    id: 'te-bava',
    language: 'te',
    script: 'బావ',
    romanization_iso15919: 'bāva',
    romanization_casual: ['bava'],
    gloss_en: ['brother-in-law'],
    part_of_speech: 'noun',
    register: 'neutral',
    verification: { state: 'draft', reviewer: null, promoted_by: null, evidence: [], reopened: [] },
    revision: 1,
  });
  // The examples cite rows of the real batch files, so the tree carries them.
  for (const name of ['2026-12-05-seed-batch.md', '2026-12-06-batch2.md']) {
    tree.set(`review/${name}`, readFileSync(join(repoRoot, 'content', 'review', name), 'utf8'));
  }
  return structuredClone(tree);
}

const tempFolders: string[] = [];
// Each test file runs in its own process. Remove the temp folders when it ends.
process.on('exit', () => {
  for (const d of tempFolders) rmSync(d, { recursive: true, force: true });
});

/** Make an empty temp folder that is removed when the test process ends. */
export function tempFolder(): string {
  const dir = mkdtempSync(join(tmpdir(), 'content-tools-'));
  tempFolders.push(dir);
  return dir;
}

// Windows Defender scans each new file, so the helpers write as few files as they can.

/** The one copy of each batch file text in this process. Trees get hard links to it. */
const batchCopies = new Map<string, string>();
let batchFolder: string | undefined;

/** The path of the shared copy of a batch file with this text. */
function batchCopy(text: string): string {
  const found = batchCopies.get(text);
  if (found === undefined) {
    batchFolder ??= tempFolder();
    const path = join(batchFolder, `${batchCopies.size}.md`);
    writeFileSync(path, text);
    batchCopies.set(text, path);
    return path;
  }
  if (readFileSync(found, 'utf8') !== text) {
    throw new Error(
      'A test wrote into a review/*.md file of a tree in place. The file is a hard link that other trees share: remove it first, then write the new file.',
    );
  }
  return found;
}

/** Remove each entry under `dir` that is not a file of `tree` or a folder on the way to one. */
function prune(dir: string, prefix: string, tree: Tree): void {
  for (const entry of readdirSync(dir, { withFileTypes: true })) {
    const rel = prefix + entry.name;
    const abs = join(dir, entry.name);
    if (entry.isDirectory() && [...tree.keys()].some((key) => key.startsWith(`${rel}/`))) {
      prune(abs, `${rel}/`, tree);
    } else if (!entry.isFile() || !tree.has(rel)) {
      rmSync(abs, { recursive: true, force: true });
    }
  }
}

/**
 * Make `root` hold the files of `tree` and nothing else. A file that already has the right bytes is
 * not written again. Values that are strings are written raw.
 */
export function syncTree(root: string, tree: Tree): void {
  mkdirSync(root, { recursive: true });
  prune(root, '', tree);
  for (const [rel, v] of tree) {
    const abs = join(root, rel);
    const text = typeof v === 'string' ? v : JSON.stringify(v, null, 2) + '\n';
    if (existsSync(abs)) {
      if (readFileSync(abs).equals(Buffer.from(text))) continue;
      // Remove it first: a write in place would change the shared copy of a batch file.
      rmSync(abs);
    }
    mkdirSync(dirname(abs), { recursive: true });
    if (/^review\/[^/]+\.md$/.test(rel)) linkSync(batchCopy(text), abs);
    else writeFileSync(abs, text);
  }
}

/**
 * Write a tree to a fresh temp folder and return the folder. Use it when the test changes the
 * folder or keeps it. To change a `review/*.md` file in it, remove the file first.
 */
export function writeTree(tree: Tree): string {
  const root = tempFolder();
  syncTree(root, tree);
  return root;
}

let reused: string | undefined;

/**
 * Write a tree to the one reused folder of this process and return the folder. The next call
 * changes the folder, so use it only to read the tree at once, as `validateContent` does.
 */
export function reusedTree(tree: Tree): string {
  reused ??= tempFolder();
  syncTree(reused, tree);
  return reused;
}

export const FILES = {
  kannu: 'te/lexemes/te-kannu.json',
  tinu: 'te/lexemes/te-tinu.json',
  bava: 'te/lexemes/te-bava.json',
  example: 'te/examples/te-ex-nenu-annam-tinnanu.json',
  kin: 'te/kin/te-kin-bava-w-eb.json',
  source: 'te/sources/te-src-seed-body-parts.json',
  language: 'te/language.json',
};

export type Tree = Map<string, Json | string>;

/** The record parsed in a tree, to edit it in place. */
export function rec(tree: Tree, file: string): Json {
  return tree.get(file) as Json;
}

/** `te-kannu` to `te-eye2`: a copy of a lexeme under a new ID, with its form IDs renamed. */
export function cloneLexeme(tree: Tree, from: string, to: string): string {
  const src = JSON.stringify(tree.get(`te/lexemes/${from}.json`)).replaceAll(from, to);
  const file = `te/lexemes/${to}.json`;
  tree.set(file, JSON.parse(src) as Json);
  return file;
}

/** A non-native web source, for region citations. */
export function addWebSource(tree: Tree): string {
  tree.set('te/sources/te-src-wiki.json', {
    schema_version: 1,
    type: 'source',
    id: 'te-src-wiki',
    language: 'te',
    source_type: 'website',
    title: 'Wiktionary entry',
    url: 'https://te.wiktionary.org/w/index.php?title=x&oldid=1',
    accessed: '2026-12-05',
  });
  return 'te-src-wiki';
}

/**
 * Make te-kannu a complete native-verified record: every required aspect covered by an answered
 * row of batch 1 (A1 is answered "correct" there).
 */
export function makeKannuVerified(tree: Tree): Json {
  const k = rec(tree, FILES.kannu);
  k.questions = [];
  k.verification = {
    state: 'native-verified',
    reviewer: 'ns-1',
    promoted_by: 'maintainer-1',
    evidence: [
      {
        batch: '2026-12-05-seed-batch',
        item: 'A1',
        reviewer: 'ns-1',
        covers: ['script', 'meaning', 'register'],
        revision: 1,
      },
      {
        batch: '2026-12-05-seed-batch',
        item: 'B1',
        reviewer: 'ns-1',
        covers: ['romanization', 'forms'],
        targets: ['te-kannu', 'te-kannu-plural', 'te-kannu-oblique'],
        revision: 1,
      },
    ],
    reopened: [],
  };
  return k;
}

/** Make te-tinu `agent-checked`, so that it can replace a superseded item. */
export function makeTinuShip(tree: Tree): void {
  const tinu = rec(tree, FILES.tinu);
  tinu.sources = [{ source: 'te-src-seed-body-parts' }];
  Object.assign(tinu.verification as Json, { state: 'agent-checked', reviewer: 'linguist' });
}

/** Run the validator on a tree and give the errors. */
export function runTree(tree: Tree) {
  return validateContent({ root: reusedTree(tree), schemaDir });
}

/** Validate a tree after `edit` changed it. */
export function runWith(edit: (tree: Tree) => void) {
  const tree = validTree();
  edit(tree);
  return runTree(tree);
}

/** At least one of the error lines matches `pattern`. */
export function assertSome(errorLines: string[], pattern: RegExp): void {
  assert.ok(
    errorLines.some((l) => pattern.test(l)),
    `no error matches ${pattern}:\n${errorLines.join('\n')}`,
  );
}

/** `file: field: problem` lines, to match in a test. */
export function lines(list: ContentError[]): string[] {
  return list.map(formatError);
}
