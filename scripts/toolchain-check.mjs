// Report versions that Dependabot does not update: the pinned Rust toolchain
// and the pre-commit hook revisions. Writes a Markdown report to stdout and
// sets the GitHub Actions output `outdated=true|false`.
// Needs network access and `pre-commit` on PATH. Usage: node scripts/toolchain-check.mjs
import { execFileSync } from 'node:child_process';
import { appendFileSync, copyFileSync, readFileSync, rmSync } from 'node:fs';

const lines = [];
let outdated = false;

// 1. Rust: compare the pinned channel with the latest stable release.
const pinned = /channel\s*=\s*"([^"]+)"/.exec(readFileSync('rust-toolchain.toml', 'utf8'))?.[1];
const manifest = await (
  await fetch('https://static.rust-lang.org/dist/channel-rust-stable.toml')
).text();
const stable = /\[pkg\.rust\]\s*\nversion\s*=\s*"(\d+\.\d+\.\d+)/.exec(manifest)?.[1];
if (!pinned || !stable) {
  throw new Error(`Cannot read Rust versions (pinned=${pinned}, stable=${stable})`);
}
if (pinned !== stable) {
  outdated = true;
  lines.push(
    `- **Rust:** \`rust-toolchain.toml\` pins \`${pinned}\`; latest stable is \`${stable}\`.`,
  );
} else {
  lines.push(`- Rust: \`${pinned}\` is the latest stable.`);
}

// 2. pre-commit: run autoupdate on a copy of the config and compare.
const config = '.pre-commit-config.yaml';
const backup = `${config}.orig`;
copyFileSync(config, backup);
try {
  execFileSync('pre-commit', ['autoupdate'], { stdio: 'ignore' });
  const diff = execFileSync('git', ['diff', '--no-color', '-U0', '--', config], {
    encoding: 'utf8',
  });
  const upgrades = revUpgrades(diff);
  if (upgrades.length) {
    outdated = true;
    lines.push(
      '- **pre-commit hooks:** newer revisions exist (`pre-commit autoupdate`):',
      ...upgrades,
    );
  } else {
    lines.push('- pre-commit hooks: all revisions are current.');
  }
} finally {
  copyFileSync(backup, config);
  rmSync(backup);
}

console.log(
  [
    '## Toolchain check',
    '',
    ...lines,
    '',
    'Update in a normal PR. See `docs/dependencies.md`.',
  ].join('\n'),
);
if (process.env.GITHUB_OUTPUT) appendFileSync(process.env.GITHUB_OUTPUT, `outdated=${outdated}\n`);

/**
 * Pair removed and added `rev:` lines from a unified diff and keep only real
 * upgrades. `pre-commit autoupdate` reads tags from the default branch, so it
 * can propose an older tag (for example when a patch release is tagged on a
 * release branch).
 */
function revUpgrades(diff) {
  const removed = [...diff.matchAll(/^-\s+rev:\s*(\S+)/gm)].map((m) => m[1]);
  const added = [...diff.matchAll(/^\+\s+rev:\s*(\S+)/gm)].map((m) => m[1]);
  return removed.flatMap((from, i) => {
    const to = added[i];
    return to && compareVersions(to, from) > 0 ? [`  - \`${from}\` → \`${to}\``] : [];
  });
}

/** Compare dotted versions such as v8.30.1. Non-numeric parts count as 0. */
function compareVersions(a, b) {
  const pa = a
    .replace(/^v/, '')
    .split('.')
    .map((n) => parseInt(n, 10) || 0);
  const pb = b
    .replace(/^v/, '')
    .split('.')
    .map((n) => parseInt(n, 10) || 0);
  for (let i = 0; i < Math.max(pa.length, pb.length); i++) {
    const d = (pa[i] ?? 0) - (pb[i] ?? 0);
    if (d) return Math.sign(d);
  }
  return 0;
}
