import { execFileSync } from 'node:child_process';
import { pathToFileURL } from 'node:url';

const escalationLabel = 'escalated: not for merge';
const readyLabel = 'ready for human';
const limit = 1000;

export function reportEscalatedPrs(prs, write = console.log) {
  let hasConflict = false;
  for (const pr of prs) {
    const labels = pr.labels.map(({ name }) => name);
    if (!labels.includes(escalationLabel)) continue;

    const conflict = labels.includes(readyLabel);
    hasConflict ||= conflict;
    const status = conflict ? `CONFLICT: also has "${readyLabel}"` : escalationLabel;
    write(`#${pr.number} ${pr.url} — ${status}`);
  }
  return hasConflict ? 1 : 0;
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  try {
    const prs = JSON.parse(
      execFileSync(
        'gh',
        [
          'pr',
          'list',
          '--state',
          'open',
          '--label',
          escalationLabel,
          '--limit',
          String(limit),
          '--json',
          'number,url,labels',
        ],
        { encoding: 'utf8', timeout: 30_000 },
      ),
    );
    process.exitCode = reportEscalatedPrs(prs);
    if (prs.length === limit) {
      throw new Error(`GitHub returned the maximum of ${limit} PRs. The audit may be incomplete.`);
    }
  } catch (error) {
    console.error(`check-pr-labels: ${error.message}`);
    process.exitCode = 1;
  }
}
