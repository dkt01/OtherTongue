// Run: node --test .claude/hooks/test/hooks.test.mjs
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync, execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';
import { mkdtempSync, rmSync, readFileSync, existsSync } from 'node:fs';
import { tmpdir } from 'node:os';

const hooks = join(dirname(fileURLToPath(import.meta.url)), '..');

/** Run a hook. `branch` uses the test-only override; pass null to use real git. */
function run(hook, event, branch = 'bead/x') {
  const env = { ...process.env, NODE_ENV: 'test' };
  if (branch === null) delete env.OT_HOOK_BRANCH;
  else env.OT_HOOK_BRANCH = branch;
  const r = spawnSync(process.execPath, [join(hooks, hook)], {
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
