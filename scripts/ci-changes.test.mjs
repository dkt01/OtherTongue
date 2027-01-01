import assert from 'node:assert/strict';
import { execFileSync, spawnSync } from 'node:child_process';
import { globSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join, posix } from 'node:path';
import { after, describe, test } from 'node:test';
import { fileURLToPath } from 'node:url';

import { affects, changedFiles, JOBS, skipped } from './ci-changes.mjs';

const root = new URL('../', import.meta.url);
const script = fileURLToPath(new URL('./ci-changes.mjs', import.meta.url));
const read = (path) => readFileSync(new URL(path, root), 'utf8').replaceAll('\r\n', '\n');
const tracked = execFileSync('git', ['ls-files', '-z'], {
  cwd: fileURLToPath(root),
  encoding: 'utf8',
})
  .split('\0')
  .filter(Boolean);

const WEB = ['web-test', 'web-build', 'e2e-shard', 'e2e-timing', 'e2e-api', 'caddy-image'];

/** Each job in `jobs` runs for a change of `file`. */
function assertRuns(file, jobs) {
  const skip = skipped([file]);
  for (const job of jobs) assert.ok(!skip.includes(job), `${file} must run ${job}`);
}

// `node --test` with a glob that matches no file passes with 0 tests. These tests are in a
// different folder than the files that the globs name, so they still run then.
test('each test glob matches all the test files of its folder', () => {
  const { scripts } = JSON.parse(read('package.json'));
  const hook = /- id: hook-tests\n.*\n +entry: node --test (\S+)\n/.exec(
    read('.pre-commit-config.yaml'),
  );
  assert.ok(hook, 'the hook-tests entry');
  const quoted = (script) => /^node --test "([^"]+)"$/.exec(scripts[script])[1];
  const hookTests = ['guard-git', 'guard-secrets', 'wiring', 'codex'].map(
    (name) => `.claude/hooks/test/${name}.test.mjs`,
  );
  // The folder can be empty. A test in it must match the glob, at any depth.
  const factoryGlob = /"(scripts\/factory\/[^"]+)"/.exec(scripts['test:scripts'])?.[1];
  assert.equal(factoryGlob, 'scripts/factory/**/*.test.mjs');
  for (const file of ['scripts/factory/a.test.mjs', 'scripts/factory/nested/a.test.mjs']) {
    assert.ok(posix.matchesGlob(file, factoryGlob), file);
  }
  for (const [glob, folder, needed] of [
    [quoted('test:hooks'), '.claude/hooks/test/', hookTests],
    [hook[1], '.claude/hooks/test/', hookTests],
    [quoted('test:infra'), 'infra/', ['infra/upgrade/upgrade.test.mjs']],
  ]) {
    const found = globSync(glob, { cwd: fileURLToPath(root) }).map((f) => f.replaceAll('\\', '/'));
    const files = tracked.filter((f) => f.startsWith(folder) && f.endsWith('.test.mjs'));
    for (const file of [...needed, ...files]) assert.ok(found.includes(file), `${glob}: ${file}`);
  }
});

describe('filter', () => {
  test('a change of only documents that nothing reads skips every job in the list', () => {
    const files = [
      'docs/building.md',
      'docs/adr/0014-publish-only-from-a-github-release.md',
      'docs/gates/g1.md',
      'docs/specs/dictionary.md',
      'docs/specs/whats-new.md',
      'docs/legal/media-captions.md',
      'design/OtherTongue-uei.42/README.md',
      'design/OtherTongue-uei.42/option-a.html',
      'design/standard/index.html',
      'README.md',
    ];
    assert.deepEqual(skipped(files), JOBS);
  });

  test('a file that no rule names runs every job', () => {
    for (const file of [
      '.github/workflows/ci.yml',
      '.github/actions/api-build-cache/action.yml',
      'scripts/ci-changes.mjs',
      'package.json',
      'package-lock.json',
      'Cargo.toml',
      'Cargo.lock',
      'rust-toolchain.toml',
      '.nvmrc',
      '.dockerignore',
      '.env.example',
      '.prettierignore',
      'infra/compose.yaml',
      'packages/lang-te/src/index.ts',
      'packages/api-client/openapi.json',
      'content/schema/review/v1/review-set.json',
      'content/fixtures/review-portal/review-set.example.json',
      'content/pack-version.json',
      'schemas/events/lesson.v1.schema.json',
      'apps/api/Dockerfile',
      'apps/api/data/breached-passwords.txt',
      'docs/diagram.svg',
      // packages/lang-te reads the keyboard design, and the scripts under design/ are code.
      'design/keyboard/index.html',
      'design/keyboard/compose.mjs',
      'design/standard/check-tokens.mjs',
      // Not factory scripts: a CI job runs them, they test the job filter, or no rule names
      // them.
      'scripts/gate.mjs',
      'scripts/gate.test.mjs',
      'scripts/release.mjs',
      'scripts/ci-changes.test.mjs',
      'scripts/a-new-script.mjs',
      'scripts/nested/bead.mjs',
      'a/new/folder/file.txt',
    ]) {
      assert.deepEqual(skipped([file]), [], file);
    }
  });

  const factory = ['web-test', 'web-build'];

  test('a factory script, hook or setting runs only the jobs that test and lint it', () => {
    for (const file of [
      'scripts/local-gates.mjs',
      'scripts/local-gates.test.mjs',
      'scripts/queue-store.mjs',
      '.claude/hooks/guard-git.mjs',
      '.claude/hooks/test/guard-git.test.mjs',
      '.claude/settings.json',
      '.codex/hooks/a-hook.mjs',
      'scripts/factory/a-new-script.mjs',
      'scripts/factory/a-new-script.test.mjs',
      'scripts/factory/nested/a-helper.mjs',
    ]) {
      assert.deepEqual(
        skipped([file]),
        JOBS.filter((job) => !factory.includes(job)),
        file,
      );
    }
  });

  test('a setting that Prettier and ESLint do not read runs only the tests', () => {
    for (const file of ['.codex/hooks.json', '.agents/skills/beads/agents/openai.yaml']) {
      assert.deepEqual(
        skipped([file]),
        JOBS.filter((job) => job !== 'web-test'),
        file,
      );
    }
  });

  test('the Python factory script, which no CI job runs or lints, skips every job', () => {
    for (const file of ['scripts/factory-usage.py', 'scripts/test_factory_usage.py']) {
      assert.deepEqual(skipped([file]), JOBS, file);
    }
  });

  // A factory file skips most jobs. So code of those jobs must not use it.
  test('no code outside the factory names a factory script', () => {
    const isFactory = (file) => affects(file).join() === factory.join();
    const names = tracked
      .filter((file) => posix.dirname(file) === 'scripts' && isFactory(file))
      .map((file) => posix.basename(file));
    const sources = names.filter((name) => !name.endsWith('.test.mjs'));
    assert.ok(sources.length > 10, `only ${sources.length} factory scripts`);
    // A file in scripts/factory/ is a factory script by its path, also before it exists.
    const usedBy = (list) =>
      new RegExp(`(scripts/|['"]\\./)((${list.join('|')})(?![\\w.-])|factory/)`);
    const used = usedBy(names);
    const problems = tracked
      .filter((file) =>
        /\.(mjs|js|ts|svelte|astro|rs|sh|yml|yaml|toml|json)$|Dockerfile$/.test(file),
      )
      // package.json has its own check below. This test names scripts to test the filter.
      .filter((file) => !/^(package\.json|scripts\/ci-changes\.test\.mjs)$/.test(file))
      .filter((file) => !isFactory(file) && !/^\.(claude|agents|codex)\//.test(file))
      .flatMap((file) =>
        read(file)
          .split('\n')
          .filter((line) => !/^\s*(\/?\*|#|<!--)/.test(line))
          // A comment, also after code, runs nothing.
          .filter((line) => used.test(line.replace(/(^|\s)\/\/.*$/, '')))
          .map((line) => `${file}: ${line.trim()}`),
      );
    assert.deepEqual(problems, []);
    const { scripts } = JSON.parse(read('package.json'));
    // `test:scripts` names each factory test and the glob of scripts/factory/, so only the
    // scripts themselves count here. No CI job runs the `doctor` and `gates` npm scripts, so
    // they may name a factory script.
    const runs = Object.keys(scripts).filter((key) =>
      usedBy(sources).test(scripts[key].replaceAll(/"scripts\/factory\/[^"]*"/g, '')),
    );
    assert.deepEqual(runs.sort(), ['doctor', 'gates']);
  });

  test('one unknown file runs every job, also beside documents', () => {
    assert.deepEqual(skipped(['docs/building.md', 'package.json']), []);
  });

  test('an empty list of files skips nothing', () => {
    assert.deepEqual(skipped([]), []);
  });

  test('a test or a build reads these documents, so its jobs run', () => {
    assertRuns('docs/configuration.md', ['rust-test', 'rust-check', 'web-test']);
    for (const name of ['romanization', 'kinship', 'keyboard']) {
      assertRuns(`docs/specs/${name}.md`, WEB);
    }
    assertRuns('docs/legal/alpha-1-privacy-note.md', WEB);
    for (const [file, jobs] of [
      ['docs/specs/lessons.md', ['web-test']],
      ['docs/specs/progress.md', ['rust-test']],
      ['docs/legal/reviewer-notice.md', ['rust-test', 'web-test']],
    ]) {
      assert.deepEqual(
        skipped([file]),
        JOBS.filter((job) => !jobs.includes(job)),
        file,
      );
    }
    for (const file of [
      'docs/factory.md',
      'docs/review-rules.md',
      'docs/adr/0008-content-schema.md',
      'CLAUDE.md',
      'AGENTS.md',
      '.claude/agents/linguist.md',
      '.claude/skills/dispatch/SKILL.md',
      '.agents/skills/dispatch/SKILL.md',
      '.codex/agents/qa.toml',
    ]) {
      assertRuns(file, ['web-test']);
    }
  });

  test('a file in docs/specs or docs/legal that is not Markdown runs every job', () => {
    assert.deepEqual(skipped(['docs/specs/example.json']), []);
    assert.deepEqual(skipped(['docs/legal/notice.txt']), []);
  });

  // ADR-0021, section 6: a pull request that changes only a generated table runs the drift check.
  test('the design standard runs the job that has the drift check of its generated tables', () => {
    for (const file of [
      'docs/design-standard/reference/tokens.md',
      'docs/design-standard/reference/skin-te.md',
      'docs/design-standard/tokens.md',
      'docs/design-standard/skins/telugu.md',
      'docs/design-standard/color/pairs.md',
    ]) {
      assertRuns(file, ['web-test']);
      assert.deepEqual(
        skipped([file]),
        JOBS.filter((job) => job !== 'web-test'),
        file,
      );
    }
  });

  test('the content and the web app run the jobs that build the app', () => {
    for (const file of [
      'content/te/lexemes/a.json',
      'content/review/2026-12-05-seed-batch.md',
      'apps/web/src/App.svelte',
      'apps/site/src/pages/index.astro',
    ]) {
      assertRuns(file, WEB);
      assert.ok(skipped([file]).includes('rust-test'), file);
    }
  });

  test('the API runs the Rust, image and real API jobs', () => {
    const jobs = ['rust-test', 'rust-check', 'api-image', 'e2e-api', 'caddy-image', 'web-test'];
    for (const file of ['apps/api/src/main.rs', 'apps/api/migrations/1_a.up.sql', '.sqlx/q.json']) {
      assertRuns(file, jobs);
      assert.ok(skipped([file]).includes('e2e-shard'), file);
    }
    assertRuns('apps/api/Cargo.toml', [...jobs, 'rust-deps']);
  });

  // A test or a build that names a file must run when that file changes. This reads each quoted
  // path in the code. It cannot see a path that code joins from folder names at run time.
  test('each file that code names runs the jobs of that code', () => {
    const jobsOf = (source) => {
      if (/^apps\/api\/.*\.rs$/.test(source)) return ['rust-test', 'rust-check'];
      // A source of the app or the site can be a build input, so each web job can read it. A
      // `.test.` file runs only in `Web tests`.
      if (/^apps\/(web|site)\//.test(source)) {
        return /\.test\.[a-z]+$/.test(source) ? ['web-test'] : WEB;
      }
      if (/^(packages|scripts|\.claude\/hooks)\//.test(source)) return ['web-test'];
      // `Web tests` runs the infra tests (`npm run test:infra`).
      if (/^infra\/.*\.test\.mjs$/.test(source)) return ['web-test'];
      return [];
    };
    // A file that only the test module of a Rust source reads cannot change a result of
    // `rust-check`. The module ends at its first `}` with no indent (`cargo fmt`). Code after
    // it keeps the jobs of the source.
    const partsOf = (source, code) => {
      const jobs = jobsOf(source);
      if (!/^apps\/api\/src\/.*\.rs$/.test(source)) return [[code, jobs]];
      const modules = /^#\[cfg\(test\)\]\s*mod \w+ \{[\s\S]*?^\}/gm;
      return [
        [code.replace(modules, ''), jobs],
        [(code.match(modules) ?? []).join('\n'), ['rust-test']],
      ];
    };
    // Code that compares a name, writes it in a temporary folder or puts it in a message, and
    // does not read the file. Add a pair here only when that is true.
    const notRead = [
      ['.claude/hooks/test/codex.test.mjs', 'docs/orchestrator.md'],
      ['.claude/hooks/test/bd-prime.test.mjs', 'docs/dev-setup.md'],
      ['apps/api/src/routes/mod.rs', 'docs/adr/0015-api-versioning.md'],
      ['infra/upgrade/upgrade.test.mjs', 'docs/operations.md'],
      ['scripts/local-gates.test.mjs', 'docs/building.md'],
      ['scripts/local-gates.test.mjs', 'docs/specs/progress.md'],
      ['scripts/tool-debt.test.mjs', 'docs/codex.md'],
      ['scripts/toolchain-check.mjs', 'docs/dependencies.md'],
    ].map((pair) => pair.join(' '));
    const known = new Set(tracked);
    const literal = /(['"`])((?:\.{1,2}\/)*[\w.-]+(?:\/[\w.-]+)*\.(?:md|json|toml|txt|html))\1/g;
    const problems = [];
    let found = 0;
    for (const source of tracked.filter((f) => /\.(mjs|js|ts|svelte|astro|rs)$/.test(f))) {
      // This file names files to test the filter.
      if (source === 'scripts/ci-changes.test.mjs' || jobsOf(source).length === 0) continue;
      const code = read(source)
        .split('\n')
        .filter((line) => !/^\s*(\/\/|\/?\*|<!--)/.test(line))
        .join('\n');
      const names = partsOf(source, code).flatMap(([text, jobs]) =>
        [...text.matchAll(literal)].map((match) => [match[2], jobs]),
      );
      for (const [name, jobs] of names) {
        // Many temporary test folders have a file with this name.
        if (name === 'README.md') continue;
        const targets = [
          posix.join(dirname(source), name),
          posix.normalize(name),
          // `join(repo, 'docs', 'specs', 'lessons.md')` gives only the file name.
          `docs/specs/${name}`,
          `docs/legal/${name}`,
        ].filter((target) => known.has(target));
        for (const target of targets) {
          found += 1;
          if (notRead.includes(`${source} ${target}`)) continue;
          const missing = jobs.filter((job) => !affects(target).includes(job));
          if (missing.length > 0) problems.push(`${source} names ${target}: ${missing}`);
        }
      }
    }
    assert.ok(found > 20, `only ${found} names found`);
    assert.deepEqual(problems, []);
  });
});

describe('changed files', () => {
  const dir = mkdtempSync(join(tmpdir(), 'ci-changes-'));
  after(() => rmSync(dir, { recursive: true, force: true }));
  const gitIn = (cwd, ...args) =>
    execFileSync('git', ['-c', 'user.name=t', '-c', 'user.email=t@example.test', ...args], {
      cwd,
      stdio: ['ignore', 'pipe', 'ignore'],
    });
  const git = (...args) => gitIn(dir, ...args);
  const write = (path, text) => {
    mkdirSync(dirname(join(dir, path)), { recursive: true });
    writeFileSync(join(dir, path), text);
  };
  const commit = (message) => {
    git('add', '-A');
    git('commit', '-qm', message);
  };

  // The base branch moves after the pull request starts, as on GitHub.
  git('init', '-q', '-b', 'main');
  write('apps/api/src/old.rs', 'fn main() {}\n');
  commit('base');
  git('switch', '-qc', 'pr');
  write('docs/notes é.md', 'x\n');
  mkdirSync(join(dir, 'docs'), { recursive: true });
  git('mv', 'apps/api/src/old.rs', 'docs/old.md');
  commit('pr');
  git('switch', '-q', 'main');
  write('package.json', '{}\n');
  commit('main moves');
  git('merge', '-q', '--no-ff', 'pr', '-m', 'merge');

  test('the list has both paths of a rename and no file of the base branch', () => {
    assert.deepEqual(changedFiles(dir).sort(), [
      'apps/api/src/old.rs',
      'docs/notes é.md',
      'docs/old.md',
    ]);
  });

  const output = (event) => {
    const file = join(dir, '.git', `output-${event}`);
    const result = spawnSync(process.execPath, [script], {
      cwd: dir,
      env: { ...process.env, GITHUB_EVENT_NAME: event, GITHUB_OUTPUT: file },
      encoding: 'utf8',
    });
    assert.equal(result.status, 0, result.stderr);
    return readFileSync(file, 'utf8');
  };

  test('a pull request writes the skipped jobs with a comma on both ends', () => {
    const skip = JOBS.filter((job) => !affects('apps/api/src/old.rs').includes(job));
    assert.equal(output('pull_request'), `skip=,${skip.join(',')},\n`);
  });

  test('a push and a release skip nothing', () => {
    assert.equal(output('push'), 'skip=,,\n');
    assert.equal(output('release'), 'skip=,,\n');
  });

  test('a checkout with no base commit fails, so that every job runs', () => {
    const single = mkdtempSync(join(tmpdir(), 'ci-changes-single-'));
    try {
      gitIn(single, 'init', '-q', '-b', 'main');
      gitIn(single, 'commit', '-qm', 'only', '--allow-empty');
      assert.throws(() => changedFiles(single), /HEAD\^1/);
    } finally {
      rmSync(single, { recursive: true, force: true });
    }
  });
});

describe('ci.yml', () => {
  const ci = read('.github/workflows/ci.yml');
  const jobs = ci.slice(ci.indexOf('\njobs:\n'));
  const names = [...jobs.matchAll(/^ {2}([a-z0-9-]+):$/gm)].map((m) => m[1]);
  const job = (name) => new RegExp(`\n  ${name}:\n[\\s\\S]*?(?=\n\n  \\S|$)`).exec(ci)[0];

  test('each job in the list, and no other job, has the skip condition with its own id', () => {
    for (const name of names) {
      const ids = [...job(name).matchAll(/contains\(needs\.changes\.outputs\.skip, ',(.*?),'\)/g)];
      assert.deepEqual(
        ids.map((m) => m[1]),
        JOBS.includes(name) ? [name] : [],
        name,
      );
    }
    for (const name of JOBS) assert.ok(names.includes(name), name);
  });

  // `!cancelled()` and `!contains(...)`: if the `changes` job fails, its output is empty and the
  // job runs.
  test('a skippable job waits for the filter and runs when the filter gives no answer', () => {
    for (const name of JOBS) {
      const text = job(name);
      // A release builds the Caddy image with the signatures of sign-packs (release.test.mjs).
      const after = name === 'caddy-image' ? ', sign-packs' : '';
      assert.ok(text.includes(`\n    needs: [release-check, changes${after}]\n`), name);
      assert.match(text, /if: >-\n {6}\$\{\{ !cancelled\(\) && /, name);
      assert.ok(text.includes(`&& !contains(needs.changes.outputs.skip, ',${name},') }}`), name);
    }
  });

  test('the filter job and the jobs outside the list run on every event', () => {
    for (const name of ['changes', 'secrets', 'content']) {
      assert.doesNotMatch(job(name), /needs\.changes/, name);
    }
    assert.doesNotMatch(job('changes'), /\n {4}(if|needs):/);
  });

  const gates = {
    rust: ['rust-test', 'rust-check'],
    web: ['web-test', 'web-build'],
    e2e: ['e2e-shard', 'e2e-timing', 'e2e-api'],
  };

  /** Runs the shell script of a gate job with these results and this skip list. */
  function gate(name, results, skip) {
    const run = /\n {8}run: \|\n((?: {10}.*\n?)+)/.exec(job(name))[1].replace(/^ {10}/gm, '');
    const RESULTS = Object.entries(results)
      .map(([part, result]) => `${part}=${result}`)
      .join(' ');
    return spawnSync('sh', ['-eu', '-c', run], {
      env: { ...process.env, RESULTS, SKIP: skip },
    }).status;
  }

  for (const [name, parts] of Object.entries(gates)) {
    test(`the ${name} gate accepts a skip only when the filter asked for it`, () => {
      const needs = /\n {4}needs: \[(.*)\]\n/.exec(job(name))[1].split(', ');
      assert.deepEqual(needs, ['changes', ...parts]);
      const results = /\n {10}RESULTS: >-\n((?: {12}.*\n)+)/.exec(job(name))[1];
      assert.deepEqual(
        results.trim().split(/\n */),
        needs.map((id) => `${id}=\${{ needs.${id}.result }}`),
      );
      const all = (result) => Object.fromEntries(needs.map((part) => [part, result]));
      const passed = all('success');
      const skip = `,${parts.join(',')},`;
      assert.equal(gate(name, passed, ',,'), 0);
      const skippedParts = { ...all('skipped'), changes: 'success' };
      assert.equal(gate(name, skippedParts, skip), 0);
      assert.equal(gate(name, skippedParts, ''), 1);
      assert.equal(gate(name, skippedParts, ',,'), 1);
      for (const part of needs) {
        for (const result of ['failure', 'cancelled']) {
          assert.equal(gate(name, { ...passed, [part]: result }, skip), 1, `${part} ${result}`);
        }
        assert.equal(gate(name, { ...passed, [part]: 'skipped' }, ',other,'), 1, part);
      }
    });
  }
});
