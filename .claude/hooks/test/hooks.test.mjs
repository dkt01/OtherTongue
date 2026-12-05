// Run: node --test .claude/hooks/test/
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';

const hooks = join(dirname(fileURLToPath(import.meta.url)), '..');

function run(hook, event, branch = 'bead/x') {
  const r = spawnSync(process.execPath, [join(hooks, hook)], {
    input: JSON.stringify(event),
    encoding: 'utf8',
    env: { ...process.env, OT_HOOK_BRANCH: branch },
  });
  return { code: r.status, err: r.stderr };
}
const bash = (command) => ({ tool_name: 'Bash', tool_input: { command } });
const write = (file_path, content) => ({ tool_name: 'Write', tool_input: { file_path, content } });

test('guard-git blocks commit on main', () => {
  assert.equal(run('guard-git.mjs', bash('git add . && git commit -m "x"'), 'main').code, 2);
  assert.equal(run('guard-git.mjs', bash('git -C repo commit -m x'), 'main').code, 2);
});

test('guard-git allows commit on a bead branch', () => {
  assert.equal(run('guard-git.mjs', bash('git commit -m "feat: x"')).code, 0);
});

test('guard-git blocks push to main', () => {
  assert.equal(run('guard-git.mjs', bash('git push origin main')).code, 2);
  assert.equal(run('guard-git.mjs', bash('git push origin HEAD:main')).code, 2);
  assert.equal(run('guard-git.mjs', bash('git push --force origin +main')).code, 2);
  assert.equal(run('guard-git.mjs', bash('git push'), 'main').code, 2);
  assert.equal(run('guard-git.mjs', bash('git push origin HEAD'), 'main').code, 2);
});

test('guard-git allows push of a bead branch', () => {
  assert.equal(run('guard-git.mjs', bash('git push -u origin bead/iq3.5-hooks')).code, 0);
  assert.equal(run('guard-git.mjs', bash('git push')).code, 0);
  assert.equal(run('guard-git.mjs', bash('git push origin bead/x'), 'main').code, 0);
});

test('guard-git blocks --no-verify, -n and gh pr merge', () => {
  assert.equal(run('guard-git.mjs', bash('git commit --no-verify -m x')).code, 2);
  assert.equal(run('guard-git.mjs', bash('git commit -nm x')).code, 2);
  assert.equal(run('guard-git.mjs', bash('gh pr merge 3 --squash')).code, 2);
});

test('guard-git ignores words inside quoted text', () => {
  assert.equal(run('guard-git.mjs', bash('git commit -m "blocks gh pr merge and -n and git push origin main"')).code, 0);
  assert.equal(run('guard-git.mjs', bash("git commit -m 'line1\ngh pr merge\nline3'")).code, 0);
  assert.equal(run('guard-git.mjs', bash('git commit -m "x" && gh pr merge 1')).code, 2);
});

test('guard-git ignores unrelated commands', () => {
  assert.equal(run('guard-git.mjs', bash('git status && cargo test')).code, 0);
  assert.equal(run('guard-git.mjs', bash('git log --oneline -5'), 'main').code, 0);
});

// Build fake secrets at runtime so this file does not trip secret scanners.
const fakeGh = 'ghp' + '_' + 'A'.repeat(36);
const fakeKey = '-----BEGIN ' + 'PRIVATE KEY-----';

test('guard-secrets blocks fake secrets', () => {
  assert.equal(run('guard-secrets.mjs', write('src/a.ts', `const t = "${fakeGh}";`)).code, 2);
  assert.equal(run('guard-secrets.mjs', write('k.pem', fakeKey)).code, 2);
  const conn = 'postgres://app:' + 's3cretpass' + '@db:5432/ot';
  assert.equal(run('guard-secrets.mjs', write('cfg.toml', conn)).code, 2);
});

test('guard-secrets blocks real .env files but allows examples', () => {
  assert.equal(run('guard-secrets.mjs', write('.env', 'A=1')).code, 2);
  assert.equal(run('guard-secrets.mjs', write('infra/.env.production', 'A=1')).code, 2);
  assert.equal(run('guard-secrets.mjs', write('.env.example', 'A=changeme')).code, 0);
});

test('guard-secrets allows placeholders and normal code', () => {
  assert.equal(run('guard-secrets.mjs', write('cfg.toml', 'url = "postgres://app:${DB_PASSWORD}@db/ot"')).code, 0);
  assert.equal(run('guard-secrets.mjs', write('a.rs', 'fn main() { println!("hi"); }')).code, 0);
});

test('check-format passes when no project files exist and stops loops', () => {
  const r = spawnSync(process.execPath, [join(hooks, 'check-format.mjs')], {
    input: JSON.stringify({ stop_hook_active: true }),
    encoding: 'utf8',
  });
  assert.equal(r.status, 0);
});
