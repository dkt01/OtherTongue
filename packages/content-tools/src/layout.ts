import { lstatSync, readdirSync } from 'node:fs';
import { join } from 'node:path';

/** Folders under `content/` that the schema checks skip (ADR-0008 section 1, rule 5). */
export const SKIPPED_FOLDERS = ['audio', 'fixtures', 'plans', 'review', 'seed', 'schema'] as const;

/** Record folder inside a language folder, and the record type it holds. */
export const TYPE_FOLDERS: Record<string, string> = {
  lexemes: 'lexeme',
  examples: 'example',
  kin: 'kin-rule',
  sources: 'source',
  tracks: 'track',
  units: 'unit',
  lessons: 'lesson',
  notes: 'note',
  festivals: 'festival',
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
const ROOT_FILES = ['reviewers.json', 'tags.json', 'shipped-ids.json', 'pack-version.json'];
/** Root files that other tools own. The schema checks do not read them. */
const UNCHECKED_ROOT_FILES = ['shipped-ids.json', 'pack-version.json'];
const SYMLINK_PROBLEM = 'symbolic links are not allowed in the content folder (not followed)';

function lstatOrNull(path: string) {
  try {
    return lstatSync(path);
  } catch {
    return null;
  }
}

function entries(dir: string) {
  return readdirSync(dir, { withFileTypes: true }).sort((a, b) => a.name.localeCompare(b.name));
}

/** Walk `content/` and list the files to validate, with layout problems (ADR-0008 section 1). */
export function discover(root: string): Discovery {
  const files: RecordFile[] = [];
  const problems: Discovery['problems'] = [];
  const skipped: readonly string[] = SKIPPED_FOLDERS;

  for (const e of entries(root)) {
    // Never follow a symbolic link: it can point outside the content folder (fork PRs in CI).
    if (e.isSymbolicLink()) {
      problems.push({ rel: e.name, problem: SYMLINK_PROBLEM });
      continue;
    }
    if (e.isFile()) {
      if (ROOT_FILES.includes(e.name)) {
        if (!UNCHECKED_ROOT_FILES.includes(e.name)) {
          files.push({ rel: e.name, abs: join(root, e.name), language: null, folder: 'root' });
        }
      } else if (e.name.endsWith('.json')) {
        problems.push({
          rel: e.name,
          problem: `unexpected JSON file in the content folder; allowed: ${ROOT_FILES.join(', ')}`,
        });
      }
      continue;
    }
    if (!e.isDirectory() || skipped.includes(e.name)) continue;
    const dir = join(root, e.name);
    const langFile = lstatOrNull(join(dir, 'language.json'));
    if (langFile === null) {
      problems.push({
        rel: e.name,
        problem:
          'folder is not a language folder (it has no language.json) and is not on the skip list; check the name for a typo',
      });
      continue;
    }
    if (langFile.isSymbolicLink() || !langFile.isFile()) {
      problems.push({ rel: `${e.name}/language.json`, problem: SYMLINK_PROBLEM });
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
      if (sub.isSymbolicLink()) {
        problems.push({ rel, problem: SYMLINK_PROBLEM });
        continue;
      }
      if (!sub.isDirectory() || !Object.hasOwn(TYPE_FOLDERS, sub.name)) {
        problems.push({
          rel,
          problem: `unexpected entry in a language folder; allowed: language.json, ${Object.keys(TYPE_FOLDERS).join(', ')}`,
        });
        continue;
      }
      for (const f of entries(join(dir, sub.name))) {
        const frel = `${rel}/${f.name}`;
        const fabs = join(dir, sub.name, f.name);
        if (f.isSymbolicLink()) {
          problems.push({ rel: frel, problem: SYMLINK_PROBLEM });
        } else if (f.isFile() && f.name.endsWith('.json')) {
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
