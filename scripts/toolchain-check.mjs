// Report versions that Dependabot does not update: the pinned Rust toolchain
// and the pre-commit hook revisions. Also report npm advisories, because
// Dependabot version updates do not cover transitive packages.
// Writes a Markdown report to stdout and sets the GitHub Actions output
// `outdated=true|false`. Needs network access and `pre-commit` on PATH.
// Usage: node scripts/toolchain-check.mjs
import { execFileSync, spawnSync } from 'node:child_process';
import { appendFileSync, copyFileSync, mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

const lines = [];
let outdated = false;

// 1. Rust: compare the pinned channel with the latest stable release.
//    Cargo.toml `rust-version` (the minimum) is updated together with it by hand.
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

// 2. pre-commit: run autoupdate on a temporary copy of the config, so the
//    real file never changes, even if the run stops part way.
const config = '.pre-commit-config.yaml';
const dir = mkdtempSync(join(tmpdir(), 'toolchain-check-'));
const copy = join(dir, 'pre-commit-config.yaml');
try {
  copyFileSync(config, copy);
  execFileSync('pre-commit', ['autoupdate', '--config', copy], { stdio: 'ignore' });
  const upgrades = revUpgrades(readFileSync(config, 'utf8'), readFileSync(copy, 'utf8'));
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
  rmSync(dir, { recursive: true, force: true });
}

// 3. npm advisories in all packages, including build-time ones. Compare them
//    with the accepted list, so a new advisory (or a fixed one) updates the issue.
//    `npm audit` exits non-zero when it finds advisories, so read its JSON output.
//    A fixed command string: npm is a .cmd file on Windows and needs a shell.
const audit = spawnSync('npm audit --json', { encoding: 'utf8', shell: true });
let report;
try {
  report = JSON.parse(audit.stdout);
} catch {
  throw new Error(`npm audit did not return JSON: ${audit.stderr || audit.stdout}`);
}
if (report.error || !report.vulnerabilities) {
  throw new Error(`npm audit failed: ${report.error?.summary ?? report.message ?? 'no results'}`);
}
const accepted = JSON.parse(readFileSync('scripts/npm-audit-accepted.json', 'utf8'));
const current = new Map();
for (const vuln of Object.values(report.vulnerabilities)) {
  for (const via of vuln.via) {
    if (typeof via === 'object' && via.url) {
      current.set(via.url.split('/').pop(), `${via.name} (${via.severity})`);
    }
  }
}
const added = [...current].filter(([id]) => !(id in accepted));
const fixed = Object.keys(accepted).filter((id) => !id.startsWith('_') && !current.has(id));
if (added.length || fixed.length) {
  outdated = true;
  for (const [id, what] of added) {
    lines.push(
      `- **npm advisory (new):** ${id}: ${what}. Review it, then fix it or accept it in \`scripts/npm-audit-accepted.json\`.`,
    );
  }
  for (const id of fixed) {
    lines.push(
      `- **npm advisory (no longer reported):** ${id}. Remove it from \`scripts/npm-audit-accepted.json\` and \`docs/dependencies.md\`.`,
    );
  }
} else {
  lines.push(`- npm audit (all packages): ${current.size} advisories, all in the accepted list.`);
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
 * Pair the `rev:` lines of the old and new config (same order) and keep only
 * real upgrades. `pre-commit autoupdate` reads tags from the default branch,
 * so it can propose an older tag (for example when a patch release is tagged
 * on a release branch). Only plain tag names are accepted, so a strange tag
 * cannot inject Markdown into the issue.
 */
function revUpgrades(before, after) {
  const revs = (text) => [...text.matchAll(/^\s+rev:\s*(\S+)/gm)].map((m) => m[1]);
  // Release tags only: a suffix such as -rc1 is not accepted.
  const plain = /^v?[\w.-]+$/;
  const added = revs(after);
  return revs(before).flatMap((from, i) => {
    const to = added[i];
    return to && plain.test(from) && plain.test(to) && compareVersions(to, from) > 0
      ? [`  - \`${from}\` → \`${to}\``]
      : [];
  });
}

/** Compare dotted versions such as v8.30.1. Non-numeric parts count as 0. */
function compareVersions(a, b) {
  const parts = (v) =>
    v
      .replace(/^v/, '')
      .split('.')
      .map((n) => parseInt(n, 10) || 0);
  const pa = parts(a);
  const pb = parts(b);
  for (let i = 0; i < Math.max(pa.length, pb.length); i++) {
    const d = (pa[i] ?? 0) - (pb[i] ?? 0);
    if (d) return Math.sign(d);
  }
  return 0;
}
