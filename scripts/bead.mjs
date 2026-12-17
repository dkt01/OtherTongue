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
For all other output, run bd show <id>.`;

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

function runBd(args) {
  return spawnSync('bd', ['--readonly', '--sandbox', ...args], {
    env: { ...process.env, ...BD_ENV },
    encoding: 'utf8',
    // Two attempts must fit in the 120 s default limit of the Bash tool.
    timeout: 55_000,
    maxBuffer: 128 * 1024 * 1024,
    windowsHide: true,
  });
}

/** Returns the exit code. */
export function main(ids, { run = runBd, out = console.log, err = console.error } = {}) {
  if (ids.length === 0 || ids.some((id) => id.startsWith('-'))) {
    const help = ids.includes('--help') || ids.includes('-h');
    (help ? out : err)(HELP);
    return help ? 0 : 2;
  }
  const args = ['show', ...ids, '--json', '--include-dependents', '--include-comments'];
  let result = run(args);
  // A timeout can be a slow start, so try one more time.
  if (result.error?.code === 'ETIMEDOUT') {
    err('bead: bd timed out. Trying once more.');
    result = run(args);
    if (result.error?.code === 'ETIMEDOUT') {
      err(`bead: bd timed out twice (55 s each). Run bd show ${ids.join(' ')} to see the problem.`);
      return 1;
    }
  }
  if (result.error) {
    err(`bead: could not run bd (${result.error.code})`);
    return 1;
  }
  // bd writes a missing id to stderr, and its exit code is 0 if it found another id.
  if (result.stderr?.trim()) err(result.stderr.trim());
  if (result.status !== 0) {
    if (!result.stderr?.trim()) err(result.stdout?.trim() || `bead: bd exit ${result.status}`);
    return 1;
  }
  let beads;
  try {
    beads = JSON.parse(result.stdout);
  } catch {
    err(`bead: bd did not print valid JSON. Run bd show ${ids.join(' ')} to see the problem.`);
    return 1;
  }
  out(beads.map(formatBead).join('\n\n'));
  return beads.length < ids.length ? 1 : 0;
}

if (process.argv[1] && realpathSync(process.argv[1]) === fileURLToPath(import.meta.url)) {
  process.exitCode = main(process.argv.slice(2));
}
