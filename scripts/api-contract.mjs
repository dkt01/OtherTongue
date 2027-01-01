// Fails if the new OpenAPI document breaks the API contract of the old one inside the same
// path prefix (ADR-0015 section 2). CI runs it on each pull request. It needs oasdiff (scripts/oasdiff.mjs).
// Run it: node scripts/api-contract.mjs <old.json> <new.json> [<accepted list>]
// Exit 0: no breaking change. Exit 1: breaking changes. Exit 2: the check could not run.
import { execFileSync } from 'node:child_process';
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

import { oasdiffProgram } from './oasdiff.mjs';

// The changes that oasdiff does not count as breaking by default, and that ADR-0015 does.
const LEVELS = fileURLToPath(new URL('api-contract-levels.txt', import.meta.url));
// A security fix that the human approved on its pull request (ADR-0015 section 2, rule 8).
const ACCEPTED = new URL('api-contract-accepted.txt', import.meta.url);
const PREFIX = /^\/api\/v(\d+)\//;

const MISSING_OASDIFF =
  'oasdiff is not installed, so the API contract check cannot run. Run `node scripts/oasdiff.mjs`. See "API contract check" in docs/building.md.';

/** Runs oasdiff. A missing program gives an error that says how to install it. */
export function oasdiff(args, options) {
  try {
    return execFileSync(oasdiffProgram(), args, options);
  } catch (error) {
    if (error.code === 'ENOENT') throw new Error(MISSING_OASDIFF, { cause: error });
    throw error;
  }
}

const versionOf = (path) => {
  const match = PREFIX.exec(path);
  return match ? Number(match[1]) : undefined;
};

/** A new prefix is not checked against the old one: removes the paths of a replaced prefix. */
export function withoutReplacedPrefixes(oldDocument, newDocument) {
  const newVersions = new Set(
    Object.keys(newDocument.paths)
      .map(versionOf)
      .filter((version) => version !== undefined),
  );
  const newest = Math.max(0, ...newVersions);
  const paths = Object.entries(oldDocument.paths).filter(([path]) => {
    const version = versionOf(path);
    return !(version < newest && !newVersions.has(version));
  });
  return { ...oldDocument, paths: Object.fromEntries(paths) };
}

// A client treats every 5xx status as a temporary server error, so a new one is not breaking.
const isNewServerError = ({ id, text }) =>
  id === 'response-non-success-status-added' && /status `5(\d\d|XX)`/.test(text);

/** The breaking changes from the old document to the new one, as oasdiff reports them. */
export function breakingChanges(oldDocument, newDocument) {
  for (const document of [oldDocument, newDocument]) {
    if (!Object.keys(document.paths ?? {}).length) throw new Error('A document has no paths.');
  }
  const folder = mkdtempSync(join(tmpdir(), 'api-contract-'));
  try {
    const files = [withoutReplacedPrefixes(oldDocument, newDocument), newDocument].map(
      (document, index) => {
        const file = join(folder, `${index}.json`);
        writeFileSync(file, JSON.stringify(document));
        return file;
      },
    );
    const output = oasdiff(
      [
        'breaking',
        ...files,
        '--format=json',
        `--severity-levels=${LEVELS}`,
        '--allow-external-refs=false',
      ],
      { encoding: 'utf8', maxBuffer: 16 * 1024 * 1024 },
    );
    return JSON.parse(output || '[]').filter((change) => !isNewServerError(change));
  } finally {
    rmSync(folder, { recursive: true, force: true });
  }
}

/** One line for a change, as the command prints it and as the accepted list holds it. */
export const formatChange = ({ id, operation, path, text }) =>
  [[operation, path].filter(Boolean).join(' '), `${text} [${id}]`].filter(Boolean).join(': ');

/** The lines that are not in the accepted list. A line must match as a whole. */
export function notAccepted(lines, list) {
  const accepted = new Set(list.split('\n').map((entry) => entry.trim()));
  return lines.filter((entry) => !accepted.has(entry));
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  try {
    const [oldDocument, newDocument] = process.argv
      .slice(2, 4)
      .map((file) => JSON.parse(readFileSync(file, 'utf8')));
    const changes = breakingChanges(oldDocument, newDocument);
    const lines = changes.map(formatChange);
    const refused = notAccepted(lines, readFileSync(process.argv[4] ?? ACCEPTED, 'utf8'));
    for (const entry of lines) {
      if (refused.includes(entry)) console.log(entry);
      else console.log(`accepted: ${entry}\n::warning::Accepted breaking API change: ${entry}`);
    }
    if (refused.length) {
      console.log('::error::Breaking API change. See "API contract check" in docs/building.md.');
      process.exitCode = 1;
    } else {
      console.log('No breaking API change.');
    }
  } catch (error) {
    console.error(error.message);
    process.exitCode = 2;
  }
}
