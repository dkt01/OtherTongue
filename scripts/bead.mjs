#!/usr/bin/env node
// A short form of `bd show` for agents. It prints every text field of a bead in
// full. It removes the padding, the repeated titles of closed linked beads and
// the dispatch lines that a later dispatch line replaced. See docs/building.md.

import { spawnSync } from 'node:child_process';
import { realpathSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { BD_ENV } from './factory-status.mjs';

export const HELP = `Usage: node scripts/bead.mjs <id>...

Prints each bead: description, design, acceptance criteria, notes, comments and
linked beads. A closed linked bead shows as its id only. Of the lines
"dispatched <time> <tool> session <id>" in the notes, only the last one shows.
For all other output, run bd show <id>.
Each bead prints as soon as it is read. If there is no time left, the script
names the ids that it did not read and exits with code 1. If bd cannot start,
the script stops and exits with code 1.`;

const TEXT = [
  ['description', 'Description'],
  ['design', 'Design'],
  ['acceptance_criteria', 'Acceptance criteria'],
  ['notes', 'Notes'],
  ['close_reason', 'Close reason'],
];

// Fields that the first line shows, that TEXT or the links show, or that hold
// only bookkeeping. A field that is not here prints as `name: value`, so that a
// new bd field is not lost.
const SKIP = new Set([
  ...TEXT.map(([key]) => key),
  ...['id', 'title', 'status', 'priority', 'issue_type', 'parent', 'comments'],
  ...['dependencies', 'dependents', 'dependency_count', 'dependent_count', 'comment_count'],
  ...['owner', 'created_at', 'created_by', 'updated_at', 'started_at'],
  ...['lease_expires_at', 'heartbeat_at', 'revision'],
]);

const LINKS = {
  dependencies: { blocks: 'depends on', 'parent-child': 'parent' },
  dependents: { blocks: 'blocks', 'parent-child': 'child', 'discovered-from': 'discovered here' },
};

const DISPATCH = /^dispatched \S+ (?:claude|codex) session \S+[ \t]*$/;

const clean = (text) =>
  String(text)
    .replace(/\r/g, '')
    .replace(/[ \t]+$/gm, '')
    .replace(/\n{3,}/g, '\n\n')
    .replace(/^\n+|\n+$/g, '');

function trimNotes(notes, id) {
  const lines = notes.split('\n');
  const dispatched = lines.flatMap((line, i) => (DISPATCH.test(line) ? [i] : []));
  if (dispatched.length < 2) return notes;
  const old = new Set(dispatched.slice(0, -1));
  const kept = lines.filter((_, i) => !old.has(i));
  return [`(${old.size} earlier dispatch lines not shown: bd show ${id})`, ...kept].join('\n');
}

function links(bead) {
  const groups = new Map();
  for (const [field, names] of Object.entries(LINKS)) {
    for (const link of bead[field] ?? []) {
      const type = link.dependency_type ?? 'link';
      const name = names[type] ?? (field === 'dependents' ? `${type} (from)` : type);
      // An open bead shows its title. A closed one shows only its id.
      const text =
        link.status === 'closed' ? link.id : `${link.id} [${link.status}] ${link.title ?? ''}`;
      if (!groups.has(name)) groups.set(name, { open: [], closed: [] });
      groups.get(name)[link.status === 'closed' ? 'closed' : 'open'].push(text.trim());
    }
  }
  return [...groups].flatMap(([name, { open, closed }]) => [
    ...open.map((text) => `${name}: ${text}`),
    ...(closed.length ? [`${name} (closed): ${closed.join(', ')}`] : []),
  ]);
}

function formatValue(value) {
  if (typeof value !== 'object') return String(value);
  const list = Array.isArray(value) && value.every((item) => typeof item !== 'object');
  return list ? value.join(', ') : JSON.stringify(value);
}

export function formatBead(bead) {
  const head = [bead.id, bead.status, `P${bead.priority}`, bead.issue_type].join(' | ');
  const out = [`# ${head}`, bead.title];
  for (const [key, value] of Object.entries(bead)) {
    if (SKIP.has(key) || value === null || value === '') continue;
    out.push(`${key}: ${formatValue(value)}`);
  }
  out.push(...links(bead));
  for (const [key, title] of TEXT) {
    if (!bead[key]) continue;
    const text = clean(bead[key]);
    out.push(`## ${title}`, key === 'notes' ? trimNotes(text, bead.id) : text);
  }
  if (bead.comments?.length) {
    out.push('## Comments');
    for (const c of bead.comments) out.push(`${c.author} ${c.created_at}: ${clean(c.text)}`);
  }
  return out.join('\n');
}

// One try can wait this long for bd.
const TRY_MS = 55_000;
// All reads must end before the 120 s default limit of the Bash tool.
const TOTAL_MS = 110_000;
// Do not start a call with less time than this.
const MIN_MS = 5_000;

function runBd(args, timeout) {
  return spawnSync('bd', ['--readonly', '--sandbox', ...args], {
    env: { ...process.env, ...BD_ENV },
    encoding: 'utf8',
    timeout,
    maxBuffer: 128 * 1024 * 1024,
    windowsHide: true,
  });
}

/** Reads one bead. Returns { bead }, { failed: true }, { slow: true } or { broken: true }. */
function readBead(id, { run, err, left }) {
  const args = ['show', id, '--json', '--include-dependents', '--include-comments'];
  let result;
  // A timeout can be a slow start, so try one more time.
  for (let tries = 1; tries <= 2; tries += 1) {
    const timeout = Math.min(TRY_MS, left());
    if (timeout < MIN_MS) return { slow: true };
    result = run(args, timeout);
    if (result.error?.code !== 'ETIMEDOUT') break;
    err(`bead: bd timed out on ${id} (try ${tries} of 2).`);
  }
  if (result.error?.code === 'ETIMEDOUT') return { slow: true };
  if (result.error) {
    err(`bead: could not run bd (${result.error.code})`);
    return { broken: true };
  }
  // bd writes a missing id to stderr.
  if (result.stderr?.trim()) err(result.stderr.trim());
  if (result.status !== 0) {
    if (!result.stderr?.trim()) err(result.stdout?.trim() || `bead: bd exit ${result.status}`);
    return { failed: true };
  }
  try {
    const beads = JSON.parse(result.stdout);
    const [bead] = beads;
    if (bead) return { bead };
    if (Array.isArray(beads) && beads.length === 0) {
      err(`bead: bd found no bead for ${id}.`);
      return { failed: true };
    }
  } catch {
    // The message below covers this.
  }
  err(`bead: bd did not print valid JSON. Run bd show ${id} to see the problem.`);
  return { failed: true };
}

/**
 * Returns the exit code. Reads one bead in each call to bd and prints it at once.
 * So a slow bead does not hide the beads read before it, and a missing bead does
 * not hide the others. Other sessions can take the bd lock between two calls.
 */
export function main(
  ids,
  { run = runBd, out = console.log, err = console.error, now = Date.now } = {},
) {
  if (ids.length === 0 || ids.some((id) => id.startsWith('-'))) {
    const help = ids.includes('--help') || ids.includes('-h');
    (help ? out : err)(HELP);
    return help ? 0 : 2;
  }
  const end = now() + TOTAL_MS;
  const left = () => end - now();
  let printed = 0;
  let code = 0;
  for (const [i, id] of ids.entries()) {
    const { bead, slow, broken } = readBead(id, { run, err, left });
    if (bead) {
      out(`${printed ? '\n' : ''}${formatBead(bead)}`);
      printed += 1;
      continue;
    }
    code = 1;
    // If bd cannot start, it cannot start for the other ids.
    if (broken) break;
    if (slow) {
      const rest = ids.slice(i).join(' ');
      err(
        `bead: no time left. Not read: ${rest}. Run node scripts/bead.mjs ${rest} again. ` +
          `If it fails again, run bd show ${id} to see the problem.`,
      );
      break;
    }
  }
  return code;
}

if (process.argv[1] && realpathSync(process.argv[1]) === fileURLToPath(import.meta.url)) {
  process.exitCode = main(process.argv.slice(2));
}
