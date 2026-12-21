#!/usr/bin/env node
// Lists the ready beads that /dispatch can rank, and the ready beads that it
// must not launch, each with its reason. See docs/building.md.

import { spawnSync } from 'node:child_process';
import { realpathSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { BD_ENV } from './factory-status.mjs';

export const HELP = `Usage: node scripts/dispatch-candidates.mjs

Runs bd ready and prints JSON: {"candidates": [...], "removed": [{id, title, reason}]}.
A ready bead is removed if its acceptance criteria are empty, if it has the
label human, or if it is an epic or a milestone. Ask pm to write the criteria
of a bead that has none. The script changes nothing.`;

const NOT_WORK = new Set(['epic', 'milestone']);

/** The reason to remove a ready bead from the dispatch ranking, or null to keep it. */
export function removalReason(bead) {
  if (NOT_WORK.has(bead.issue_type)) return `type ${bead.issue_type}`;
  if ((bead.labels ?? []).includes('human')) return 'label human';
  if (typeof bead.acceptance_criteria !== 'string' || bead.acceptance_criteria.trim() === '') {
    return 'no acceptance criteria (ask pm to write them)';
  }
  return null;
}

export function split(beads) {
  const candidates = [];
  const removed = [];
  for (const bead of beads) {
    const reason = removalReason(bead);
    if (reason) removed.push({ id: bead.id, title: bead.title, reason });
    else candidates.push({ id: bead.id, title: bead.title, priority: bead.priority });
  }
  return { candidates, removed };
}

function runBd(args) {
  return spawnSync('bd', ['--readonly', '--sandbox', ...args], {
    env: { ...process.env, ...BD_ENV },
    encoding: 'utf8',
    timeout: 55_000,
    maxBuffer: 128 * 1024 * 1024,
    windowsHide: true,
  });
}

/** Returns the exit code. */
export function main(args, { run = runBd, out = console.log, err = console.error } = {}) {
  if (args.length > 0) {
    const help = args.includes('--help') || args.includes('-h');
    (help ? out : err)(HELP);
    return help ? 0 : 2;
  }
  const result = run(['ready', '--limit', '0', '--json']);
  if (result.error || result.status !== 0) {
    err(`dispatch-candidates: bd failed (${result.error?.code ?? `exit ${result.status}`})`);
    return 1;
  }
  let beads;
  try {
    // bd can print a line of text before the JSON.
    beads = JSON.parse(result.stdout.slice(result.stdout.indexOf('[')));
  } catch {
    err('dispatch-candidates: bd did not print valid JSON. Run bd ready --limit 0 --json.');
    return 1;
  }
  out(JSON.stringify(split(beads), null, 2));
  return 0;
}

if (process.argv[1] && realpathSync(process.argv[1]) === fileURLToPath(import.meta.url)) {
  process.exitCode = main(process.argv.slice(2));
}
