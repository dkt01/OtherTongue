// Run: node --test .claude/hooks/test/hooks.test.mjs
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { spawn, spawnSync, execFileSync } from 'node:child_process';
import { once } from 'node:events';
import { fileURLToPath } from 'node:url';
import { delimiter, dirname, join } from 'node:path';
import {
  mkdtempSync,
  mkdirSync,
  rmSync,
  readFileSync,
  existsSync,
  symlinkSync,
  writeFileSync,
  chmodSync,
  utimesSync,
  copyFileSync,
  statSync,
} from 'node:fs';
import fs from 'node:fs';
import { syncBuiltinESMExports } from 'node:module';
import { tmpdir } from 'node:os';
import {
  cachedPrime,
  isContext,
  TTL_MS,
  warnIfLong,
  CONTEXT_LIMIT,
  WARN_AT,
} from '../bd-prime-cache.mjs';

const hooks = join(dirname(fileURLToPath(import.meta.url)), '..');

/** Run a hook. `branch` uses the test-only override; pass null to use real git. */
function run(hook, event, branch = 'bead/x', args = [], extraEnv = {}) {
  const env = { ...process.env, NODE_ENV: 'test', ...extraEnv };
  if (branch === null) delete env.OT_HOOK_BRANCH;
  else env.OT_HOOK_BRANCH = branch;
  const r = spawnSync(process.execPath, [join(hooks, hook), ...args], {
    input: JSON.stringify(event),
    encoding: 'utf8',
    env,
  });
  return r.status;
}
const bash = (command, cwd) => ({ tool_name: 'Bash', tool_input: { command }, cwd });
const pwsh = (command, cwd) => ({ tool_name: 'PowerShell', tool_input: { command }, cwd });
const write = (file_path, content) => ({ tool_name: 'Write', tool_input: { file_path, content } });
const git = (b, ...a) => run('guard-git.mjs', bash(...a), b);

// ---------- guard-git with the branch override ----------

test('blocks commit on main', () => {
  assert.equal(git('main', 'git add . && git commit -m "x"'), 2);
  assert.equal(git('main', 'git -c user.name=a commit -m x'), 2);
});

test('allows commit on a bead branch', () => {
  assert.equal(git('bead/x', 'git commit -m "feat: x"'), 0);
});

test('blocks push to main', () => {
  for (const c of [
    'git push origin main',
    'git push origin HEAD:main',
    'git push --force origin +main',
    'git push origin :main',
    'git push origin feature:refs/heads/main',
  ]) {
    assert.equal(git('bead/x', c), 2, c);
  }
  assert.equal(git('main', 'git push'), 2);
  assert.equal(git('main', 'git push origin HEAD'), 2);
});

test('blocks push --all and --mirror', () => {
  assert.equal(git('bead/x', 'git push --all origin'), 2);
  assert.equal(git('bead/x', 'git push --mirror origin'), 2);
});

test('allows push of a bead branch', () => {
  assert.equal(git('bead/x', 'git push -u origin bead/iq3.5-hooks'), 0);
  assert.equal(git('bead/x', 'git push'), 0);
  assert.equal(git('main', 'git push origin bead/x'), 0);
});

test('blocks hook skipping and merging', () => {
  for (const c of [
    'git commit --no-verify -m x',
    'git commit -nm x',
    'git push --no-verify',
    'git -c core.hooksPath=/dev/null commit -m x',
    'git config core.hooksPath /tmp/none',
    'gh pr merge 3 --squash',
    'gh stack merge',
    'gh -R o/r stack merge 2 --yes --squash',
    'gh extension exec stack merge',
    'gh ext exec stack merge 2',
    'gh extensions exec stack merge',
    'gh stack alias sm',
    'gh-stack merge',
    '/usr/bin/gh-stack merge 2',
    'gh-stack.exe merge',
    'gs merge',
    'gh-stack alias sm',
    'gs alias sm',
    '/usr/bin/gh pr merge 3',
    '"C:/Program Files/GitHub CLI/gh.exe" pr merge 3',
    'gh alias set sm "stack merge"',
    'gh api -X PUT repos/o/r/pulls/2/merge',
  ]) {
    assert.equal(git('bead/x', c), 2, c);
  }
});

test('allows a read-only query of core.hooksPath', () => {
  for (const c of [
    'git config core.hooksPath',
    'git config --get core.hooksPath',
    'git config --get-all core.hooksPath',
    'git config --local core.hooksPath',
    'git config --global --get core.hooksPath',
    'git config --local --get-all core.hooksPath',
    'git config --show-origin --get core.hooksPath',
    'git config get core.hooksPath',
    'git config get --all --local core.hooksPath',
    'git config --list --show-origin core.hooksPath',
    'git config --comment x --get core.hooksPath',
    'git config --get-all core.hooksPath ^regex',
    'git config --type=bool core.hooksPath',
    'git -C /tmp/x config --get core.hooksPath',
    'git -C /tmp/x config core.hooksPath',
    'git config --file .git/config --get core.hooksPath',
    'git config --get core.hooksPath 2>/dev/null',
    'git config --get core.hooksPath >out',
    'echo $(git config --get core.hooksPath)',
  ]) {
    assert.equal(git('bead/x', c), 0, c);
  }
});

test('blocks each change of core.hooksPath', () => {
  for (const c of [
    'git config core.hooksPath /tmp/none',
    'git config core.hooksPath ""',
    "git config core.hooksPath ''",
    'git config --local core.hooksPath /tmp/none',
    'git config --global core.hooksPath /tmp/none',
    'git config --add core.hooksPath /tmp/none',
    'git config --replace-all core.hooksPath /tmp/none',
    'git config --unset core.hooksPath',
    'git config --unset-all core.hooksPath',
    'git config --local --unset core.hooksPath',
    'git config --global --unset-all core.hooksPath',
    'git config set core.hooksPath /tmp/none',
    'git config set --local core.hooksPath /tmp/none',
    'git config unset core.hooksPath',
    'git config unset --global core.hooksPath',
    'git config --get --unset core.hooksPath',
    'git config --get core.hooksPath --replace-all',
    'git config --edit core.hooksPath',
    'git config core.hooksPath `echo /tmp/none`',
    'git config core.hooksPath {x}',
    "git config core.hooksPath '>x'",
    'git config core.hooksPath ">x"',
    "git config core.hooksPath '2>&1'",
    'git config core.hooksPath "<x"',
    "git config core.hooksPath '&>x'",
    "git config core.hooksPath '>/dev/null'",
    'git config core.hooksPath /x 2>&1',
    'git config --file x --unknown-option core.hooksPath',
    'git config --type bool core.hooksPath true',
    'git -C /tmp/x config core.hooksPath /tmp/none',
    'git -c core.hooksPath=/dev/null config --get core.hooksPath',
    'git -c core.hooksPath=/dev/null status',
    'git config CORE.HOOKSPATH /tmp/none',
    'echo /x | xargs git config core.hooksPath',
    'echo /x | xargs -n1 git config --local core.hooksPath',
    'cmd //c git config core.hooksPath (x)',
    'echo /x | xargs cmd //c git config core.hooksPath',
    'echo /x | xargs cmd //c "git config core.hooksPath"',
  ]) {
    assert.equal(git('bead/x', c), 2, c);
  }
});

test('blocks a PowerShell group value after core.hooksPath', () => {
  assert.equal(run('guard-git.mjs', pwsh('git config core.hooksPath (Get-Location)'), 'bead/x'), 2);
  assert.equal(run('guard-git.mjs', pwsh('git config --get core.hooksPath'), 'bead/x'), 0);
  assert.equal(
    run(
      'guard-git.mjs',
      pwsh("Start-Process git -ArgumentList 'config','core.hooksPath','()'"),
      'bead/x',
    ),
    2,
  );
  assert.equal(run('guard-git.mjs', pwsh('cmd /c git config core.hooksPath (x)'), 'bead/x'), 2);
  assert.equal(
    run('guard-git.mjs', pwsh('cmd /c "git config core.hooksPath" (Get-Location)'), 'bead/x'),
    2,
  );
});

test('follows checkout/switch inside one command', () => {
  assert.equal(git('bead/x', 'git checkout main && git commit -m x'), 2);
  assert.equal(git('bead/x', 'git switch main; git push'), 2);
  assert.equal(git('main', 'git checkout -b bead/y && git commit -m x'), 0);
  assert.equal(git('main', 'git switch -c bead/y && git push -u origin bead/y'), 0);
});

test('ignores words inside quotes and heredocs', () => {
  assert.equal(
    git('bead/x', 'git commit -m "blocks gh pr merge and -n and git push origin main"'),
    0,
  );
  assert.equal(git('bead/x', "git commit -m 'line1\ngh pr merge\nline3'"), 0);
  const heredoc =
    "git commit -F - <<EOF\nIt's done; gh pr merge later\ngit push origin main\nEOF\necho ok";
  assert.equal(git('bead/x', heredoc), 0);
  assert.equal(git('bead/x', 'git commit -m "x" && gh pr merge 1'), 2);
  assert.equal(git('bead/x', 'git commit -m x\ngh pr merge 1'), 2);
});

test('PowerShell quoting: backslash is not an escape', () => {
  const evt = pwsh('git commit -m "fix C:\\dir\\" ; git push origin main ; echo "x"');
  assert.equal(run('guard-git.mjs', evt, 'bead/x'), 2);
  const here = "git commit -m @'\ngh pr merge 3\n'@";
  assert.equal(run('guard-git.mjs', pwsh(here), 'bead/x'), 0);
});

test('round 2: prefixes, gh flags, backticks, checkout of a file', () => {
  assert.equal(git('bead/x', 'env git push origin main'), 2);
  assert.equal(git('bead/x', 'command git push origin main'), 2);
  assert.equal(git('bead/x', 'time git push origin main'), 2);
  assert.equal(git('bead/x', 'gh -R o/r pr merge 2'), 2);
  assert.equal(git('bead/x', 'echo `git push origin main`'), 2);
  assert.equal(git('main', 'git checkout src/a.rs && git commit -am x'), 2);
  assert.equal(git('bead/x', 'git commit -m "use `foo` here"'), 0);
  assert.equal(git('bead/x', 'git commit -F - <<EOF\nEOF\ngh pr merge 1'), 2);
});

test('normal agent commands are allowed', () => {
  const msg = "git add . && git commit -m \"$(cat <<'EOF'\nfeat: x\n\nIt's fine.\nEOF\n)\"";
  assert.equal(git('bead/x', msg), 0);
  assert.equal(git('bead/x', 'cd apps/api; git status'), 0);
  assert.equal(
    run('guard-git.mjs', pwsh('git commit -m x; if ($?) { git push -u origin bead/x }'), 'bead/x'),
    0,
  );
});

test('ignores unrelated commands', () => {
  assert.equal(git('bead/x', 'git status && cargo test 2>&1 | tail'), 0);
  assert.equal(git('main', 'git log --oneline -5'), 0);
  assert.equal(git('main', 'echo git push origin main'), 0);
});

// ---------- guard-git: wrappers, wrapped strings and other merge paths ----------

// Each blocked command is checked in Claude Code mode and in Codex mode.
const BLOCKED = {
  'wrappers with options': [
    'timeout 60 gh pr merge 1',
    'timeout -s KILL 5 gh pr merge 1',
    'timeout --signal=KILL --kill-after 2 5 gh pr merge 1',
    'xargs gh pr merge < ids',
    'echo 1 | xargs -n1 gh pr merge',
    'xargs -I{} gh pr merge {}',
    'env -i gh pr merge 1',
    'env -u X gh pr merge 1',
    '/usr/bin/env - gh pr merge 1',
    'nice -n 10 gh pr merge 1',
    'sudo -u me gh pr merge 1',
    'sudo -E git push origin main',
    'sudo -Eu me timeout 5 gh pr merge 1',
  ],
  'shell keywords': [
    'if gh pr merge 1; then echo; fi',
    'true; then gh pr merge 1',
    '! gh pr merge 1',
    'for i in 1; do gh pr merge $i; done',
    'if true; then git push origin main; fi',
    'while ! gh pr merge 1; do sleep 1; done',
    'until false; do :; done; if false; then :; elif gh pr merge 1; then :; else gh pr merge 2; fi',
  ],
  'wrapped command strings': [
    'bash -c "gh pr merge 1"',
    "sh -c 'git push origin main'",
    'bash -lc "gh stack merge"',
    '/bin/bash -o pipefail -c "gh pr merge 1"',
    'eval "gh pr merge 1"',
    'cmd /c "gh pr merge 1"',
    'cmd //c gh pr merge 1',
    'cmd.exe /d /c "gh pr merge 1"',
    `bash -c "sh -c 'eval \\"gh pr merge 1\\"'"`,
    'eval eval eval eval eval eval eval eval gh pr merge 1',
  ],
  'merge URLs': [
    'curl -X PUT https://api.github.com/repos/o/r/pulls/2/merge',
    'curl.exe -X POST https://api.github.com/repos/o/r/merges',
    '/usr/bin/curl -X PUT https://api.github.com/repos/o/r/pulls/2/merge',
    'gh api -X POST repos/o/r/merges -f base=main -f head=x',
    'gh api -X POST repos/{owner}/{repo}/merges -f base=main -f head=x',
    'gh api -X PUT repos/{owner}/{repo}/pulls/2/merge',
  ],
  'GraphQL merge mutations': [
    "gh api graphql -f query='mutation{mergePullRequest(input:{}){clientMutationId}}'",
    "gh api graphql -f query='mutation{enablePullRequestAutoMerge(input:{}){clientMutationId}}'",
  ],
  'alias installs': [
    'gh alias import -',
    'gh alias import a.yml',
    'gh -R o/r alias import x.yml',
    'gh-stack alias sm',
    'gs alias sm',
    'gh stack alias sm',
  ],
};
const BLOCKED_PWSH = [
  'iex "gh pr merge 1"',
  "Invoke-Expression 'gh pr merge 1'",
  "Invoke-Expression -Command 'gh pr merge 1'",
  'cmd /c "gh pr merge 1"',
  'Start-Process gh -ArgumentList "pr merge 1"',
  "Start-Process -FilePath gh -ArgumentList 'pr', 'merge','1'",
  "Start-Process -Wait -NoNewWindow gh.exe 'pr merge 1'",
  'Start-Process gs -ArgumentList merge',
  'Start-Process gh-stack -ArgumentList "merge" -Wait',
  'Start-Process git -ArgumentList "push origin main"',
];

for (const [name, commands] of Object.entries(BLOCKED)) {
  test(`blocks ${name}`, () => {
    for (const c of commands) {
      assert.equal(git('bead/x', c), 2, c);
      assert.equal(run('guard-git.mjs', bash(c), 'bead/x', ['codex']), 2, `codex: ${c}`);
    }
  });
}

test('blocks PowerShell merge paths', () => {
  for (const c of BLOCKED_PWSH) {
    assert.equal(run('guard-git.mjs', pwsh(c), 'bead/x'), 2, c);
    // Codex reports every shell as "Bash".
    assert.equal(run('guard-git.mjs', bash(c), 'bead/x', ['codex']), 2, `codex: ${c}`);
  }
});

test('allows wrapped commands and merge text that is only data', () => {
  for (const c of [
    'timeout 60 cargo test',
    'echo a | xargs -n1 echo',
    'env -i FOO=1 npm test',
    'if git diff --quiet; then echo ok; fi',
    'bash -c "cargo test"',
    'bash scripts/x.sh -c "gh pr merge 1"',
    'eval "$(ssh-agent -s)"',
    'curl https://api.github.com/repos/o/r/pulls/2',
    'git commit -m "never run gh pr merge or curl .../pulls/2/merge"',
    "git commit -F - <<EOF\nbash -c 'gh pr merge 1'\nEOF",
    'bash -c \'git commit -m "never run gh pr merge"\'',
    'cmd /c git commit -m "a && gh pr merge 1"',
    'gh pr create --title x --body "do not run gh pr merge 3"',
    'gh pr view 3 --json mergeable',
    'gh stack unstack',
    'git merge bead/y',
    'grep -r "pulls/1/merge" docs',
    'echo gh pr merge',
  ]) {
    assert.equal(git('bead/x', c), 0, c);
  }
  for (const c of [
    'iex "git status"',
    'Start-Process gh -ArgumentList "pr view 1"',
    "git commit -m @'\ngh pr merge 3\n'@",
  ]) {
    assert.equal(run('guard-git.mjs', pwsh(c), 'bead/x'), 0, c);
  }
});

test('a cd inside a child shell does not carry over', () => {
  const commit = 'git commit -m x';
  const inChild = (dir) => `bash -c 'cd "${dir.replace(/\\/g, '/')}"'; ${commit}`;
  assert.equal(run('guard-git.mjs', bash(inChild(onBead), onMain), null), 2);
  assert.equal(run('guard-git.mjs', bash(inChild(onMain), onBead), null), 0);
});

test('Codex mode: merge text, interactive shells and new blocks', () => {
  const codex = (c) => run('guard-git.mjs', bash(c), 'bead/x', ['codex']);
  for (const c of [
    'git commit -m "never run gh pr merge"',
    'bash -i',
    "sh -c 'git push origin main'",
    'gh alias import a.yml',
    'gh api -X POST repos/o/r/merges',
  ]) {
    assert.equal(codex(c), 2, c);
  }
  assert.equal(codex('gh pr view 3'), 0);
});

// ---------- guard-git with real git repositories ----------

let tmp, onMain, onBead;
function initRepo(dir, branch) {
  const g = (...a) => execFileSync('git', a, { cwd: dir, stdio: 'ignore' });
  execFileSync('git', ['init', '-q', '-b', 'main', dir], { stdio: 'ignore' });
  g(
    '-c',
    'user.name=t',
    '-c',
    'user.email=t@example.invalid',
    'commit',
    '-q',
    '--allow-empty',
    '-m',
    'init',
  );
  if (branch !== 'main') g('checkout', '-q', '-b', branch);
}
before(() => {
  tmp = mkdtempSync(join(tmpdir(), 'ot-hooks-'));
  onMain = join(tmp, 'main-repo');
  onBead = join(tmp, 'bead-repo');
  initRepo(onMain, 'main');
  initRepo(onBead, 'bead/x');
});
after(() => rmSync(tmp, { recursive: true, force: true }));

test('real git: blocks commit in a repo on main, allows on a bead branch', () => {
  assert.equal(run('guard-git.mjs', bash('git commit -m x', onMain), null), 2);
  assert.equal(run('guard-git.mjs', bash('git commit -m x', onBead), null), 0);
});

test('real git: follows git -C and cd to the repo the command acts on', () => {
  const fwd = (p) => p.replace(/\\/g, '/');
  assert.equal(run('guard-git.mjs', bash(`git -C "${fwd(onBead)}" commit -m x`, onMain), null), 0);
  assert.equal(run('guard-git.mjs', bash(`git -C "${fwd(onMain)}" commit -m x`, onBead), null), 2);
  assert.equal(
    run('guard-git.mjs', bash(`cd "${fwd(onMain)}" && git commit -m x`, onBead), null),
    2,
  );
  assert.equal(run('guard-git.mjs', bash(`cd "${fwd(onBead)}" && git push`, onMain), null), 0);
});

test('real git: Windows backslash paths in double quotes; unreadable dirs fall back', () => {
  assert.equal(run('guard-git.mjs', bash(`cd "${onMain}" && git commit -m x`, onBead), null), 2);
  assert.equal(run('guard-git.mjs', bash(`cd "${onMain}" && git push`, onBead), null), 2);
  assert.equal(
    run('guard-git.mjs', bash('cd ~/no-such-repo-xyz && git commit -m x', onMain), null),
    2,
  );
  assert.equal(run('guard-git.mjs', bash('cd $NO_SUCH_VAR && git push', onMain), null), 2);
});

test('real git: a new repository with no commit uses its own unborn branch (745x)', () => {
  const fwd = (p) => p.replace(/\\/g, '/');
  const unborn = (name) => {
    const dir = join(tmp, `unborn-${name.replace(/\//g, '-')}`);
    execFileSync('git', ['init', '-q', '-b', name, dir], { stdio: 'ignore' });
    return dir;
  };
  const scratch = unborn('scratch');
  const bead = unborn('bead/x');
  const main = unborn('main');
  // The session is on main, the repository of the command is not.
  assert.equal(run('guard-git.mjs', bash('git commit -m x', scratch), null), 0);
  assert.equal(run('guard-git.mjs', bash('git commit -m x', bead), null), 0);
  assert.equal(run('guard-git.mjs', bash(`git -C "${fwd(scratch)}" commit -m x`, onMain), null), 0);
  assert.equal(run('guard-git.mjs', bash(`cd "${fwd(bead)}" && git commit -m x`, onMain), null), 0);
  assert.equal(run('guard-git.mjs', bash(`cd "${fwd(scratch)}" && git push`, onMain), null), 0);
  // An unborn main is still protected.
  assert.equal(run('guard-git.mjs', bash('git commit -m x', main), null), 2);
  assert.equal(run('guard-git.mjs', bash(`git -C "${fwd(main)}" commit -m x`, onBead), null), 2);
});

test('round 3: checkout variants and redirects', () => {
  assert.equal(git('bead/x', 'git checkout main a.txt && git commit -m x'), 0);
  assert.equal(git('bead/x', 'git checkout -t origin/main && git commit -m x'), 2);
  assert.equal(git('bead/x', 'git push origin bead/x 2>&1 | tail -3'), 0);
  assert.equal(git('main', 'git push 2>&1'), 2);
});

test('override is ignored outside NODE_ENV=test', () => {
  const r = spawnSync(process.execPath, [join(hooks, 'guard-git.mjs')], {
    input: JSON.stringify(bash('git commit -m x', onMain)),
    encoding: 'utf8',
    env: { ...process.env, NODE_ENV: 'production', OT_HOOK_BRANCH: 'bead/x' },
  });
  assert.equal(r.status, 2);
});

// ---------- guard-secrets ----------

// Build fake secrets at runtime so this file does not trip secret scanners.
const SECRETS = [
  ['private key', '-----BEGIN ' + 'PRIVATE KEY-----'],
  ['encrypted private key', '-----BEGIN ENCRYPTED ' + 'PRIVATE KEY-----'],
  ['GitHub token', 'ghp' + '_' + 'A'.repeat(36)],
  ['GitHub PAT', 'github' + '_pat_' + 'B'.repeat(70)],
  ['Anthropic key', 'sk-' + 'ant-' + 'api03-' + 'C'.repeat(30)],
  ['OpenAI project key', 'sk-' + 'proj-' + 'Ab_cD-'.repeat(8)],
  ['Stripe key', 'sk_' + 'live_' + 'D'.repeat(24)],
  ['AWS key', 'AKIA' + 'E'.repeat(16)],
  ['Slack token', 'xox' + 'b-' + '1234567890-abc'],
  ['Google key', 'AIza' + 'F'.repeat(35)],
  ['JWT', 'eyJ' + 'hbGciOiJIUzI1' + '.eyJ' + 'zdWIiOiIxMjM0' + '.' + 'G'.repeat(20)],
  ['remote DB URL', 'postgres://app:' + 's3cretpass' + '@db.example.com:5432/ot'],
  ['https basic auth', 'https://bot:' + 'Zq9xLm2wPa' + '@api.example.com/x'],
  ['compose service with a real password', 'postgres://ot:' + 'RealProdPw9' + '@db:5432/ot'],
];

for (const [name, secret] of SECRETS) {
  test(`guard-secrets blocks ${name}`, () => {
    assert.equal(run('guard-secrets.mjs', write('src/a.ts', `const v = "${secret}";`)), 2);
  });
}

test('guard-secrets checks MultiEdit and NotebookEdit', () => {
  const multi = {
    tool_name: 'MultiEdit',
    tool_input: { file_path: 'a.ts', edits: [{ old_string: 'a', new_string: SECRETS[2][1] }] },
  };
  const nb = {
    tool_name: 'NotebookEdit',
    tool_input: { notebook_path: 'n.ipynb', new_source: SECRETS[2][1] },
  };
  assert.equal(run('guard-secrets.mjs', multi), 2);
  assert.equal(run('guard-secrets.mjs', nb), 2);
});

test('guard-secrets blocks real .env files but allows examples', () => {
  for (const f of ['.env', 'infra/.env.production', '.ENV', '.envrc'])
    assert.equal(run('guard-secrets.mjs', write(f, 'A=1')), 2, f);
  for (const f of ['.env.example', '.env.sample', '.env.template'])
    assert.equal(run('guard-secrets.mjs', write(f, 'A=1')), 0, f);
});

test('guard-secrets allows local dev URLs, placeholders and normal code', () => {
  for (const content of [
    'DATABASE_URL=postgres://postgres:postgres@localhost:5432/ot',
    'DATABASE_URL=postgres://ot:devpassword@db:5432/ot',
    'url = "postgres://app:${DB_PASSWORD}@db.example.com/ot"',
    'url = "postgres://app:<password>@db.example.com/ot"',
    'fn main() { println!("hi"); }',
  ]) {
    assert.equal(run('guard-secrets.mjs', write('cfg.toml', content)), 0, content);
  }
});

// ---------- guard-git: worktree removal ----------

/** A repository with a linked worktree `wt/<name>`, and a folder outside it. */
function worktreeFixture(name, { linked }) {
  const root = mkdtempSync(join(tmpdir(), 'ot-hook-wt-'));
  const repo = join(root, 'repo');
  const wt = join(root, 'wt', name);
  const outside = join(root, 'outside');
  mkdirSync(repo);
  mkdirSync(outside);
  writeFileSync(join(outside, 'keep.txt'), 'x');
  const g = (...a) => execFileSync('git', a, { cwd: repo, stdio: 'ignore' });
  g('init', '-b', 'main');
  g('-c', 'user.name=t', '-c', 'user.email=t@example.com', 'commit', '--allow-empty', '-m', 'x');
  g('worktree', 'add', wt, '-b', name);
  mkdirSync(join(wt, 'node_modules', '@scope'), { recursive: true });
  const link = join(wt, 'node_modules', '@scope', 'pkg');
  if (linked) symlinkSync(outside, link, 'junction');
  return { root, repo, wt, link };
}

const guardOn = (platform, event) =>
  run('guard-git.mjs', event, null, [], { OT_HOOK_PLATFORM: platform });

test('blocks git worktree remove of a worktree with a link, on Windows only', () => {
  const { root, repo, wt, link } = worktreeFixture('abc', { linked: true });
  try {
    const path = wt.replaceAll('\\', '/');
    for (const event of [
      bash(`git worktree remove ${path}`, repo),
      bash(`git worktree remove --force "${path}"`, repo),
      bash(`git -C ${repo.replaceAll('\\', '/')} worktree remove ../wt/abc`, root),
      bash(`cd ${path} && git worktree remove .`, repo),
      // git accepts the last part of the path as the name of a worktree.
      bash('git worktree remove abc', repo),
      pwsh(`git worktree remove '${wt}'`, repo),
      bash('git worktree remove "$WT"', repo),
      bash('git worktree remove ../wt/*', repo),
    ]) {
      assert.equal(guardOn('win32', event), 2, event.tool_input.command);
    }
    assert.equal(guardOn('linux', bash(`git worktree remove ${path}`, repo)), 0);

    // After the link is removed, the removal is allowed.
    rmSync(link, { recursive: false, force: true });
    assert.equal(guardOn('win32', bash(`git worktree remove ${path}`, repo)), 0);
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
});

test('on Windows, allows git worktree remove of a worktree with no link, and help', () => {
  const { root, repo, wt } = worktreeFixture('plain', { linked: false });
  try {
    for (const event of [
      bash('git worktree remove ../wt/plain', repo),
      bash(`git worktree remove "${wt}" 2>&1`, repo),
      // The file after a redirect is not a target.
      bash(`git worktree remove "${wt}" > log.txt`, repo),
      bash(`git worktree remove "${wt}" 2>> log.txt < in.txt`, repo),
      // An absolute path does not need the current folder.
      bash(`cd - && git worktree remove "${wt}"`, repo),
      bash('cd - && cd "' + repo + '" && git worktree remove ../wt/plain', repo),
      // A `cd` in a child shell does not carry over.
      bash('bash -c "cd -"; git worktree remove ../wt/plain', repo),
      bash('git worktree remove plain', repo),
      bash('git worktree remove -h', repo),
      bash('git worktree remove --help', repo),
      bash('git worktree list', repo),
    ]) {
      assert.equal(guardOn('win32', event), 0, event.tool_input.command);
    }
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
});

test('on Windows, blocks git worktree remove if it cannot know the folder', () => {
  // No link here: each command is blocked only because the folder is unknown.
  const { root, repo, wt } = worktreeFixture('plain', { linked: false });
  writeFileSync(join(repo, 'wt.txt'), wt);
  try {
    for (const event of [
      // xargs adds paths that the hook cannot see.
      bash('xargs git worktree remove < wt.txt', repo),
      bash(`cat wt.txt | xargs -n 1 git worktree remove --force "${wt}"`, repo),
      // A file is not a worktree folder, and the file after `<` is not a target.
      bash('git worktree remove wt.txt', repo),
      bash('git worktree remove < wt.txt', repo),
      // The hook does not know the folder after these.
      bash('cd - && git worktree remove ../wt/plain', repo),
      bash('cd && git worktree remove ../wt/plain', repo),
      bash('popd && git worktree remove ../wt/plain', repo),
      bash('cd - && cd . && git worktree remove ../wt/plain', repo),
      pwsh('Pop-Location; git worktree remove ../wt/plain', repo),
      // No path: the lexer splits at a parenthesis and a backtick.
      bash('git worktree remove', repo),
      bash('git worktree remove --force', repo),
      bash('git worktree remove $(cat path.txt)', repo),
      bash('git worktree remove `cat path.txt`', repo),
      bash('cat path.txt | xargs git worktree remove', repo),
      pwsh('git worktree remove (Join-Path $root plain)', repo),
      pwsh('git worktree remove $(Get-Content path.txt)', repo),
      // The shell expands `~`.
      bash('git worktree remove ~/wt/plain', repo),
      bash('cd ~ && git worktree remove ../wt/plain', repo),
      bash('git -C ~/repo worktree remove plain', repo),
      // The folder that git runs in does not exist.
      bash('cd "$DIR" && git worktree remove ../wt/plain', repo),
      bash('git -C no-such-dir worktree remove ../../wt/plain', repo),
      // No such folder or worktree name.
      bash('git worktree remove no-such-worktree', repo),
      bash('git worktree remove /no-such-root/wt/plain', repo),
      bash('git worktree remove ../wt/plai[n]', repo),
    ]) {
      assert.equal(guardOn('win32', event), 2, event.tool_input.command);
    }
    assert.equal(guardOn('linux', bash('git worktree remove no-such-worktree', repo)), 0);
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
});

test(
  'on Windows, blocks an MSYS path, which Node resolves to another folder',
  { skip: process.platform !== 'win32' },
  () => {
    const { root, repo, wt } = worktreeFixture('msys', { linked: false });
    try {
      // Without the drive, Node finds this folder, but Git Bash does not mean it.
      const path = wt.replaceAll('\\', '/').replace(/^[a-z]:/i, '');
      for (const command of [
        `git worktree remove "${path}"`,
        `cd "${path}" && git worktree remove .`,
        `git -C "${path}" worktree remove .`,
      ]) {
        assert.equal(guardOn('win32', bash(command, repo)), 2, command);
      }
      const drive = wt.replaceAll('\\', '/').replace(/^([a-z]):/i, '/$1');
      assert.equal(guardOn('win32', bash(`git worktree remove "${drive}"`, repo)), 0, drive);
    } finally {
      rmSync(root, { recursive: true, force: true });
    }
  },
);

// Windows ignores chmod, and root can read every folder.
const cannotLockFolder = process.platform === 'win32' || process.getuid?.() === 0;

test(
  'on Windows rules, blocks git worktree remove if a folder cannot be read',
  { skip: cannotLockFolder },
  () => {
    const { root, repo, wt } = worktreeFixture('locked', { linked: false });
    const locked = join(wt, 'node_modules');
    try {
      chmodSync(locked, 0o000);
      assert.equal(guardOn('win32', bash(`git worktree remove "${wt}"`, repo)), 2);
    } finally {
      chmodSync(locked, 0o755);
      rmSync(root, { recursive: true, force: true });
    }
  },
);

// ---------- check-format ----------

test('check-format stops loops and passes when no project files exist', () => {
  const r = spawnSync(process.execPath, [join(hooks, 'check-format.mjs')], {
    input: JSON.stringify({ stop_hook_active: true }),
    encoding: 'utf8',
  });
  assert.equal(r.status, 0);
  const empty = spawnSync(process.execPath, [join(hooks, 'check-format.mjs')], {
    input: JSON.stringify({ cwd: tmp }),
    encoding: 'utf8',
    env: { ...process.env, CLAUDE_PROJECT_DIR: tmp },
  });
  assert.equal(empty.status, 0);
});

/**
 * Remove a folder that a process can still use. A check that the hook stops can live
 * a short time more, or all of its 60 s if the stop fails on a busy computer. Windows
 * does not remove the folder of a live process (EPERM), and `maxRetries` of rmSync
 * does not wait for it.
 */
function removeWhenFree(dir, waitMs = 90_000) {
  const end = Date.now() + waitMs;
  for (;;) {
    try {
      rmSync(dir, { recursive: true, force: true });
      return;
    } catch (error) {
      if (!['EPERM', 'EBUSY', 'ENOTEMPTY'].includes(error.code) || Date.now() > end) throw error;
      Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, 100);
    }
  }
}

/**
 * A repository whose format check fails on a file that contains BAD. The check
 * appends one line to a log, so a test can count the runs.
 */
function formatFixture({ check = 'node check.cjs' } = {}) {
  const root = mkdtempSync(join(tmpdir(), 'ot-fmt-'));
  const repo = join(root, 'repo');
  mkdirSync(join(repo, 'src'), { recursive: true });
  const sh = (...a) => execFileSync('git', a, { cwd: repo, stdio: 'ignore' });
  const put = (name, text) => writeFileSync(join(repo, name), text);
  const commit = () => {
    sh('add', '-A');
    sh('commit', '-qm', 'x');
  };
  put('package.json', JSON.stringify({ scripts: { 'format:check': check } }));
  put(
    'check.cjs',
    `const fs = require('node:fs');
fs.appendFileSync('../runs.log', 'run\\n');
for (const f of fs.readdirSync('.')) {
  if (f.endsWith('.js') && fs.readFileSync(f, 'utf8').includes('BAD')) process.exit(1);
}
`,
  );
  put('a.js', 'ok\n');
  put('notes.md', 'x\n');
  sh('init', '-q', '-b', 'main');
  sh('config', 'user.email', 't@example.invalid');
  sh('config', 'user.name', 't');
  commit();
  sh('update-ref', 'refs/remotes/origin/main', 'HEAD');
  sh('switch', '-qc', 'bead/x');
  const stop = (...args) =>
    spawnSync(process.execPath, [join(hooks, 'check-format.mjs'), ...args], {
      input: JSON.stringify({ cwd: repo }),
      encoding: 'utf8',
      env: { ...process.env, CLAUDE_PROJECT_DIR: repo },
    });
  const runs = () => {
    const log = join(root, 'runs.log');
    return existsSync(log) ? readFileSync(log, 'utf8').split('\n').filter(Boolean).length : 0;
  };
  const done = () => removeWhenFree(root);
  return { repo, sh, put, commit, stop, runs, done };
}

test('removeWhenFree waits for a process that uses the folder', async () => {
  const dir = mkdtempSync(join(tmp, 'held-'));
  const holder = spawn(
    process.execPath,
    ['-e', "process.stdout.write('up'); setTimeout(() => {}, 1500)"],
    { cwd: dir, stdio: ['ignore', 'pipe', 'ignore'] },
  );
  await once(holder.stdout, 'data');
  removeWhenFree(dir);
  assert.equal(existsSync(dir), false);
});

test('check-format runs no check when no file changed', () => {
  const f = formatFixture();
  try {
    assert.equal(f.stop().status, 0);
    assert.equal(f.runs(), 0);
    f.put('notes.md', 'changed\n');
    f.commit();
    assert.equal(f.stop().status, 0);
    assert.equal(f.runs(), 0, 'Markdown is not checked');
    f.put('a.js', 'changed\n');
    assert.equal(f.stop().status, 0);
    assert.equal(f.runs(), 1);
    assert.equal(f.stop().status, 0);
    f.commit();
    assert.equal(f.stop().status, 0);
    assert.equal(f.runs(), 1, 'a commit of checked content is not a change');
  } finally {
    f.done();
  }
});

test('check-format fails on an unformatted file, committed or not', () => {
  const f = formatFixture();
  try {
    f.put('new.js', 'BAD\n');
    assert.equal(f.stop().status, 2, 'untracked');
    f.commit();
    assert.equal(f.stop().status, 2, 'committed before any pass');
    assert.equal(f.stop().status, 2, 'a failure runs again');
    f.put('new.js', 'ok\n');
    f.commit();
    assert.equal(f.stop().status, 0);
    f.put('a.js', 'BAD\n');
    f.commit();
    assert.equal(f.stop().status, 2, 'committed after a pass');
  } finally {
    f.done();
  }
});

test('check-format does not change the index', () => {
  const f = formatFixture();
  try {
    f.put('new.js', 'ok\n');
    assert.equal(f.stop().status, 0);
    const status = execFileSync('git', ['status', '--porcelain'], {
      cwd: f.repo,
      encoding: 'utf8',
    });
    assert.equal(status, '?? new.js\n');
  } finally {
    f.done();
  }
});

test('check-format runs the check when there is no origin to compare with', () => {
  const f = formatFixture();
  try {
    f.sh('update-ref', '-d', 'refs/remotes/origin/main');
    assert.equal(f.stop().status, 0);
    assert.equal(f.runs(), 1);
  } finally {
    f.done();
  }
});

test('check-format reports a check that times out', () => {
  const f = formatFixture({ check: 'node slow.cjs' });
  try {
    f.put('slow.cjs', 'setTimeout(() => {}, 60000);\n');
    const started = Date.now();
    const r = f.stop('--check-ms=2000');
    assert.ok(Date.now() - started < 30_000, 'the slow process is stopped');
    assert.equal(r.status, 0);
    assert.match(JSON.parse(r.stdout).systemMessage, /npm run format:check did not finish/);
    const again = f.stop('--check-ms=2000');
    assert.match(again.stdout, /did not finish/, 'a timeout saves no pass');
  } finally {
    f.done();
  }
});

test('check-format reports a check that there is no time to start', () => {
  const f = formatFixture();
  try {
    const r = f.stop('--total-ms=1');
    assert.equal(r.status, 0);
    assert.match(JSON.parse(r.stdout).systemMessage, /npm run format:check did not start/);
    assert.equal(f.runs(), 0);
  } finally {
    f.done();
  }
});

test('check-format runs Prettier for a type that is not known', () => {
  const f = formatFixture();
  try {
    f.put('lib.rs', 'x\n');
    f.put('notes.md', 'changed\n');
    assert.equal(f.stop().status, 0);
    assert.equal(f.runs(), 0, 'Prettier never checks these types');
    f.put('manifest.webmanifest', '{}\n');
    assert.equal(f.stop().status, 0);
    assert.equal(f.runs(), 1);
    f.put('new.unknown', 'x\n');
    assert.equal(f.stop().status, 0);
    assert.equal(f.runs(), 2);
  } finally {
    f.done();
  }
});

test('check-format ignores a damaged saved file', () => {
  const f = formatFixture();
  const saved = join(f.repo, '.git', 'ot-format-check.json');
  try {
    const damaged = ['{', 'null', '"text"', '[1]', '{"npm run format:check":"--output=planted"}'];
    for (const text of damaged) {
      writeFileSync(saved, text);
      const r = f.stop();
      assert.equal(r.status, 0, text);
      assert.equal(r.stderr, '', text);
      assert.match(JSON.parse(readFileSync(saved, 'utf8'))['npm run format:check'], /^[0-9a-f]+$/);
    }
    assert.ok(!existsSync(join(f.repo, 'planted')), 'the text is not a git option');
    assert.equal(f.runs(), 0, 'the branch point is used instead');
  } finally {
    f.done();
  }
});

/**
 * A stand-in for node_modules/prettier. It logs the files that it gets and fails on a file that
 * contains BAD.
 */
function addPrettier(f) {
  const bin = join(f.repo, 'node_modules', 'prettier', 'bin');
  mkdirSync(bin, { recursive: true });
  f.put('.gitignore', 'node_modules/\n');
  writeFileSync(
    join(bin, 'prettier.cjs'),
    `const fs = require('node:fs');
const args = process.argv.slice(2);
fs.appendFileSync('../files.log', JSON.stringify(args) + '\\n');
for (const f of args.filter((a) => !a.startsWith('--'))) {
  if (fs.readFileSync(f, 'utf8').includes('BAD')) {
    console.log('bad format in ' + f);
    process.exit(1);
  }
}
`,
  );
  f.commit();
  f.sh('update-ref', 'refs/remotes/origin/main', 'HEAD');
  const log = join(f.repo, '..', 'files.log');
  return () => {
    if (!existsSync(log)) return [];
    const lines = readFileSync(log, 'utf8').split('\n').filter(Boolean);
    rmSync(log);
    return lines.map((l) => JSON.parse(l));
  };
}

test('check-format gives Prettier only the changed files', () => {
  const f = formatFixture();
  try {
    const calls = addPrettier(f);
    f.put('gone.js', 'ok\n');
    f.commit();
    assert.equal(f.stop().status, 0);
    assert.deepEqual(calls(), [['--check', '--ignore-unknown', './gone.js']]);
    rmSync(join(f.repo, 'gone.js'));
    f.put('-dash name.js', 'ok\n');
    f.put('notes.md', 'changed\n');
    assert.equal(f.stop().status, 0);
    assert.deepEqual(calls(), [['--check', '--ignore-unknown', './-dash name.js']]);
    rmSync(join(f.repo, '-dash name.js'));
    assert.equal(f.stop().status, 0);
    assert.deepEqual(calls(), [], 'only a deleted file: nothing to check');
    assert.equal(f.runs(), 0, 'the whole repo is not checked');
  } finally {
    f.done();
  }
});

test('check-format fails on a changed file that Prettier rejects, also when committed', () => {
  const f = formatFixture();
  try {
    addPrettier(f);
    f.put('new.js', 'BAD\n');
    const r = f.stop();
    assert.equal(r.status, 2);
    assert.match(r.stderr, /npm run format:check failed:\nbad format in \.\/new\.js/);
    f.commit();
    assert.equal(f.stop().status, 2, 'committed');
  } finally {
    f.done();
  }
});

test('check-format checks the whole repo when the config or a package file changed', () => {
  const f = formatFixture();
  try {
    const calls = addPrettier(f);
    const whole = ['.prettierrc.json', '.prettierignore', '.editorconfig', 'package-lock.json'];
    for (const [i, name] of [...whole, 'src/package.json'].entries()) {
      f.put(name, '{}\n');
      f.commit();
      assert.equal(f.stop().status, 0, name);
      assert.equal(f.runs(), i + 1, name);
    }
    assert.deepEqual(calls(), []);
  } finally {
    f.done();
  }
});

const noCargo = spawnSync('cargo', ['fmt', '--version']).status !== 0;

test('check-format runs cargo fmt only when a Rust file changed', { skip: noCargo }, () => {
  const f = formatFixture();
  try {
    f.put('Cargo.toml', '[package]\nname = "x"\nversion = "0.0.0"\nedition = "2021"\n');
    f.put('src/lib.rs', 'pub fn  x( ) {}\n');
    f.commit();
    // Unformatted Rust that is already on origin/main is not a change.
    f.sh('update-ref', 'refs/remotes/origin/main', 'HEAD');
    f.put('a.js', 'changed\n');
    assert.equal(f.stop().status, 0);
    f.put('src/lib.rs', 'pub fn  y( ) {}\n');
    f.commit();
    const r = f.stop();
    assert.equal(r.status, 2);
    assert.match(r.stderr, /cargo fmt failed/);
    assert.equal(f.runs(), 1, 'Prettier does not run for a Rust file');
  } finally {
    f.done();
  }
});

// ---------- settings.json wiring ----------

test('settings.json registers every hook with the expected event and matcher', () => {
  const settings = JSON.parse(readFileSync(join(hooks, '..', 'settings.json'), 'utf8'));
  const find = (evt, script) =>
    (settings.hooks[evt] ?? []).find((g) =>
      g.hooks.some((h) => h.command.includes(`.claude/hooks/${script}`)),
    );
  const git = find('PreToolUse', 'guard-git.mjs');
  const sec = find('PreToolUse', 'guard-secrets.mjs');
  const fmt = find('Stop', 'check-format.mjs');
  assert.ok(git && sec && fmt, 'all three hooks are registered');
  assert.deepEqual(git.matcher.split('|').sort(), ['Bash', 'PowerShell']);
  assert.deepEqual(sec.matcher.split('|').sort(), ['Edit', 'MultiEdit', 'NotebookEdit', 'Write']);
  for (const s of ['guard-git.mjs', 'guard-secrets.mjs', 'check-format.mjs'])
    assert.ok(existsSync(join(hooks, s)), s);
});

// ---------- bd-prime: the beads context cache ----------

const context = (text) => JSON.stringify({ hookSpecificOutput: { additionalContext: text } });

/** A cache file in a new folder, and a `run` that counts its calls. */
function primeCase(t, text = 'new') {
  const dir = mkdtempSync(join(tmpdir(), 'ot-prime-'));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  const calls = [];
  const run = async () => {
    calls.push(1);
    await new Promise((done) => setTimeout(done, 200));
    return context(text);
  };
  return { file: join(dir, 'cache.json'), key: '', run, calls };
}
const seed = (file, at, text = 'old', key = '') =>
  writeFileSync(file, JSON.stringify({ at, key, output: context(text) }));

test('bd-prime: sessions that start together run bd one time', async (t) => {
  const c = primeCase(t);
  const out = await Promise.all(Array.from({ length: 8 }, () => cachedPrime(c)));
  assert.equal(c.calls.length, 1);
  assert.deepEqual(out, Array(8).fill(context('new')));
  assert.equal(existsSync(`${c.file}.lock`), false);
});

test('bd-prime: a fresh cache is used, an old cache is not', async (t) => {
  const c = primeCase(t);
  seed(c.file, Date.now());
  assert.equal(await cachedPrime(c), context('old'));
  assert.equal(c.calls.length, 0);
  seed(c.file, Date.now() - TTL_MS - 1_000);
  assert.equal(await cachedPrime(c), context('new'));
});

test('bd-prime: a cache of another database is not used', async (t) => {
  const c = primeCase(t);
  seed(c.file, Date.now(), 'old', 'other');
  assert.equal(await cachedPrime(c), context('new'));
});

test('bd-prime: a failed run gives the old text, or fails without one', async (t) => {
  const c = primeCase(t);
  const run = async () => {
    throw new Error('bd failed');
  };
  await assert.rejects(cachedPrime({ ...c, run }), /bd failed/);
  seed(c.file, 0);
  const warn = t.mock.method(process.stderr, 'write', () => true);
  const out = await cachedPrime({ ...c, run });
  warn.mock.restore();
  assert.equal(out, context('old'));
  assert.equal(warn.mock.callCount(), 1);
  assert.match(warn.mock.calls[0].arguments[0], /^bd-prime: .*older text: bd failed\n$/);
  assert.equal(existsSync(`${c.file}.lock`), false);
});

test('bd-prime: output that is not a context is not saved', async (t) => {
  const c = primeCase(t);
  assert.equal(await cachedPrime({ ...c, run: async () => '' }), '');
  assert.equal(existsSync(c.file), false);
  assert.equal(isContext('{}'), false);
});

test('bd-prime: a context near the limit starts with a warning line', () => {
  const short = context('a'.repeat(WARN_AT));
  assert.equal(warnIfLong(short), short);
  const text = 'a'.repeat(WARN_AT + 1);
  const out = JSON.parse(warnIfLong(context(text))).hookSpecificOutput.additionalContext;
  const [line, ...rest] = out.split('\n');
  assert.ok(line.startsWith('WARNING: '), line);
  for (const part of [`${text.length}`, `${CONTEXT_LIMIT}`, 'docs/dev-setup.md'])
    assert.ok(line.includes(part), part);
  assert.equal(rest.join('\n'), text);
});

test('bd-prime: output that cannot be parsed gets no warning', () => {
  for (const output of ['', 'x'.repeat(WARN_AT + 1), '{}', 'null'])
    assert.equal(warnIfLong(output), output);
});

test('bd-prime: a cache time in the future is not fresh', async (t) => {
  const c = primeCase(t);
  seed(c.file, Date.now() + 3_600_000);
  assert.equal(await cachedPrime(c), context('new'));
});

test('bd-prime: with no cache, a waiter waits longer for the other run', async (t) => {
  const c = primeCase(t);
  writeFileSync(`${c.file}.lock`, '');
  const holder = setTimeout(() => {
    seed(c.file, Date.now(), 'holder');
    rmSync(`${c.file}.lock`);
  }, 600);
  t.after(() => clearTimeout(holder));
  assert.equal(await cachedPrime({ ...c, waitMs: 100 }), context('holder'));
  assert.equal(c.calls.length, 0);
});

test('bd-prime: with an old cache, it does not wait long for another run', async (t) => {
  const c = primeCase(t);
  writeFileSync(`${c.file}.lock`, '');
  seed(c.file, 0);
  assert.equal(await cachedPrime({ ...c, waitMs: 200 }), context('old'));
});

test('bd-prime: the lock of a stopped run is removed', async (t) => {
  const c = primeCase(t);
  writeFileSync(`${c.file}.lock`, '');
  utimesSync(`${c.file}.lock`, new Date(0), new Date(0));
  assert.equal(await cachedPrime(c), context('new'));
  assert.equal(existsSync(`${c.file}.lock`), false);
});

test('bd-prime: a stale lock that cannot be removed does not stop the run', async (t) => {
  const c = primeCase(t);
  mkdirSync(`${c.file}.lock`); // rmSync does not remove a folder without `recursive`.
  utimesSync(`${c.file}.lock`, new Date(0), new Date(0));
  assert.equal(await cachedPrime(c), context('new'));
  assert.equal(c.calls.length, 1);
});

test('bd-prime: a lock that cannot be opened is tried two times', async (t) => {
  const c = primeCase(t);
  const open = fs.openSync;
  let refusals = 1;
  const mock = t.mock.method(fs, 'openSync', (path, flags, ...rest) => {
    if (flags === 'wx' && refusals-- > 0) throw Object.assign(new Error('no'), { code: 'EPERM' });
    return open(path, flags, ...rest);
  });
  syncBuiltinESMExports();
  t.after(() => {
    mock.mock.restore();
    syncBuiltinESMExports();
  });
  assert.equal(await cachedPrime(c), context('new'));
  assert.equal(existsSync(c.file), true); // The second try got the lock.
  rmSync(c.file);
  refusals = 2;
  assert.equal(await cachedPrime(c), context('new'));
  assert.equal(existsSync(c.file), false); // Both tries failed, so there is no cache.
});

test('bd-prime: only the owner can read the cache file', async (t) => {
  if (process.platform === 'win32') return t.skip('Windows has no file mode');
  const c = primeCase(t);
  await cachedPrime(c);
  assert.equal(statSync(c.file).mode & 0o777, 0o600);
});

test('bd-prime: the hook and its two commands work from a subfolder', (t) => {
  const root = mkdtempSync(join(tmpdir(), 'ot-prime-repo-'));
  t.after(() => rmSync(root, { recursive: true, force: true }));
  const repo = join(root, 'repo');
  const bin = join(root, 'bin');
  const sub = join(repo, 'sub');
  const copy = join(repo, '.claude', 'hooks');
  for (const dir of [bin, sub, copy]) mkdirSync(dir, { recursive: true });
  for (const name of ['bd-prime.mjs', 'bd-prime-cache.mjs'])
    copyFileSync(join(hooks, name), join(copy, name));

  // A fake bd, first on PATH: the test must not call the real one.
  const output = context('fake bd');
  writeFileSync(
    join(bin, 'bd'),
    `#!/bin/sh\n[ "$*" = "prime --hook-json" ] || exit 1\nprintf '%s' '${output}'\n`,
  );
  chmodSync(join(bin, 'bd'), 0o755);
  writeFileSync(
    join(bin, 'bd.cmd'),
    `@echo off\r\nif not "%*"=="prime --hook-json" exit /b 1\r\necho ${output}\r\n`,
  );

  // No BEADS_DIR, and no GIT_ variable of a git hook that runs this test.
  const env = Object.fromEntries(
    Object.entries(process.env).filter(([name]) => !/^(BEADS_|GIT_|PATH$)/i.test(name)),
  );
  const path = Object.entries(process.env).find(([name]) => /^PATH$/i.test(name))[1];
  env.PATH = `${bin}${delimiter}${path}`;
  env.CLAUDE_PROJECT_DIR = repo;
  execFileSync('git', ['init', '-q', repo], { env });

  const config = (file) => JSON.parse(readFileSync(join(hooks, '..', '..', file), 'utf8'));
  const [claude, codex] = ['.claude/settings.json', '.codex/hooks.json'].map(
    (file) => config(file).hooks.SessionStart[0].hooks[0].command,
  );
  const commands = [
    `node "${join(copy, 'bd-prime.mjs')}"`,
    // cmd.exe does not read `$NAME`.
    process.platform === 'win32'
      ? claude.replace('$CLAUDE_PROJECT_DIR', '%CLAUDE_PROJECT_DIR%')
      : claude,
    codex,
  ];
  const cache = join(repo, '.git', 'ot-bd-prime.json');
  for (const command of commands) {
    rmSync(cache, { force: true });
    const r = spawnSync(command, { shell: true, cwd: sub, env, encoding: 'utf8' });
    assert.equal(r.status, 0, `${command}\n${r.stderr}`);
    assert.equal(JSON.parse(r.stdout).hookSpecificOutput.additionalContext, 'fake bd', command);
    assert.equal(JSON.parse(readFileSync(cache, 'utf8')).key, '', command);
  }
});

test('bd-prime: each tool starts the session through the cache, one time', () => {
  for (const file of ['.claude/settings.json', '.codex/hooks.json']) {
    const config = JSON.parse(readFileSync(join(hooks, '..', '..', file), 'utf8'));
    const commands = config.hooks.SessionStart.flatMap((g) => g.hooks.map((h) => h.command));
    assert.equal(commands.length, 1, file);
    assert.match(commands[0], /\/bd-prime\.mjs/, file);
  }
});
