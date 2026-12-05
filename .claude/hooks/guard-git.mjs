// PreToolUse hook for Bash and PowerShell.
// Blocks: commits on a protected branch, pushes to a protected branch,
// skipping git hooks, and merging pull requests (only the human merges).
import { readEvent, block, currentBranch, PROTECTED_BRANCHES } from './lib.mjs';

const event = await readEvent();
const command = String(event?.tool_input?.command ?? '');
if (!command) process.exit(0);

// Remove quoted text (commit messages, PR bodies, here-strings) so words
// inside it do not count as commands. Keep empty quotes as placeholders.
const unquoted = command
  .replace(/"(?:\\.|[^"\\])*"/gs, '""')
  .replace(/'[^']*'/gs, "''");

// Split on shell separators so each sub-command is checked on its own.
const parts = unquoted.split(/&&|\|\||;|\n|\|/).map((s) => s.trim()).filter(Boolean);

/** Return the words after the git sub-command, or null if `part` is not that sub-command. */
function gitArgs(part, sub) {
  const m = part.match(new RegExp(`\\bgit\\b((?:\\s+-[^\\s]+(?:\\s+[^\\s-][^\\s]*)?)*)\\s+${sub}\\b(.*)$`));
  return m ? m[2].trim().split(/\s+/).filter(Boolean) : null;
}

for (const part of parts) {
  if (/\bgh\s+pr\s+merge\b/.test(part)) {
    block('agents must not merge pull requests. The human merges.');
  }

  const commitArgs = gitArgs(part, 'commit');
  const pushArgs = gitArgs(part, 'push');

  if ((commitArgs || pushArgs) && /(^|\s)--no-verify\b/.test(part)) {
    block('do not skip git hooks (--no-verify). Fix the hook failure instead.');
  }
  if (commitArgs && commitArgs.some((a) => /^-[a-zA-Z]*n[a-zA-Z]*$/.test(a))) {
    block('do not skip git hooks (-n). Fix the hook failure instead.');
  }

  if (commitArgs) {
    const branch = currentBranch(event.cwd);
    if (PROTECTED_BRANCHES.has(branch)) {
      block(`do not commit on "${branch}". Create a branch: git checkout -b bead/<id>-<slug>`);
    }
  }

  if (pushArgs) {
    const branch = currentBranch(event.cwd);
    const positional = pushArgs.filter((a) => !a.startsWith('-'));
    const refspecs = positional.slice(1); // first positional is the remote
    const destinations = refspecs.map((r) => {
      const dst = r.includes(':') ? r.split(':').pop() : r;
      const name = dst.replace(/^\+/, '').replace(/^refs\/heads\//, '');
      return name === 'HEAD' ? branch : name;
    });
    if (destinations.some((d) => PROTECTED_BRANCHES.has(d))) {
      block('do not push to a protected branch. Push your bead branch and open a PR.');
    }
    if (refspecs.length === 0 && PROTECTED_BRANCHES.has(branch)) {
      block(`you are on "${branch}". Do not push it. Push your bead branch.`);
    }
  }
}

process.exit(0);
