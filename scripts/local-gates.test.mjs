import assert from 'node:assert/strict';
import { execFileSync, spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import {
  copyFileSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  realpathSync,
  rmSync,
  writeFileSync,
} from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { after, describe, test } from 'node:test';
import { fileURLToPath } from 'node:url';

import { JOBS, skipped } from './ci-changes.mjs';
import {
  CI_ONLY,
  GATES,
  imageOf,
  localChanges,
  NEEDS,
  plan,
  report,
  SETUP,
} from './local-gates.mjs';

const script = fileURLToPath(new URL('./local-gates.mjs', import.meta.url));
const ci = readFileSync(new URL('../.github/workflows/ci.yml', import.meta.url), 'utf8').replaceAll(
  '\r\n',
  '\n',
);

const commands = (items) => items.map((item) => item.command);
const RUST = 'node scripts/gate.mjs cargo test --locked';
const WEB = 'npm test';
const E2E = 'npm run test:e2e:select -- --base <base>';
const CONTENT = 'npm run content:validate -- --base <base>';
// The rules of content and API that CI compares with the base of the PR.
const PR_BASE_GATES = /base-openapi|content:validate|check-base-cli|release-cli/;
const PRE_COMMIT = 'node scripts/gate.mjs pre-commit run --all-files';

/** The gates that `files` must run and must skip. */
function assertPlan(files, { runs = [], skips = [] }) {
  const { run, skip } = plan(files);
  for (const command of runs) assert.ok(commands(run).includes(command), `runs ${command}`);
  for (const command of skips) assert.ok(commands(skip).includes(command), `skips ${command}`);
}

describe('environment variables', () => {
  const names = (needs = []) => needs.map((need) => need.match(/^[A-Z_]+/)[0]);
  const needsOf = (files) =>
    Object.fromEntries(plan(files).run.map((item) => [item.command, names(item.needs)]));

  test('each API gate names the variables that it needs', () => {
    const needs = needsOf(['apps/api/src/main.rs']);
    const of = (start) => needs[Object.keys(needs).find((command) => command.startsWith(start))];
    assert.deepEqual(of('node scripts/gate.mjs cargo clippy'), ['SQLX_OFFLINE']);
    assert.deepEqual(of(RUST), ['SQLX_OFFLINE', 'DATABASE_URL', 'OT_TEST_SMTP_HOST']);
    assert.deepEqual(of('sqlx migrate run'), ['DATABASE_URL']);
    assert.deepEqual(of('cargo sqlx prepare'), ['DATABASE_URL']);
    assert.deepEqual(of('curl '), ['SQLX_OFFLINE', 'OT_DATABASE_URL_FILE', 'OT_PUBLIC_ORIGIN']);
    assert.deepEqual(of('npm run test:e2e:api'), ['DATABASE_URL', 'OT_TEST_SMTP_HOST']);
    assert.deepEqual(of(PRE_COMMIT), ['SQLX_OFFLINE']);
  });

  test('each database gate says which database it needs', () => {
    const of = (start) => [...NEEDS].find(([command]) => command.startsWith(start))[1];
    const database = (start) => of(start).find((need) => need.startsWith('DATABASE_URL '));
    const createdb = 'DATABASE_URL (a role with CREATEDB)';
    assert.equal(database(RUST), createdb);
    assert.equal(database('npm run test:e2e:api'), createdb);
    assert.equal(database('sqlx migrate'), 'DATABASE_URL (a database that you can lose)');
    assert.equal(database('cargo sqlx prepare'), 'DATABASE_URL (a database with the migrations)');
  });

  test('every key of NEEDS is a gate', () => {
    const gates = new Set(GATES.map(([, command]) => command));
    for (const command of NEEDS.keys()) assert.ok(gates.has(command), command);
  });

  // A variable that CI adds to one of these jobs must also be in the list.
  for (const job of ['rust-test', 'e2e-api']) {
    test(`the gates of ${job} name each variable of its CI job`, () => {
      const [, block] = ci.match(
        new RegExp(`^  ${job}:\\n(?:(?:    .*)?\\n)*?    env:\\n((?:      .*\\n)+)`, 'm'),
      );
      const variables = [...block.matchAll(/^ {6}([A-Z_]+):/gm)].map(([, name]) => name);
      assert.ok(variables.length > 0);
      const listed = GATES.filter(([jobs]) => jobs.includes(job)).flatMap(([, command]) =>
        names(NEEDS.get(command)),
      );
      for (const name of variables) assert.ok(listed.includes(name), name);
    });
  }

  test('the output prints them under the command', () => {
    const text = report(['apps/api/src/main.rs'], 'abc', 'image', 'abc', 'origin/main');
    assert.match(
      text,
      / {2}npm run test:e2e:api\n {6}changed: .*\n {6}needs: DATABASE_URL \(a role with CREATEDB\), OT_TEST_SMTP_HOST=127\.0\.0\.1 \(a running Mailpit\)\n/,
    );
  });

  test('a skipped gate and a docs change name no variable', () => {
    const { run, skip } = plan(['README.md']);
    assert.ok([...run, ...skip].every((item) => !item.needs));
  });
});

describe('plan', () => {
  test('a docs-only change skips every gate that CI can skip', () => {
    const files = ['docs/building.md', 'README.md', 'content/plans/lesson.md'];
    const { run, skip } = plan(files);
    assert.deepEqual(commands(run), [
      ...GATES.filter(([jobs]) => jobs.length === 0).map(([, command]) =>
        command.replaceAll('<pr-base>', '<base>'),
      ),
      `SKIP=cargo-fmt,cargo-clippy,hook-tests ${PRE_COMMIT}`,
    ]);
    assert.equal(skip.length, GATES.filter(([jobs]) => jobs.length > 0).length + 3);
    for (const { reason } of skip) assert.match(reason, /^no changed file can affect CI job /);
  });

  test('a content-only change runs the web gates and no Rust gate', () => {
    const record = 'content/te/lexemes/a.json';
    const packVersion = 'content/pack-version.json';
    for (const files of [[record], [packVersion], [record, packVersion]]) {
      assertPlan(files, {
        runs: [WEB, E2E, CONTENT, `SKIP=cargo-fmt,cargo-clippy ${PRE_COMMIT}`],
        skips: [
          RUST,
          'cargo fmt --all -- --check',
          'sh infra/acme/test.sh',
          'pre-commit hook cargo-clippy',
        ],
      });
      assert.ok(
        !commands(plan(files).run).some((command) =>
          command.startsWith('docker build -f apps/api/'),
        ),
      );
    }
  });

  test('a content change with a lesson plan and shipped IDs runs API checks and skips unrelated checks', () => {
    const files = [
      'content/plans/2026-12-24-food-lessons-unit12.md',
      'content/te/lexemes/a.json',
      'content/pack-version.json',
      'content/shipped-ids.json',
    ];
    assertPlan(files, {
      runs: [
        RUST,
        WEB,
        E2E,
        CONTENT,
        'docker build -f apps/api/Dockerfile -t othertongue-api .',
        PRE_COMMIT,
      ],
      skips: ['cargo deny check advisories licenses bans sources', 'sh infra/acme/test.sh'],
    });
  });

  test('a web change runs the web gates and no Rust gate', () => {
    assertPlan(['apps/web/src/App.svelte'], {
      runs: [WEB, E2E, 'npm run build', 'npm run lint'],
      skips: [RUST, 'sh infra/acme/test.sh'],
    });
  });

  test('a Rust change runs the Rust gates and not the web build or the tests with the stub API', () => {
    assertPlan(['apps/api/src/main.rs'], {
      runs: [RUST, WEB, 'npm run test:e2e:api', PRE_COMMIT],
      skips: [E2E, 'npm run build', 'npm run lint'],
    });
  });

  test('a change of a spec that only a Rust test reads runs cargo test and no check gate', () => {
    assertPlan(['docs/specs/progress.md'], {
      runs: [RUST, `SKIP=cargo-fmt,cargo-clippy,hook-tests ${PRE_COMMIT}`],
      skips: [WEB, E2E, 'cargo fmt --all -- --check', 'npm run test:api-contract'],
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

  test('the stack test runs the image that an earlier gate builds', () => {
    const list = commands(plan(['infra/caddy/Caddyfile'], 'abc', 'x:wt').run);
    const stack = list.findIndex((command) => command.endsWith(' npm run test:e2e:stack'));
    const image = /^OT_STACK_IMAGE=(\S+) /.exec(list[stack])?.[1];
    assert.equal(image, 'x:wt');
    const build = list.findIndex((command) => command.includes(` -t ${image} . `));
    assert.ok(build >= 0 && build < stack, `a gate before the stack test builds ${image}`);
    assert.ok(list[build].includes(` CADDY_TEST_IMAGE=${image} sh infra/compose-test.sh`));
  });

  // Git Bash changes an argument that is, or mounts, a container path. A quoted argument that
  // starts with other text stays as it is.
  test('no Caddy gate gives Git Bash a container path to change', () => {
    const list = commands(plan(['infra/caddy/Caddyfile']).run).filter((c) => c.includes(' caddy:'));
    assert.equal(list.length, 2);
    for (const command of list) {
      assert.match(command, / --mount "type=bind,[^"]*,target=\/etc\/caddy,readonly" /);
      assert.doesNotMatch(command.replaceAll(/"[^"]*"/g, ''), / -v |\/etc\//);
    }
  });

  test('each worktree folder name has its own image tag, in the characters of a Docker tag', () => {
    assert.equal(imageOf('/a/OtherTongue-wt/3hxo'), 'ot-compose-caddy-test:3hxo');
    assert.equal(imageOf('/a/stack-cdta.55'), 'ot-compose-caddy-test:stack-cdta.55');
    assert.equal(imageOf('/a/.my copy'), 'ot-compose-caddy-test:my-copy');
    assert.equal(imageOf('/'), 'ot-compose-caddy-test:local');
  });

  test('the base takes the place of <base>', () => {
    assert.ok(commands(plan([], 'abc').run).includes('npm run content:validate -- --base abc'));
    assert.ok(commands(plan([], 'abc').run).includes('npm run test:e2e:select -- --base abc'));
  });

  test('only the content and API rules take the PR base', () => {
    const list = commands(plan([], 'head', imageOf('local'), 'pr').run);
    const rules = list.filter((command) => PR_BASE_GATES.test(command));
    assert.equal(rules.length, 4);
    for (const command of rules) assert.match(command, /(--base|changed|show|-cli\.ts) pr\b/);
    assert.ok(list.includes('npm run test:e2e:select -- --base head'));
  });

  test('it uses the CI rules: a gate is skipped only when CI skips all its jobs', () => {
    for (const file of ['docs/factory.md', 'docs/specs/kinship.md', 'apps/api/Cargo.toml']) {
      const skip = new Set(skipped([file]));
      const want = GATES.filter(([jobs]) => jobs.length && jobs.every((job) => skip.has(job)));
      const got = commands(plan([file]).skip).filter((c) => !c.startsWith('pre-commit hook '));
      assert.deepEqual(
        got,
        want.map(([, command]) =>
          command.replaceAll('<image>', imageOf('local')).replaceAll('<pr-base>', '<base>'),
        ),
        file,
      );
    }
  });
});

/** The steps of the jobs of ci.yml that run on a pull request. */
function pullRequestSteps(yaml) {
  const jobs = yaml.slice(yaml.indexOf('\njobs:\n'));
  const parts = jobs.split(/^ {2}([a-z0-9-]+):$/m).slice(1);
  const steps = [];
  for (let i = 0; i < parts.length; i += 2) {
    const [job, body] = [parts[i], parts[i + 1]];
    // A job or a step that runs only in a release or a push.
    const never =
      /^if: (>-\s+)?(\$\{\{ )?(!cancelled\(\) && )?github\.event_name == '(release|push)'/;
    const condition = (text, indent) =>
      new RegExp(`^ {${indent}}(if: [\\s\\S]*)`, 'm').exec(text)?.[1] ?? '';
    if (never.test(condition(body, 4))) continue;
    for (const step of body.split(/^ {6}- /m).slice(1)) {
      const text = `        ${step}`;
      if (never.test(condition(text, 8))) continue;
      steps.push({ job, text });
    }
  }
  return steps;
}

/** The `run:` of a step, in the form of a CI step of local-gates.mjs. */
function runOf({ text }) {
  const run = /^ {8}run: (.*)$/m.exec(text);
  if (!run) return undefined;
  if (!/^[|>]/.test(run[1])) {
    return run[1]
      .replace('"$CONTENT_BASE"', '<pr-base>')
      .replace(/^DATABASE_URL="\$APP_DATABASE_URL" /, '');
  }
  const script = /^(?:(?: {10}.*)?\n)*/.exec(text.slice(run.index + run[0].length + 1) + '\n')[0];
  const digest = createHash('sha256').update(script.trim()).digest('hex').slice(0, 8);
  return `${/^ {8}name: (.*)$/m.exec(text)?.[1]} #${digest}`;
}

describe('GATES and ci.yml', () => {
  const steps = pullRequestSteps(ci);
  const runs = steps.map((step) => ({ job: step.job, run: runOf(step) })).filter((s) => s.run);
  const uncovered = (list) =>
    list.filter(
      ({ run }) =>
        !SETUP.some((pattern) => pattern.test(run)) &&
        !CI_ONLY.some(([, step]) => step === run) &&
        !GATES.some(([, ...names]) => names.includes(run)),
    );

  test('each command of a pull request job is a gate, a CI_ONLY entry or setup', () => {
    assert.ok(runs.length > 30, `only ${runs.length} commands found`);
    assert.deepEqual(uncovered(runs), []);
  });

  test('a new command, or a changed script, is in no list', () => {
    const added = ci.replace(
      '      - run: npm test\n',
      '      - run: npm test\n      - run: npm run new-check\n',
    );
    const changed = ci.replace('sqlx migrate run --source', 'sqlx migrate info --source');
    for (const [text, name] of [
      [added, /^npm run new-check$/],
      [changed, /^Migrations apply, revert and apply again #/],
    ]) {
      const found = uncovered(
        pullRequestSteps(text)
          .map((step) => ({ job: step.job, run: runOf(step) }))
          .filter((s) => s.run),
      );
      assert.equal(found.length, 1);
      assert.match(found[0].run, name);
    }
  });

  test('each gate and each CI_ONLY entry is in ci.yml, in the jobs that it names', () => {
    for (const [jobs, ...names] of GATES) {
      const found = runs.filter(({ run }) => names.includes(run));
      // cargo-deny is a GitHub action in CI, so it has no `run:`. The next test checks it.
      if (names[0].startsWith('cargo deny ')) continue;
      assert.ok(found.length > 0, names[0]);
      for (const job of jobs)
        assert.ok(
          found.some((s) => s.job === job),
          `${names[0]}: ${job}`,
        );
      for (const { job } of found) {
        assert.ok(jobs.length ? jobs.includes(job) : !JOBS.includes(job), `${names[0]}: ${job}`);
      }
    }
    for (const [job, step] of CI_ONLY) {
      assert.ok(
        runs.some((s) => s.job === job && s.run === step),
        step,
      );
    }
  });

  test('each action of a pull request job sets up, or has a gate', () => {
    const setup =
      /^(actions\/(checkout|setup-node|upload-artifact|download-artifact)|Swatinem\/rust-cache|\.\/\.github\/actions\/api-build-cache)(@|$)/;
    const other = steps.flatMap(({ job, text }) => {
      const action = /^ {8}uses: (\S+)/m.exec(text)?.[1];
      if (!action || setup.test(action)) return [];
      return [`${job} ${action.split('@')[0]} ${/^ {10}command: (.*)$/m.exec(text)?.[1]}`];
    });
    const [jobs, command] = GATES.find(([, c]) => c.startsWith('cargo deny '));
    assert.deepEqual(other, [
      `${jobs[0]} EmbarkStudios/cargo-deny-action ${command.replace('cargo deny ', '')}`,
    ]);
  });

  test('the output names the CI-only checks of the jobs that the changes can affect', () => {
    const names = (files) => plan(files).ciOnly.map((item) => item.command.split(':')[0]);
    assert.deepEqual(names(['docs/building.md']), []);
    assert.deepEqual(names(['apps/web/src/a.ts']), ['e2e-shard', 'e2e-timing', 'caddy-image']);
    assert.deepEqual(
      names([]),
      CI_ONLY.map(([job]) => job),
    );
  });
});

describe('the secret scan gate', () => {
  const config = readFileSync(
    new URL('../.pre-commit-config.yaml', import.meta.url),
    'utf8',
  ).replaceAll('\r\n', '\n');
  const repo = config.split(/^ {2}- repo: /m).find((part) => part.includes('/gitleaks/gitleaks\n'));
  const version = /GITLEAKS_VERSION: (\S+)/.exec(ci)[1];
  const [, command] = GATES.find(([, , step]) => step?.startsWith('Run gitleaks #'));

  test('it needs no gitleaks on PATH: pre-commit runs the version of CI', () => {
    assert.match(command, /^pre-commit run gitleaks-history --hook-stage manual --all-files$/);
    assert.ok(repo.includes(`rev: v${version}\n`), `gitleaks rev is v${version}`);
  });

  test('its hook scans the history, as CI does, and only on request', () => {
    const hook = repo.split(/^ {6}- /m).find((part) => part.includes('alias: gitleaks-history'));
    const scan = /run: \|[\s\S]*?\.\/(gitleaks git .*)/.exec(ci)[1];
    assert.ok(hook.includes(`entry: ${scan}\n`), scan);
    assert.match(hook, /^ +stages: \[manual\]$/m);
    assert.match(hook, /^ +always_run: true$/m);
  });
});

function testRepo(cleanup) {
  const dir = mkdtempSync(join(tmpdir(), 'local-gates-'));
  cleanup(() => rmSync(dir, { recursive: true, force: true }));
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
  const cli = (...args) =>
    spawnSync(process.execPath, [script, ...args], { cwd: dir, encoding: 'utf8' });
  return { dir, git, write, commit, cli };
}

test('the CLI narrows job comment edits and keeps workflow changes that can affect CI', (t) => {
  const { git, write, commit, cli } = testRepo((fn) => t.after(fn));
  const file = '.github/workflows/ci.yml';
  const text = `name: CI
run-name: |
  # This is a scalar value
jobs:
  # The 2 projects that measure time are in e2e-timing.
  e2e-shard:
    steps:
      - run: |
          # Steps can read this text literally
          echo tests
`;
  write(file, text);
  commit('base');
  git('update-ref', 'refs/remotes/origin/main', 'main');
  git('switch', '-qc', 'work');
  const output = () => {
    const result = cli();
    assert.equal(result.status, 0, result.stderr);
    return result.stdout;
  };
  const assertCommentsOnly = () => {
    const result = output();
    assert.match(
      result,
      /Changed files against merge base [0-9a-f]+: 1\n {2}\.github\/workflows\/ci\.yml/,
    );
    assert.match(result, / {2}npm test\n {6}changed: \.github\/workflows\/ci\.yml/);
    assert.match(
      result,
      / {2}SKIP=cargo-fmt,cargo-clippy node scripts\/gate.mjs pre-commit run --all-files/,
    );
    assert.match(result, / {2}node scripts\/gate.mjs cargo test --locked\n {6}no changed file/);
  };
  const assertFull = (message) => assert.match(output(), /\nSkip \(0\):\n {2}none\n/, message);

  write(file, text.replace('2 projects', '3 projects'));
  assertCommentsOnly();
  git('add', file);
  assertCommentsOnly();
  commit('job comment');
  assertCommentsOnly();

  for (const separator of ['\r', '\u0085', '\u2028', '\u2029']) {
    write(file, text.replace('2 projects', `2${separator}projects`));
    assertFull(`full selection for U+${separator.codePointAt(0).toString(16)}`);
  }

  for (const line of [
    'This is a scalar value',
    'Steps can read this text literally',
    'echo tests',
  ]) {
    write(file, text.replace(line, 'changed'));
    assertFull();
  }
  // The worktree can undo a staged workflow edit. The staged edit still selects all gates.
  git('add', file);
  write(file, text);
  assertFull();
  git('rm', '-f', '--', file);
  assertFull();
});

describe('local changes', () => {
  const { dir, git, write, commit, cli } = testRepo(after);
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
  git('update-ref', 'refs/remotes/origin/main', 'main');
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
    const { mergeBase, files } = localChanges(dir, 'main');
    assert.deepEqual({ mergeBase, files }, { mergeBase: base, files: expected });
  });

  test('a run in a sub folder finds the same files', () => {
    assert.deepEqual(localChanges(join(dir, 'sub'), 'main').files, expected);
  });

  test('the command prints the files, the gates and the reasons', () => {
    const result = cli('--base', 'main');
    assert.equal(result.status, 0, result.stderr);
    assert.match(result.stdout, /^Changed files against merge base [0-9a-f]+: 6\n/);
    assert.ok(result.stdout.includes(`OT_STACK_IMAGE=${imageOf(dir)} `), result.stdout);
    assert.match(
      result.stdout,
      /\nSkip \(0\):\n {2}none\n\nCI only, not covered or only partly covered by a local gate \(5\):\n/,
    );
  });

  test('the command prints the room warning after the lists', (t) => {
    // A copy with a room check that always warns. The real one depends on the machine.
    // realpath: Node.js runs a script as main only by its real path.
    const copy = realpathSync(mkdtempSync(join(tmpdir(), 'local-gates-copy-')));
    t.after(() => rmSync(copy, { recursive: true, force: true }));
    for (const file of ['local-gates.mjs', 'ci-changes.mjs']) {
      copyFileSync(new URL(file, import.meta.url), join(copy, file));
    }
    writeFileSync(
      join(copy, 'gate-room.mjs'),
      "export const room = () => ({ warnings: ['gate: WARNING: stub'] });\n",
    );
    const args = [join(copy, 'local-gates.mjs'), '--base', 'main'];
    const result = spawnSync(process.execPath, args, { cwd: dir, encoding: 'utf8' });
    assert.equal(result.status, 0, result.stderr);
    assert.ok(result.stdout.endsWith('\n\ngate: WARNING: stub\n'), result.stdout);
  });

  test('a commit as the base leaves the content rules on the PR base', () => {
    // The head of the branch is the reviewed head of a fix round. origin/main is the PR base.
    const head = git('rev-parse', 'HEAD').trim();
    const output = (...args) => {
      const result = cli(...args);
      assert.equal(result.status, 0, result.stderr);
      return result.stdout;
    };
    const content = (...args) => /content:validate -- --base (\S+)/.exec(output(...args))[1];
    const compares = (sha, ref) =>
      `\nContent and API rules compare with ${sha} (merge base with ${ref})\n`;
    assert.ok(output(`--base=${head}`).includes(compares(base, 'origin/main')));
    assert.equal(content(`--base=${head}`), base);
    assert.equal(content('--base', 'HEAD'), base);
    // The checked-out branch and its remote copy are the PR, not its base.
    assert.equal(content('--base', 'work'), base);
    git('update-ref', 'refs/remotes/origin/work', head);
    assert.equal(content('--base', 'origin/work'), base);
    // A branch is a PR base itself, for example the parent of a stacked branch.
    git('branch', 'parent', head);
    assert.equal(content('--base', 'parent'), head);
    assert.equal(content(`--base=${head}`, '--pr-base', 'parent'), head);
    const fromParent = output(`--base=${head}`, '--pr-base', 'parent');
    assert.ok(fromParent.includes(compares(head, 'parent')), fromParent);
  });

  test('a ref that does not exist, or an option as a ref, fails', () => {
    for (const ref of ['no-such-ref', '--output=x']) {
      for (const option of ['--base', '--pr-base']) {
        const result = cli(`${option}=${ref}`);
        assert.notEqual(result.status, 0, ref);
        assert.equal(result.stdout, '', ref);
      }
    }
  });
});
