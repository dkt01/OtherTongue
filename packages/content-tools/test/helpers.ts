import { mkdirSync, mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const here = dirname(fileURLToPath(import.meta.url));
export const repoRoot = resolve(here, '../../..');
export const schemaDir = join(repoRoot, 'content', 'schema', 'v1');

export type Json = Record<string, unknown>;

/** Extract the example files of ADR-0008 section 15: path -> parsed JSON. */
export function adrExamples(): Map<string, Json> {
  const adr = readFileSync(join(repoRoot, 'docs/adr/0008-content-schema.md'), 'utf8');
  const section = adr.slice(adr.indexOf('## 15. Full examples'), adr.indexOf('### 15.5'));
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
  tags: [{ id: 'body', label_en: 'Body' }],
};

/** A full valid tree: the ADR examples plus the language, reviewer and tag files. */
export function validTree(): Map<string, Json | string> {
  const tree = new Map<string, Json | string>();
  for (const [p, v] of adrExamples()) tree.set(p.replace(/^content\//, ''), v);
  tree.set('te/language.json', language);
  tree.set('reviewers.json', reviewers);
  tree.set('tags.json', tags);
  return structuredClone(tree);
}

/** Write a tree to a fresh temp folder and return the folder. Values that are strings are written raw. */
export function writeTree(tree: Map<string, Json | string>): string {
  const root = mkdtempSync(join(tmpdir(), 'content-tools-'));
  for (const [rel, v] of tree) {
    const abs = join(root, rel);
    mkdirSync(dirname(abs), { recursive: true });
    writeFileSync(abs, typeof v === 'string' ? v : JSON.stringify(v, null, 2) + '\n');
  }
  return root;
}
