// Codex support: the hooks under Codex input, and parity of the Codex files
// with the Claude Code files. Run: npm run test:hooks
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';
import { readdirSync, readFileSync } from 'node:fs';

const root = join(dirname(fileURLToPath(import.meta.url)), '..', '..', '..');
const read = (p) => readFileSync(join(root, p), 'utf8').replace(/\r\n/g, '\n');
const config = JSON.parse(read('.codex/hooks.json')).hooks;
const MODEL = { opus: 'gpt-6.2-sol', sonnet: 'gpt-6.1-terra', haiku: 'gpt-6-luna' };

const hookCommand = (event, matcher) =>
  config[event].find((entry) => entry.matcher === matcher).hooks[0].command;

/** Run the command from .codex/hooks.json through the shell, from a subfolder. */
function run(command, event, shell) {
  const r = spawnSync(command, {
    shell: shell ?? true,
    cwd: join(root, 'docs'),
    input: JSON.stringify({ cwd: root, ...event }),
    encoding: 'utf8',
    env: { ...process.env, NODE_ENV: 'test', OT_HOOK_BRANCH: 'bead/x' },
  });
  return r.status;
}
const git = (command, shell) =>
  run(hookCommand('PreToolUse', '^Bash$'), { tool_name: 'Bash', tool_input: { command } }, shell);
const patch = (...lines) =>
  run(hookCommand('PreToolUse', '^apply_patch$'), {
    tool_name: 'apply_patch',
    tool_input: { command: ['*** Begin Patch', ...lines, '*** End Patch'].join('\n') },
  });

test('Codex git guard blocks merges and pushes to main', () => {
  assert.equal(git('gh pr merge 1'), 2);
  assert.equal(git('git push origin main'), 2);
  assert.equal(git('rtk git push origin main'), 2);
  assert.equal(git('rtk proxy gh pr merge 1'), 2);
  assert.equal(git(['bash', '-lc', 'gh pr merge 1']), 2);
  assert.equal(git('git status'), 0);
});

test('Codex git guard reads PowerShell escapes', () => {
  assert.equal(git('gh pr mer`ge 1'), 2);
});

test(
  'the Codex hook command works in Windows PowerShell',
  { skip: process.platform !== 'win32' },
  () => {
    const command = hookCommand('PreToolUse', '^Bash$');
    const r = spawnSync(
      'powershell',
      ['-NoProfile', '-Command', `${command}; exit $LASTEXITCODE`],
      {
        cwd: join(root, 'docs'),
        input: JSON.stringify({ tool_name: 'Bash', tool_input: { command: 'gh pr merge 1' } }),
        encoding: 'utf8',
      },
    );
    assert.equal(r.status, 2);
  },
);

test('Codex secret guard checks patch paths and added lines', () => {
  const token = `ghp_${'a'.repeat(36)}`;
  assert.equal(patch('*** Add File: apps/web/.env', '+A=1'), 2);
  assert.equal(patch('*** Update File: a.txt', '*** Move to: .env.local', '+A=1'), 2);
  assert.equal(patch('*** Update File: a.txt', '@@', `+key = ${token}`), 2);
  assert.equal(patch('*** Update File: a.txt', '@@', `-key = ${token}`, '+key = ""'), 0);
  assert.equal(patch('*** Add File: .env.example', '+A=1'), 0);
});

function frontmatter(path) {
  const block = read(path).split('\n---')[0].split('\n').slice(1);
  return Object.fromEntries(
    block.map((l) => [l.slice(0, l.indexOf(':')), l.slice(l.indexOf(':') + 1).trim()]),
  );
}
const names = (dir) => readdirSync(join(root, dir)).map((f) => f.replace(/\.(md|toml)$/, ''));
const unquote = (s) => s.replace(/^"|"$/g, '');

test('each Claude agent has one Codex agent', () => {
  assert.deepEqual(names('.codex/agents').sort(), names('.claude/agents').sort());
});

for (const name of names('.claude/agents')) {
  test(`Codex agent ${name} matches the Claude agent`, () => {
    const claude = frontmatter(`.claude/agents/${name}.md`);
    const toml = read(`.codex/agents/${name}.toml`);
    const value = (key) => JSON.parse(toml.match(new RegExp(`^${key} = (".*")$`, 'm'))[1]);
    assert.equal(value('name'), claude.name);
    assert.equal(value('description'), unquote(claude.description));
    assert.equal(value('model'), MODEL[claude.model]);
    assert.ok(toml.includes(`.claude/agents/${name}.md`));
    assert.equal(
      toml.includes('Do not create, change or delete files'),
      !/\b(Write|Edit)\b/.test(claude.tools),
    );
  });
}

for (const name of names('.claude/skills')) {
  test(`Codex skill ${name} matches the Claude skill`, () => {
    const claude = frontmatter(`.claude/skills/${name}/SKILL.md`);
    const codex = frontmatter(`.agents/skills/${name}/SKILL.md`);
    assert.equal(codex.name, claude.name);
    assert.equal(codex.description, claude.description);
    assert.ok(read(`.agents/skills/${name}/SKILL.md`).includes(`.claude/skills/${name}/SKILL.md`));
  });
}
