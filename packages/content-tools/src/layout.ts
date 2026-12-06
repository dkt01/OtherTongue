import { existsSync, readdirSync, statSync } from 'node:fs';
import { join } from 'node:path';

/** Folders under `content/` that the schema checks skip (ADR-0008 section 1, rule 5). */
export const SKIPPED_FOLDERS = ['audio', 'fixtures', 'plans', 'review', 'seed', 'schema'] as const;

/** Record folder inside a language folder, and the record type it holds. */
export const TYPE_FOLDERS: Record<string, string> = {
  lexemes: 'lexeme',
  examples: 'example',
  kin: 'kin-rule',
  sources: 'source',
};

export interface RecordFile {
  /** Path relative to the content root, forward slashes. */
  rel: string;
  abs: string;
  /** Language folder name, or null for a root file. */
  language: string | null;
  /** The record folder (`lexemes`...), `language` for `language.json`, or `root`. */
  folder: string;
}

export interface Discovery {
  files: RecordFile[];
  /** Layout problems found while walking: `{ rel, problem }`. */
  problems: { rel: string; problem: string }[];
}

const LANGUAGE_FOLDER = /^[a-z]{2,3}$/;

function entries(dir: string) {
  return readdirSync(dir, { withFileTypes: true }).sort((a, b) => a.name.localeCompare(b.name));
}

/** Walk `content/` and list the files to validate, with layout problems (ADR-0008 section 1). */
export function discover(root: string): Discovery {
  const files: RecordFile[] = [];
  const problems: Discovery['problems'] = [];
  const skipped: readonly string[] = SKIPPED_FOLDERS;

  for (const f of ['reviewers.json', 'tags.json']) {
    if (existsSync(join(root, f)))
      files.push({ rel: f, abs: join(root, f), language: null, folder: 'root' });
  }

  for (const e of entries(root)) {
    if (!e.isDirectory() || skipped.includes(e.name)) continue;
    const dir = join(root, e.name);
    if (!existsSync(join(dir, 'language.json'))) {
      problems.push({
        rel: e.name,
        problem:
          'folder is not a language folder (it has no language.json) and is not on the skip list; check the name for a typo',
      });
      continue;
    }
    if (!LANGUAGE_FOLDER.test(e.name)) {
      problems.push({ rel: e.name, problem: 'language folder name must match ^[a-z]{2,3}$' });
    }
    files.push({
      rel: `${e.name}/language.json`,
      abs: join(dir, 'language.json'),
      language: e.name,
      folder: 'language',
    });
    for (const sub of entries(dir)) {
      if (sub.name === 'language.json') continue;
      const rel = `${e.name}/${sub.name}`;
      if (!sub.isDirectory() || !(sub.name in TYPE_FOLDERS)) {
        problems.push({
          rel,
          problem: `unexpected entry in a language folder; allowed: language.json, ${Object.keys(TYPE_FOLDERS).join(', ')}`,
        });
        continue;
      }
      for (const f of entries(join(dir, sub.name))) {
        const frel = `${rel}/${f.name}`;
        const fabs = join(dir, sub.name, f.name);
        if (f.isFile() && f.name.endsWith('.json') && statSync(fabs).isFile()) {
          files.push({ rel: frel, abs: fabs, language: e.name, folder: sub.name });
        } else {
          problems.push({
            rel: frel,
            problem: 'only <id>.json files are allowed in a record folder',
          });
        }
      }
    }
  }
  return { files, problems };
}
