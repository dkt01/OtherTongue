// PreToolUse hook for Bash and PowerShell.
// Blocks: commits on a protected branch, pushes to a protected branch,
// skipping git hooks, and merging pull requests (only the human merges).
//
// The command is lexed (quotes, escapes, heredocs), so words inside commit
// messages do not count. The hook follows `cd X`, `git -C X` and
// `git checkout/switch` inside one command, so it checks the branch the
// command really acts on. It cannot see inside wrapped shells
// (`bash -c "..."`); GitHub branch protection is the second line.
import { readEvent, block, currentBranch, resolveDir, lex, PROTECTED_BRANCHES } from './lib.mjs';

const event = await readEvent();
const command = String(event?.tool_input?.command ?? '');
if (!command) process.exit(0);

const dialect = event.tool_name === 'PowerShell' ? 'powershell' : 'bash';
const segments = lex(command, dialect);

let cwd = event.cwd || process.cwd();
const branchOverride = new Map(); // dir -> branch set by checkout/switch earlier in this command

function branchIn(dir) {
  return branchOverride.has(dir) ? branchOverride.get(dir) : currentBranch(dir);
}

const isGit = (t) => /(^|[\\/])git(\.exe)?$/i.test(t);
const isProtected = (b) => PROTECTED_BRANCHES.has(b);

for (const tokens of segments) {
  // Skip leading VAR=value assignments.
  let k = 0;
  while (k < tokens.length && /^[A-Za-z_][A-Za-z0-9_]*=/.test(tokens[k])) k++;
  const t = tokens.slice(k);
  if (!t.length) continue;
  const head = t[0];

  // Directory changes.
  if (/^(cd|pushd|Set-Location|sl|Push-Location)$/i.test(head)) {
    const target = t.slice(1).find((a) => !a.startsWith('-'));
    if (target) cwd = resolveDir(cwd, target);
    continue;
  }

  // GitHub CLI merges.
  if (/^gh(\.exe)?$/i.test(head)) {
    if (t[1] === 'pr' && t[2] === 'merge') block('agents must not merge pull requests. The human merges.');
    if (t[1] === 'api' && t.some((a) => /pulls\/\d+\/merge\b/.test(a))) {
      block('agents must not merge pull requests (gh api .../merge). The human merges.');
    }
    continue;
  }

  if (!isGit(head)) continue;

  // git global options.
  let dir = cwd;
  let i = 1;
  while (i < t.length && t[i].startsWith('-')) {
    const opt = t[i];
    if (opt === '-C') {
      dir = resolveDir(dir, t[i + 1] ?? '.');
      i += 2;
    } else if (opt === '-c') {
      if (/^core\.hookspath=/i.test(t[i + 1] ?? '')) block('do not override core.hooksPath. It skips git hooks.');
      i += 2;
    } else {
      i += 1;
    }
  }
  const sub = t[i];
  const args = t.slice(i + 1);

  if (sub === 'config' && args.some((a) => /^core\.hookspath$/i.test(a))) {
    block('do not change core.hooksPath. It skips git hooks.');
  }

  if ((sub === 'commit' || sub === 'push') && args.includes('--no-verify')) {
    block('do not skip git hooks (--no-verify). Fix the hook failure instead.');
  }

  if (sub === 'commit') {
    if (args.some((a) => /^-[a-zA-Z]*n[a-zA-Z]*$/.test(a))) block('do not skip git hooks (-n). Fix the hook failure instead.');
    const branch = branchIn(dir);
    if (isProtected(branch)) block(`do not commit on "${branch}". Create a branch: git checkout -b bead/<id>-<slug>`);
  }

  if (sub === 'push') {
    if (args.includes('--all') || args.includes('--mirror')) {
      block('do not use git push --all or --mirror. They push protected branches. Push your bead branch by name.');
    }
    const branch = branchIn(dir);
    const positional = args.filter((a) => !a.startsWith('-'));
    const refspecs = positional.slice(1); // first positional is the remote
    const destinations = refspecs.map((r) => {
      const dst = r.includes(':') ? r.split(':').pop() : r;
      const name = dst.replace(/^\+/, '').replace(/^refs\/heads\//, '');
      return name === 'HEAD' || name === '@' ? branch : name;
    });
    if (destinations.some(isProtected)) block('do not push to a protected branch. Push your bead branch and open a PR.');
    if (refspecs.length === 0 && isProtected(branch)) block(`you are on "${branch}". Do not push it. Push your bead branch.`);
  }

  if (sub === 'checkout' || sub === 'switch') {
    const create = args.findIndex((a) => /^-[bBcC]$/.test(a) || a === '--orphan');
    let target;
    if (create !== -1) target = args[create + 1];
    else if (!args.includes('--')) target = args.find((a) => !a.startsWith('-'));
    if (target) branchOverride.set(dir, target);
  }
}

process.exit(0);
