// The commands that the queue runner can run. The permission checks and hooks of
// Claude Code do not see them, so this allowlist is the only guard
// (docs/factory-queue.md section 7). It lists only the commands that the runner
// uses now. A later bead adds its rows here, with a test.

import { spawnSync } from 'node:child_process';
import { LAUNCH_FLAGS } from './claude-launch.mjs';
import { POSIX_PROCESSES, WINDOWS_PROCESSES } from './cleanup-plan.mjs';
import { BD_ENV, BD_LIST, GIT, POWERSHELL_PROCESSES, PS_PROCESSES } from './factory-status.mjs';
import { BUILD_FOLDERS } from './remove-folder.mjs';

export const OPEN_PR_FIELDS =
  'number,title,headRefName,changedFiles,files,isCrossRepository,labels,statusCheckRollup,latestReviews';
export const PR_VIEW_FIELDS =
  'number,state,baseRefName,headRefName,isCrossRepository,mergedAt,mergeCommit';
export const MERGED_PR_FIELDS =
  'number,headRefName,baseRefName,isCrossRepository,mergedAt,mergeCommit';
export const MERGED_PR_LIST = [
  'pr',
  'list',
  '--state',
  'merged',
  '--limit',
  '1000',
  '--json',
  MERGED_PR_FIELDS,
];
export const USAGE_MAX_AGE_MINUTES = 100_000;
// --safe-mode and --tools keep hooks, MCP servers and tools out, also if a later
// CLI reads "/usage" as a prompt.
export const USAGE_COMMAND = [
  '-p',
  '/usage',
  '--output-format',
  'json',
  '--no-session-persistence',
  '--safe-mode',
  '--tools',
  '',
];

const BEAD = /^OtherTongue-[a-z0-9]+(\.\d+)*$/;
const NOTE = /^dispatched \d{4}-\d\d-\d\dT\d\d:\d\d:\d\dZ claude session [\w-]+$/;
const CLOSE_REASON = /^PR #\d+ merged \d{4}-\d\d-\d\d \([0-9a-f]{8}\)$/;

const exactly =
  (...expected) =>
  (args) =>
    args.length === expected.length &&
    expected.every((part, i) =>
      part instanceof RegExp ? part.test(args[i]) : part === String(args[i]),
    );

const launch = (args) =>
  args.length === LAUNCH_FLAGS.length + 4 &&
  args[0] === '--bg' &&
  args[1] === '-n' &&
  !args[2].startsWith('-') &&
  LAUNCH_FLAGS.every((flag, i) => args[3 + i] === flag) &&
  args.at(-1).startsWith('/build-bead OtherTongue-');

/** A read of git for one build folder of the list, as the removal helper runs it. */
const buildFolderRead = (start) => (args) =>
  BUILD_FOLDERS.includes(args.at(-1)) && exactly(...GIT, ...start, args.at(-1))(args);

const ALLOWED = {
  // The runner also checks before each stop that the queue started the session.
  claude: [
    exactly('agents', '--json', '--all'),
    exactly('logs', /^[0-9a-f]{8}$/),
    exactly('stop', /^[0-9a-f]{8}$/),
    launch,
    // No model call: it prints the usage limits (factory-queue.md section 6).
    exactly(...USAGE_COMMAND),
  ],
  bd: [
    exactly('--readonly', '--sandbox', 'list', '--all', '--limit', '0', '--json'),
    exactly('--sandbox', 'update', BEAD, '--append-notes', NOTE),
    exactly(...BD_LIST),
    exactly('--sandbox', 'close', BEAD, '--reason', CLOSE_REASON),
    exactly('--readonly', '--sandbox', 'history', BEAD, '--events', '--json'),
  ],
  gh: [
    exactly('pr', 'list', '--state', 'open', '--limit', '1000', '--json', OPEN_PR_FIELDS),
    exactly('pr', 'diff', /^\d+$/, '--name-only'),
    exactly('pr', 'view', /^\d+$/, '--json', PR_VIEW_FIELDS),
    exactly(...MERGED_PR_LIST),
  ],
  git: [
    exactly('worktree', 'list', '--porcelain'),
    exactly(...GIT, 'worktree', 'list', '--porcelain'),
    buildFolderRead(['check-ignore', '-q', '--']),
    buildFolderRead(['ls-files', '-z', '--']),
    exactly(...GIT, 'fetch', '--prune', 'origin'),
    exactly(...GIT, 'branch', '--show-current'),
    exactly(...GIT, 'status', '--porcelain', '--untracked-files=normal'),
    exactly(...GIT, 'pull', '--ff-only', 'origin', 'main'),
  ],
  node: [
    exactly('scripts/doctor.mjs', '--dispatch'),
    exactly('scripts/usage-limits.mjs', '--max-age', String(USAGE_MAX_AGE_MINUTES)),
    exactly('scripts/cleanup-apply.mjs', '--bead', BEAD, '--json'),
  ],
  'powershell.exe': [exactly(...POWERSHELL_PROCESSES), exactly(...WINDOWS_PROCESSES)],
  ps: [exactly(...PS_PROCESSES), exactly(...POSIX_PROCESSES)],
};

export class RefusedCommandError extends Error {}

export function assertAllowed(program, args) {
  if (!Object.hasOwn(ALLOWED, program) || !ALLOWED[program].some((match) => match(args))) {
    // Only the program and the first words: a later argument can be private text.
    const words = args.filter((a) => /^[a-z-]+$/.test(a)).slice(0, 3);
    throw new RefusedCommandError(
      `the queue does not permit this command: ${[program, ...words].join(' ')}`,
    );
  }
}

/** `run`, but only for a command of the allowlist. */
export const guarded = (run) => (program, args, options) => {
  assertAllowed(program, args);
  return run(program, args, options);
};

// Variables that Claude Code sets for one session. A new process must not get
// them. Settings of the user, such as CLAUDE_CONFIG_DIR, stay.
const SESSION_VARIABLE =
  /^(CLAUDECODE|AI_AGENT|CLAUDE_(PID|EFFORT|JOB_DIR)|CLAUDE_CODE_(SESSION|CHILD|MESSAGING|ENTRYPOINT|EXECPATH|SSE|HOST|STARTER|ALT_SCREEN)\w*)$/i;

export const withoutSessionEnv = (env) =>
  Object.fromEntries(Object.entries(env).filter(([name]) => !SESSION_VARIABLE.test(name)));

/** Runs a program with no shell and no console window. */
export function runProgram(program, args, { cwd, timeout = 55_000 } = {}) {
  return spawnSync(program === 'node' ? process.execPath : program, args, {
    cwd,
    timeout,
    env: {
      ...withoutSessionEnv(process.env),
      ...BD_ENV,
      GH_PROMPT_DISABLED: '1',
      GH_NO_UPDATE_NOTIFIER: '1',
      // A fetch must fail, not wait for a password.
      GIT_TERMINAL_PROMPT: '0',
      GIT_OPTIONAL_LOCKS: '0',
      // The full process list of ps has dates, which the reader expects in English.
      ...(program === 'ps' ? { LC_ALL: 'C' } : {}),
    },
    encoding: 'utf8',
    maxBuffer: 128 * 1024 * 1024,
    windowsHide: true,
  });
}
