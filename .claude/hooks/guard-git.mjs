// PreToolUse hook for Bash and PowerShell. Used by Claude Code and by Codex.
// Codex passes the argument `codex`. It reports every shell as "Bash", also
// PowerShell on Windows, so there the command is checked as both dialects.
// Codex also runs no hook on input that it later types into a running shell,
// so in that mode the guard blocks a bare interactive shell, and any text that
// looks like a merge, quoted or not.
// Blocks: commits on a protected branch, pushes to a protected branch,
// skipping git hooks, and merging pull requests (only the human merges).
//
// The command is lexed (quotes, escapes, heredocs), so words inside commit
// messages do not count. The hook follows `cd X`, `git -C X` and
// `git checkout/switch` inside one command, so it checks the branch the
// command really acts on. It cannot see inside wrapped shells
// (`bash -c "..."`); GitHub branch protection is the second line.
import { execFileSync } from 'node:child_process';
import {
  readEvent,
  block,
  commandText,
  currentBranch,
  resolveDir,
  lex,
  PROTECTED_BRANCHES,
} from './lib.mjs';

function isLocalBranch(dir, name) {
  try {
    execFileSync('git', ['rev-parse', '--verify', '--quiet', `refs/heads/${name}`], {
      cwd: dir,
      stdio: 'ignore',
      timeout: 5000,
    });
    return true;
  } catch {
    return false;
  }
}

const event = await readEvent();
const command = commandText(event?.tool_input?.command);
if (!command) process.exit(0);

const codex = process.argv.includes('codex');
let dialects = [event.tool_name === 'PowerShell' ? 'powershell' : 'bash'];
if (codex && process.platform === 'win32') dialects = ['bash', 'powershell'];

const MERGE_TEXT = [
  /\bgh(\.exe)?\b[^\n;|&]*\bpr\s+merge\b/i,
  /\bstack\s+merge\b/i,
  /pulls\/\d+\/merge\b/,
];
if (codex && MERGE_TEXT.some((re) => re.test(command))) {
  block(
    'agents must not merge pull requests. The human merges. For a commit message or PR text that names a merge command, use git commit -F <file> or --body-file <file>.',
  );
}
const INTERPRETER =
  /(^|[\\/])(bash|sh|zsh|pwsh|powershell|cmd|wsl|node|py|python(3(\.\d+)?)?|perl|ruby)(\.exe)?$/i;
const INTERACTIVE_FLAG =
  /^(-i|-l|-il|-s|-q|-x|--login|--noprofile|--norc|--interactive|-NoProfile|-NoLogo|-NoExit|\/k)$/i;
/** True if the arguments start a program that then reads commands that are typed into it. */
const isInteractive = (args) =>
  args.every(
    (a, i) =>
      INTERACTIVE_FLAG.test(a) ||
      (/^-(Command|File)$/i.test(a) && args[i + 1] === '-') ||
      (a === '-' && /^-(Command|File)$/i.test(args[i - 1] ?? '')),
  );

const baseCwd = event.cwd || process.cwd();
let cwd = baseCwd;
const branchOverride = new Map(); // dir -> branch set by checkout/switch earlier in this command

function branchIn(dir) {
  if (branchOverride.has(dir)) return branchOverride.get(dir);
  const b = currentBranch(dir);
  // If the directory could not be read (bad path, ~, $VAR), do not fail open:
  // fall back to the session directory.
  if (!b && dir !== baseCwd) return branchOverride.get(baseCwd) ?? currentBranch(baseCwd);
  return b;
}

const isGit = (t) => /(^|[\\/])git(\.exe)?$/i.test(t);
const isProtected = (b) => PROTECTED_BRANCHES.has(b);

function check(tokens) {
  // Skip leading VAR=value assignments and wrapper words (env, command, time, ...).
  let k = 0;
  while (
    k < tokens.length &&
    (/^[A-Za-z_][A-Za-z0-9_]*=/.test(tokens[k]) ||
      /^(env|command|builtin|time|exec|nohup|sudo|nice|rtk|&)$/.test(tokens[k]) ||
      (tokens[k] === 'proxy' && tokens[k - 1] === 'rtk'))
  ) {
    k++;
  }
  const t = tokens.slice(k);
  if (!t.length) return;
  const head = t[0];

  if (codex && INTERPRETER.test(head) && isInteractive(t.slice(1)))
    block(
      'do not start an interactive shell. Codex runs no hook on the input you type into it. Run each command on its own.',
    );

  // Directory changes.
  if (/^(cd|pushd|Set-Location|sl|Push-Location)$/i.test(head)) {
    const target = t.slice(1).find((a) => !a.startsWith('-'));
    if (target) cwd = resolveDir(cwd, target);
    return;
  }

  // gh-stack extension binary or the `gs` alias: `merge` is blocked.
  if (/(^|[\\/])(gh-stack|gs)(\.exe)?$/i.test(head)) {
    if (t.slice(1).some((a) => a === 'alias'))
      block('do not run gh-stack alias. It installs a wrapper that skips this hook.');
    if (t.slice(1).some((a) => a === 'merge'))
      block('agents must not merge stacked pull requests (gh-stack merge). The human merges.');
    return;
  }

  // GitHub CLI merges.
  if (/(^|[\\/])gh(\.exe)?$/i.test(head)) {
    // Drop gh global flags (-R/--repo take a value) before matching the sub-command.
    const g = [];
    for (let j = 1; j < t.length; j++) {
      if (t[j] === '-R' || t[j] === '--repo') j++;
      else if (!t[j].startsWith('-')) g.push(t[j]);
    }
    const ext =
      (g[0] === 'extension' || g[0] === 'extensions' || g[0] === 'ext') && g[1] === 'exec' ? 2 : 0;
    if (
      g[ext] === 'alias' &&
      g[ext + 1] === 'set' &&
      g.slice(ext + 2).some((a) => /stack|merge/.test(a))
    )
      block('do not make a gh alias for stack or merge commands.');
    if (g[ext] === 'stack' && g[ext + 1] === 'alias')
      block('do not run gh stack alias. It installs a wrapper that skips this hook.');
    if (g[ext] === 'stack' && g[ext + 1] === 'merge')
      block('agents must not merge stacked pull requests (gh stack merge). The human merges.');
    if (g[0] === 'pr' && g[1] === 'merge')
      block('agents must not merge pull requests. The human merges.');
    if (
      g[0] === 'api' &&
      t.some((a) => /\b(mergePullRequest|enablePullRequestAutoMerge|mergeBranch)\b/i.test(a))
    )
      block('agents must not merge pull requests (GraphQL merge mutation). The human merges.');
    if (g[0] === 'api' && t.some((a) => /pulls\/\d+\/merge\b/.test(a))) {
      block('agents must not merge pull requests (gh api .../merge). The human merges.');
    }
    return;
  }

  if (!isGit(head)) return;

  // git global options.
  let dir = cwd;
  let i = 1;
  while (i < t.length && t[i].startsWith('-')) {
    const opt = t[i];
    if (opt === '-C') {
      dir = resolveDir(dir, t[i + 1] ?? '.');
      i += 2;
    } else if (opt === '-c') {
      if (/^core\.hookspath=/i.test(t[i + 1] ?? ''))
        block('do not override core.hooksPath. It skips git hooks.');
      i += 2;
    } else {
      i += 1;
    }
  }
  const sub = t[i];
  // Drop redirect tokens (2>&1, >out.txt) so they are not read as arguments.
  const args = t.slice(i + 1).filter((a) => !/^(\d*|&)[<>]/.test(a));

  if (sub === 'config' && args.some((a) => /^core\.hookspath$/i.test(a))) {
    block('do not change core.hooksPath. It skips git hooks.');
  }

  if ((sub === 'commit' || sub === 'push') && args.includes('--no-verify')) {
    block('do not skip git hooks (--no-verify). Fix the hook failure instead.');
  }

  if (sub === 'commit') {
    if (args.some((a) => /^-[a-zA-Z]*n[a-zA-Z]*$/.test(a)))
      block('do not skip git hooks (-n). Fix the hook failure instead.');
    const branch = branchIn(dir);
    if (isProtected(branch))
      block(`do not commit on "${branch}". Create a branch: git checkout -b bead/<id>-<slug>`);
  }

  if (sub === 'push') {
    if (args.includes('--all') || args.includes('--mirror')) {
      block(
        'do not use git push --all or --mirror. They push protected branches. Push your bead branch by name.',
      );
    }
    const branch = branchIn(dir);
    const positional = args.filter((a) => !a.startsWith('-'));
    const refspecs = positional.slice(1); // first positional is the remote
    const destinations = refspecs.map((r) => {
      const dst = r.includes(':') ? r.split(':').pop() : r;
      const name = dst.replace(/^\+/, '').replace(/^refs\/heads\//, '');
      return name === 'HEAD' || name === '@' ? branch : name;
    });
    if (destinations.some(isProtected))
      block('do not push to a protected branch. Push your bead branch and open a PR.');
    if (refspecs.length === 0 && isProtected(branch))
      block(`you are on "${branch}". Do not push it. Push your bead branch.`);
  }

  if (sub === 'checkout' || sub === 'switch') {
    const create = args.findIndex((a) => /^-[bBcC]$/.test(a) || a === '--orphan');
    const track = args.findIndex((a) => a === '-t' || a === '--track');
    const positional = args.filter((a) => !a.startsWith('-'));
    if (create !== -1) {
      if (args[create + 1]) branchOverride.set(dir, args[create + 1]);
    } else if (track !== -1 && args[track + 1]) {
      // -t origin/main creates and checks out local "main".
      branchOverride.set(dir, args[track + 1].split('/').pop());
    } else if (!args.includes('--') && positional.length === 1) {
      // `git checkout <file>` restores a file and does not change the branch.
      // Two or more positionals (`git checkout main a.txt`) is a path checkout.
      // Record a target only if it is protected or is a real local branch.
      const target = positional[0];
      if (isProtected(target) || sub === 'switch' || isLocalBranch(dir, target)) {
        branchOverride.set(dir, target);
      }
    }
  }
}

for (const dialect of dialects) {
  cwd = baseCwd;
  branchOverride.clear();
  for (const tokens of lex(command, dialect)) check(tokens);
}

process.exit(0);
