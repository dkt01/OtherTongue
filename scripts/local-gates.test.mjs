import assert from 'node:assert/strict';
import { execFileSync, spawnSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { after, describe, test } from 'node:test';
import { fileURLToPath } from 'node:url';

import { JOBS, skipped } from './ci-changes.mjs';
import { GATES, localChanges, plan } from './local-gates.mjs';

const script = fileURLToPath(new URL('./local-gates.mjs', import.meta.url));
const ci = readFileSync(new URL('../.github/workflows/ci.yml', import.meta.url), 'utf8').replaceAll(
  '\r\n',
  '\n',
);

const commands = (items) => items.map((item) => item.command);
const RUST = 'cargo test --locked';
const WEB = 'npm test';
const E2E = 'npm run test:e2e';
const CONTENT = 'npm run content:validate -- --base <base>';
const PRE_COMMIT = 'pre-commit run --all-files';

/** The gates that `files` must run and must skip. */
function assertPlan(files, { runs = [], skips = [] }) {
  const { run, skip } = plan(files);
  for (const command of runs) assert.ok(commands(run).includes(command), `runs ${command}`);
  for (const command of skips) assert.ok(commands(skip).includes(command), `skips ${command}`);
}

describe('plan', () => {
  test('a docs-only change skips every gate that CI can skip', () => {
    const files = ['docs/building.md', 'README.md'];
    const { run, skip } = plan(files);
    assert.deepEqual(commands(run), [
      ...GATES.filter(([jobs]) => jobs.length === 0).map(([, command]) => command),
      `SKIP=cargo-fmt,cargo-clippy,hook-tests ${PRE_COMMIT}`,
    ]);
    assert.equal(skip.length, GATES.filter(([jobs]) => jobs.length > 0).length + 3);
    for (const { reason } of skip) assert.match(reason, /^no changed file can affect CI job /);
  });

  test('a content-only change runs the web gates and no Rust gate', () => {
    assertPlan(['content/te/lexemes/a.json'], {
      runs: [WEB, E2E, CONTENT, `SKIP=cargo-fmt,cargo-clippy ${PRE_COMMIT}`],
      skips: [RUST, 'cargo fmt --all -- --check'],
    });
  });

  test('a web change runs the web gates and no Rust gate', () => {
    assertPlan(['apps/web/src/App.svelte'], {
      runs: [WEB, E2E, 'npm run build', 'npm run lint'],
      skips: [RUST, 'sh infra/acme/test.sh'],
    });
  });

  test('a Rust change runs the Rust gates and not the web build or the stub e2e', () => {
    assertPlan(['apps/api/src/main.rs'], {
      runs: [RUST, WEB, 'npm run test:e2e:api', PRE_COMMIT],
      skips: [E2E, 'npm run build', 'npm run lint'],
    });
  });

  test('a mixed change runs the gates of each part, with the files as the reason', () => {
    const { run } = plan(['apps/api/src/main.rs', 'apps/web/src/a.ts', 'docs/building.md']);
    const of = (name) => run.find((item) => item.command === name)?.reason;
    assert.equal(of(RUST), 'changed: apps/api/src/main.rs');
    assert.equal(of(E2E), 'changed: apps/web/src/a.ts');
    assert.equal(of(WEB), 'changed: apps/api/src/main.rs and 1 more');
  });

  test('an unknown file runs all gates, and so does an empty list', () => {
    for (const files of [['docs/building.md', 'package.json'], []]) {
      const { run, skip } = plan(files);
      assert.deepEqual(skip, []);
      assert.equal(run.length, GATES.length + 1);
      assert.equal(run.at(-1).command, PRE_COMMIT);
    }
  });

  test('the base takes the place of <base>', () => {
    assert.ok(commands(plan([], 'abc').run).includes('npm run content:validate -- --base abc'));
  });

  test('it uses the CI rules: a gate is skipped only when CI skips all its jobs', () => {
    for (const file of ['docs/factory.md', 'docs/specs/kinship.md', 'apps/api/Cargo.toml']) {
      const skip = new Set(skipped([file]));
      const want = GATES.filter(([jobs]) => jobs.length && jobs.every((job) => skip.has(job)));
      const got = commands(plan([file]).skip).filter((c) => !c.startsWith('pre-commit hook '));
      assert.deepEqual(
        got,
        want.map(([, command]) => command),
        file,
      );
    }
  });
});

describe('GATES and ci.yml', () => {
  test('each CI job has a local gate, except the job with no local command', () => {
    const covered = new Set(GATES.flatMap(([jobs]) => jobs));
    // cargo-deny runs as a GitHub action only.
    assert.deepEqual(
      JOBS.filter((job) => !covered.has(job)),
      ['rust-deps'],
    );
    for (const job of covered) assert.ok(JOBS.includes(job), job);
  });

  test('each script or cargo command of a gate is in ci.yml', () => {
    for (const [, command] of GATES) {
      const part = /(npm run [\w:-]+|cargo (fmt|clippy|test)|node \S+\.mjs|sh infra\/\S+\.sh)/.exec(
        command,
      )?.[0];
      if (part) assert.ok(ci.includes(part), part);
    }
  });
});

describe('local changes', () => {
  const dir = mkdtempSync(join(tmpdir(), 'local-gates-'));
  after(() => rmSync(dir, { recursive: true, force: true }));
  const git = (...args) =>
    execFileSync('git', ['-c', 'user.name=t', '-c', 'user.email=t@example.test', ...args], {
      cwd: dir,
      encoding: 'utf8',
      stdio: ['ignore', 'pipe', 'ignore'],
    });
  const write = (path, text) => {
    mkdirSync(dirname(join(dir, path)), { recursive: true });
    writeFileSync(join(dir, path), text);
  };
  const commit = (message) => {
    git('add', '-A');
    git('commit', '-qm', message);
  };

  git('init', '-q', '-b', 'main');
  write('.gitignore', 'ignored.txt\n');
  write('old name.rs', 'fn main() {}\n');
  write('unstaged.txt', '1\n');
  write('reverted.txt', '1\n');
  commit('base');
  const base = git('rev-parse', 'HEAD').trim();
  git('switch', '-qc', 'work');
  git('mv', 'old name.rs', 'new é.rs');
  write('reverted.txt', '2\n');
  commit('work');
  git('switch', '-q', 'main');
  write('main-only.txt', 'x\n');
  commit('main moves');
  git('switch', '-q', 'work');
  write('reverted.txt', '1\n');
  write('staged.txt', 'x\n');
  git('add', 'staged.txt');
  write('unstaged.txt', '2\n');
  write('sub/untracked.txt', 'x\n');
  write('ignored.txt', 'x\n');

  const expected = [
    'new é.rs',
    'old name.rs',
    'reverted.txt',
    'staged.txt',
    'sub/untracked.txt',
    'unstaged.txt',
  ];

  test('committed, staged, unstaged and untracked files, against the merge base', () => {
    assert.deepEqual(localChanges(dir, 'main'), { mergeBase: base, files: expected });
  });

  test('a run in a sub folder finds the same files', () => {
    assert.deepEqual(localChanges(join(dir, 'sub'), 'main').files, expected);
  });

  const cli = (...args) =>
    spawnSync(process.execPath, [script, ...args], { cwd: dir, encoding: 'utf8' });

  test('the command prints the files, the gates and the reasons', () => {
    const result = cli('--base', 'main');
    assert.equal(result.status, 0, result.stderr);
    assert.match(result.stdout, /^Changed files against merge base [0-9a-f]+: 6\n/);
    assert.match(result.stdout, /\nSkip \(0\):\n {2}none\n$/);
  });

  test('a ref that does not exist, or an option as a ref, fails', () => {
    for (const ref of ['no-such-ref', '--output=x']) {
      const result = cli(`--base=${ref}`);
      assert.notEqual(result.status, 0, ref);
      assert.equal(result.stdout, '', ref);
    }
  });
});
