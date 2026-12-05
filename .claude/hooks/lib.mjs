// Shared helpers for Claude Code hooks. Node 20+, no dependencies.
import { execFileSync } from 'node:child_process';

/** Read the hook event JSON from stdin. */
export async function readEvent() {
  let raw = '';
  for await (const chunk of process.stdin) raw += chunk;
  try {
    return JSON.parse(raw || '{}');
  } catch {
    return {};
  }
}

/** Block the tool call: Claude Code shows stderr to the agent when exit code is 2. */
export function block(reason) {
  process.stderr.write(`BLOCKED by project hook: ${reason}\nSee docs/factory.md section 3.\n`);
  process.exit(2);
}

/** Current git branch. OT_HOOK_BRANCH overrides it (tests only). */
export function currentBranch(cwd) {
  if (process.env.OT_HOOK_BRANCH) return process.env.OT_HOOK_BRANCH;
  try {
    return execFileSync('git', ['rev-parse', '--abbrev-ref', 'HEAD'], {
      cwd,
      encoding: 'utf8',
      stdio: ['ignore', 'pipe', 'ignore'],
    }).trim();
  } catch {
    return '';
  }
}

export const PROTECTED_BRANCHES = new Set(['main', 'master']);
