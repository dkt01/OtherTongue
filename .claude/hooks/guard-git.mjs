// PreToolUse hook for Bash and PowerShell. Used by Claude Code and by Codex.
// Codex passes the argument `codex`. It reports every shell as "Bash", also
// PowerShell on Windows, so there the command is checked as both dialects.
// Codex also runs no hook on input that it later types into a running shell,
// so in that mode the guard blocks a bare interactive shell, and any text that
// looks like a merge, quoted or not.
// Blocks: commits on a protected branch, pushes to a protected branch,
// skipping git hooks, merging pull requests (only the human merges), and, on
// Windows, `git worktree remove` of a worktree that contains a link, or of a
// folder that the hook cannot identify.
//
// Merges are blocked as `gh pr merge`, `gh stack merge`, a merge URL or
// mutation in `gh api`, a merge URL in `curl`, and the commands that install a
// gh alias.
//
// The command is lexed (quotes, escapes, heredocs), so words inside commit
// messages do not count. The same rules apply after wrapper programs
// (`timeout`, `xargs`, `env`, `nice`, `sudo`) and shell keywords (`if`, `do`,
// ...), inside the string of `bash -c`, `sh -c`, `eval`, `iex` and `cmd /c`,
// and to the program that `Start-Process` starts. The hook follows `cd X`,
// `git -C X` and `git checkout/switch` inside one command, so it checks the
// branch the command really acts on. It guards against mistakes and is not a
// sandbox: see "Known gaps" in README.md.
import { execFileSync } from 'node:child_process';
import { readdirSync, statSync } from 'node:fs';
import { isAbsolute, join } from 'node:path';
import {
  readEvent,
  block,
  commandText,
  currentBranch,
  resolveDir,
  lex,
  PROTECTED_BRANCHES,
} from './lib.mjs';

// git config: true only if the arguments are a read-only query. Fail closed: an
// unknown option, a write option or a value to set makes the answer false.
const CONFIG_READ_FLAGS = new Set([
  '--get',
  '--get-all',
  '--get-regexp',
  '--get-urlmatch',
  '-l',
  '--list',
]);
// Write flags. isReadOnlyConfig returns false for these before it checks any allow list.
const CONFIG_WRITE_FLAGS = new Set([
  '--add',
  '--replace-all',
  '--unset',
  '--unset-all',
  '-e',
  '--edit',
  '--rename-section',
  '--remove-section',
]);
const CONFIG_PLAIN_FLAGS = new Set([
  '--local',
  '--global',
  '--system',
  '--worktree',
  '--show-origin',
  '--show-scope',
  '-z',
  '--null',
  '--includes',
  '--no-includes',
  '--name-only',
  '--fixed-value',
  '--bool',
  '--int',
  '--bool-or-int',
  '--bool-or-str',
  '--path',
  '--expiry-date',
  '--no-type',
  '--all',
  '--regexp',
  '--show-names',
  '--no-show-names',
]);
const CONFIG_VALUE_FLAGS = new Set([
  '-f',
  '--file',
  '--blob',
  '--type',
  '-t',
  '--default',
  '--comment',
]);
// The args are raw tokens, so a quoted redirect-like value such as '>x' counts as a value.
// `brk` is true if a backtick, bracket or brace ended the segment. The value may follow it.
function isReadOnlyConfig(args, brk = false) {
  let read = false;
  const positional = [];
  for (let k = 0; k < args.length; k++) {
    const a = args[k];
    if (!a.startsWith('-') || a === '-') {
      positional.push(a);
      continue;
    }
    const name = a.split('=')[0];
    if (CONFIG_WRITE_FLAGS.has(name)) return false;
    if (CONFIG_READ_FLAGS.has(name)) read = true;
    else if (CONFIG_VALUE_FLAGS.has(name)) {
      if (!a.includes('=')) k++;
    } else if (!CONFIG_PLAIN_FLAGS.has(name) && !/^--(file|blob|type|default)=/.test(a))
      return false;
  }
  const first = positional[0];
  if (first === 'get' || first === 'list') return true;
  if (/^(set|unset|edit|rename-section|remove-section)$/.test(first ?? '')) return false;
  // Old form: "git config <key>" reads. "git config <key> <value>" writes.
  return read || (positional.length <= 1 && !brk);
}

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

// Test-only override: OT_HOOK_PLATFORM is used only when NODE_ENV=test.
const platform =
  (process.env.NODE_ENV === 'test' && process.env.OT_HOOK_PLATFORM) || process.platform;

/**
 * The first junction or symbolic link under `root`. Does not go into links.
 * Blocks the command if it cannot read a folder.
 */
function findLink(root) {
  const pending = [root];
  while (pending.length) {
    const dir = pending.pop();
    let entries;
    try {
      entries = readdirSync(dir, { withFileTypes: true });
    } catch (e) {
      if (e.code === 'ENOENT' || e.code === 'ENOTDIR') continue;
      block(`cannot check "${dir}" for links (${e.code}). Do not remove the worktree.`);
    }
    for (const entry of entries) {
      const path = join(dir, entry.name);
      if (entry.isSymbolicLink()) return path;
      if (entry.isDirectory()) pending.push(path);
    }
  }
  return undefined;
}

/**
 * The folders that `git worktree remove <target>` can mean: the path itself, or
 * a worktree whose path ends with `target`.
 */
function worktreeFolders(dir, target) {
  const folders = [resolveDir(dir, target)];
  if (isAbsolute(target)) return folders;
  const norm = (p) => p.replaceAll('\\', '/').replace(/\/+$/, '').toLowerCase();
  try {
    const list = execFileSync('git', ['worktree', 'list', '--porcelain'], {
      cwd: dir,
      encoding: 'utf8',
      stdio: ['ignore', 'pipe', 'ignore'],
      timeout: 5000,
    });
    for (const [, path] of list.matchAll(/^worktree (.+?)\r?$/gm))
      if (norm(path).endsWith(`/${norm(target)}`)) folders.push(path);
  } catch {
    // Not a repository: git fails too.
  }
  return folders;
}

function isDirectory(path) {
  try {
    return statSync(path).isDirectory();
  } catch {
    return false;
  }
}

// Git Bash maps `/tmp/x` to a folder that Node does not know. `/c/x` is drive C.
// Uses the real platform: on Linux, `/tmp/x` is a normal path.
const isMsysPath = (p) => process.platform === 'win32' && /^\/(?![a-z](\/|$))/i.test(p);

/** True if the folder is unknown after a change to `path`. No path: `cd`, `cd -`. */
const losesFolder = (lost, path) => !path || isMsysPath(path) || (lost && !isAbsolute(path));

// A redirect with a space before its file: `<`, `>`, `2>>`.
const BARE_REDIRECT = /^(\d*|&)(<+|>+&?)$/;
const REDIRECT = /^(\d*|&)[<>]/;

/** On Windows, `git worktree remove` deletes the files in the target of a junction. */
function checkWorktreeRemove(dir, args, { lost, xargs }) {
  if (platform !== 'win32') return;
  const literal =
    'Give git worktree remove the literal absolute path of the worktree, in quotes, so that the hook can check it for links.';
  if (xargs) block(`do not run git worktree remove with xargs. ${literal}`);
  // `$(...)` leaves an empty token: the lexer splits at the parenthesis.
  const targets = args.filter(
    (a, i) => a && !a.startsWith('-') && !REDIRECT.test(a) && !BARE_REDIRECT.test(args[i - 1]),
  );
  if (!targets.length && !args.some((a) => a === '-h' || a === '--help')) block(literal);
  for (const target of targets) {
    // The shell expands these. `~` counts only at the start: RUNNER~1 is a real name.
    if (target.startsWith('~') || /[$%*?]/.test(target.replace(/^\\\\\?\\/, ''))) block(literal);
    if (isMsysPath(target)) block(literal);
    // A relative path needs the folder that git runs in.
    if (!isAbsolute(target) && (lost || !isDirectory(dir))) block(literal);
    const folders = worktreeFolders(dir, target).filter(isDirectory);
    if (!folders.length)
      block(
        `cannot find the folder "${target}". ${literal} If the folder is already gone, use git worktree prune.`,
      );
    for (const folder of folders) {
      const link = findLink(folder);
      if (link)
        block(
          `"${link}" is a link. git worktree remove deletes the files in its target, even outside the worktree. Follow "Remove a worktree folder" in .claude/skills/cleanup/SKILL.md.`,
        );
    }
  }
}

const event = await readEvent();
const command = commandText(event?.tool_input?.command);
if (!command) process.exit(0);

const codex = process.argv.includes('codex');
let dialects = [event.tool_name === 'PowerShell' ? 'powershell' : 'bash'];
if (codex && process.platform === 'win32') dialects = ['bash', 'powershell'];

// REST paths that merge a pull request, or one branch into another.
const MERGE_URL = /pulls\/\d+\/merge\b|repos\/[^/\s]+\/[^/\s]+\/merges\b/;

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
let cwdLost = false; // true after a directory change that the hook cannot follow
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

// Wrapper programs that run the command after their own options. `short` and
// `long` name the options whose value is the next token. `operands` counts the
// arguments before the command (the duration of `timeout`).
const WRAPPERS = {
  env: { short: 'uC', long: ['--unset', '--chdir'] },
  nice: { short: 'n', long: ['--adjustment'] },
  sudo: {
    short: 'CDghpRrtTUu',
    long: ['--user', '--group', '--host', '--prompt', '--chdir', '--role', '--type'],
  },
  timeout: { short: 'ks', long: ['--signal', '--kill-after'], operands: 1 },
  xargs: {
    short: 'adEILnPs',
    long: ['--arg-file', '--delimiter', '--max-args', '--max-procs', '--max-chars'],
  },
};
const WRAPPER = /(?:^|[\\/])(env|nice|sudo|timeout|xargs)(?:\.exe)?$/i;
const PLAIN_PREFIX = /^(command|builtin|time|exec|nohup|rtk|&|if|then|elif|else|do|while|until|!)$/;

/** Drop leading VAR=value assignments, shell keywords and wrappers with their options. */
function unwrap(tokens) {
  let k = 0;
  while (k < tokens.length) {
    const word = tokens[k];
    const wrapper = word.match(WRAPPER)?.[1].toLowerCase();
    if (wrapper) {
      const { short, long, operands = 0 } = WRAPPERS[wrapper];
      // `-n 10` and `-Eu me` take the next token. `-n10` and `--user=me` do not.
      const takesNext = new RegExp(`^-[^-${short}]*[${short}]$`);
      k++;
      while (tokens[k]?.startsWith('-')) {
        const option = tokens[k++];
        if (long.includes(option) || takesNext.test(option)) k++;
      }
      k += operands;
    } else if (
      /^[A-Za-z_][A-Za-z0-9_]*=/.test(word) ||
      PLAIN_PREFIX.test(word) ||
      (word === 'proxy' && tokens[k - 1] === 'rtk')
    ) {
      k++;
    } else {
      break;
    }
  }
  return tokens.slice(k);
}

/** The script of `bash -c "..."` or `sh -lc "..."`. Undefined for any other call. */
function shellScript(args) {
  let hasC = false;
  for (let i = 0; i < args.length; i++) {
    if (!/^[-+]/.test(args[i])) return hasC ? args[i] : undefined;
    if (/^-[a-zA-Z]*c[a-zA-Z]*$/.test(args[i])) hasC = true;
    if (/^[-+][a-zA-Z]*[oO]$/.test(args[i])) i++; // -o pipefail
  }
  return undefined;
}

/** The command that `Start-Process` starts, if it is git or a GitHub CLI. */
function startedCommand(args) {
  const program = /(^|[\\/])(gh|gh-stack|gs|git)(\.exe)?$/i;
  const fileFlag = args.findIndex((a) => /^-FilePath$/i.test(a));
  const file = fileFlag === -1 ? args.find((a) => program.test(a)) : args[fileFlag + 1];
  if (!program.test(file ?? '')) return [];
  // The arguments follow -ArgumentList, or else the program name.
  const listFlag = args.findIndex((a) => /^-(ArgumentList|Args)$/i.test(a));
  const rest = args.slice((listFlag === -1 ? args.indexOf(file) : listFlag) + 1);
  // `'pr', 'merge'` and "pr merge" are the same arguments.
  const segments = lex(rest.join(' ').replaceAll(',', ' '), 'powershell');
  const command = [file, ...segments.flat()];
  // flat() drops the brk mark of each segment, so copy it.
  command.brk = segments.some((s) => s.brk);
  return command;
}

/** Check every command in a script. */
function checkScript(script, dialect, depth = 0, brk = false) {
  // `gh api` fills in {owner} and {repo}. The lexer would split a URL at a brace.
  const text = script.replace(/\{(owner|repo|branch)\}/g, '$1');
  for (const tokens of lex(text, dialect)) {
    // A value can follow the script (cmd /c "..." (x), xargs). Mark each segment.
    if (brk) tokens.brk = true;
    check(tokens, depth);
  }
}

/** A child shell: a `cd` inside it does not change the directory of the outer command. */
function inChildShell(run) {
  const outer = [cwd, cwdLost];
  run();
  [cwd, cwdLost] = outer;
}

function check(tokens, depth) {
  if (depth > 5)
    block('too many commands wrapped in each other. Run the inner command on its own.');
  const t = unwrap(tokens);
  if (!t.length) return;
  const head = t[0];
  const wrappers = tokens.slice(0, tokens.length - t.length);
  const xargsWrapped = wrappers.some((w) => w.match(WRAPPER)?.[1].toLowerCase() === 'xargs');

  if (codex && INTERPRETER.test(head) && isInteractive(t.slice(1)))
    block(
      'do not start an interactive shell. Codex runs no hook on the input you type into it. Run each command on its own.',
    );

  // Commands that are given as a string.
  if (/(^|[\\/])(bash|sh)(\.exe)?$/i.test(head)) {
    const script = shellScript(t.slice(1));
    if (script !== undefined) inChildShell(() => checkScript(script, 'bash', depth + 1));
    return;
  }
  if (/(^|[\\/])cmd(\.exe)?$/i.test(head)) {
    // Git Bash users write //c.
    const flag = t.findIndex((a) => /^\/\/?[ck]$/i.test(a));
    if (flag === -1) return;
    const inner = t.slice(flag + 1);
    // The PowerShell lexer keeps the backslashes of Windows paths.
    // slice() makes a new array, so copy the brk mark to it.
    // xargs adds arguments after the inner command too.
    inner.brk = Boolean(tokens.brk) || xargsWrapped;
    inChildShell(() =>
      inner.length === 1
        ? checkScript(inner[0], 'powershell', depth + 1, inner.brk)
        : check(inner, depth + 1),
    );
    return;
  }
  if (head === 'eval') return checkScript(t.slice(1).join(' '), 'bash', depth + 1);
  if (/^(iex|Invoke-Expression)$/i.test(head)) {
    const script = t.slice(1).filter((a) => !/^-Command$/i.test(a));
    return checkScript(script.join(' '), 'powershell', depth + 1);
  }
  if (/^(Start-Process|saps|start)$/i.test(head)) {
    const started = startedCommand(t.slice(1));
    started.brk ||= Boolean(tokens.brk);
    return check(started, depth + 1);
  }

  if (/(^|[\\/])curl(\.exe)?$/i.test(head)) {
    if (t.some((a) => MERGE_URL.test(a)))
      block('agents must not merge pull requests or branches (curl merge URL). The human merges.');
    return;
  }

  // Directory changes.
  if (/^(cd|pushd|Set-Location|sl|Push-Location)$/i.test(head)) {
    const target = t.slice(1).find((a) => !a.startsWith('-'));
    cwdLost = losesFolder(cwdLost, target);
    if (target) cwd = resolveDir(cwd, target);
    return;
  }
  if (/^(popd|Pop-Location)$/i.test(head)) {
    cwdLost = true;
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
    if (g[ext] === 'alias' && g[ext + 1] === 'import')
      block('do not run gh alias import. It can install a wrapper that skips this hook.');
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
    if (g[0] === 'api' && t.some((a) => MERGE_URL.test(a))) {
      block(
        'agents must not merge pull requests or branches (gh api merge URL). The human merges.',
      );
    }
    return;
  }

  if (!isGit(head)) return;

  // git global options.
  let dir = cwd;
  let lost = cwdLost;
  let i = 1;
  while (i < t.length && t[i].startsWith('-')) {
    const opt = t[i];
    if (opt === '-C') {
      lost = losesFolder(lost, t[i + 1] ?? '.');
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
  const args = t.slice(i + 1).filter((a) => !REDIRECT.test(a));

  if (sub === 'worktree' && args[0] === 'remove') {
    const xargs = xargsWrapped;
    // The raw tokens: the check needs each redirect to find the file after it.
    checkWorktreeRemove(dir, t.slice(t.indexOf('remove', i + 1) + 1), { lost, xargs });
  }

  if (
    sub === 'config' &&
    t.slice(i + 1).some((a) => /^core\.hookspath$/i.test(a)) &&
    !isReadOnlyConfig(t.slice(i + 1), Boolean(tokens.brk) || xargsWrapped)
  ) {
    block('do not change core.hooksPath. It skips git hooks. A read-only query is allowed.');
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
  cwdLost = false;
  branchOverride.clear();
  checkScript(command, dialect);
}

process.exit(0);
