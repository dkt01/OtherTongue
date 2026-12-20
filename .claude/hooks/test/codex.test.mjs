// Codex support: the hooks under Codex input, and parity of the Codex files
// with the Claude Code files. Run: npm run test:hooks
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { dirname, join, parse } from 'node:path';
import { readdirSync, readFileSync } from 'node:fs';

const root = join(dirname(fileURLToPath(import.meta.url)), '..', '..', '..');
const read = (p) => readFileSync(join(root, p), 'utf8').replace(/\r\n/g, '\n');
const config = JSON.parse(read('.codex/hooks.json')).hooks;
const MODEL = { opus: 'gpt-6.2-sol', sonnet: 'gpt-6.1-terra', haiku: 'gpt-6-luna' };
// Terra ends a build early (docs/codex.md, "Models").
const MODEL_OF_AGENT = { 'builder-rust': 'gpt-6.2-sol', 'builder-web': 'gpt-6.2-sol' };

const hookCommand = (event, matcher) =>
  config[event].find((entry) => entry.matcher === matcher).hooks[0].command;

/** Run the command from .codex/hooks.json through the shell, from a subfolder. */
function run(command, event) {
  const r = spawnSync(command, {
    shell: true,
    cwd: join(root, 'docs'),
    input: JSON.stringify({ cwd: root, ...event }),
    encoding: 'utf8',
    env: { ...process.env, NODE_ENV: 'test', OT_HOOK_BRANCH: 'bead/x' },
  });
  return r.status;
}
const git = (command) =>
  run(hookCommand('PreToolUse', '^Bash$'), { tool_name: 'Bash', tool_input: { command } });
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

test('Codex git guard reads an argument list without a shell', () => {
  assert.equal(git(['gh', 'pr', 'merge', '1']), 2);
  assert.equal(git(['git', 'push', 'origin', 'main']), 2);
  assert.equal(git(['git', 'status']), 0);
  assert.equal(git(['bash', '-c', 'gh pr merge "$0"', '1']), 2);
  assert.equal(git(['bash', '-c', 'git push origin "$0"', 'main']), 2);
  assert.equal(git(['cmd', '/c', 'gh', 'pr', 'merge', '1']), 2);
  assert.equal(git(['pwsh', '-Command', 'gh', 'pr', 'merge', '1']), 2);
});

test('both tools block a merge through the GraphQL API', () => {
  for (const mutation of ['mergePullRequest', 'enablePullRequestAutoMerge', 'mergeBranch']) {
    const command = `gh api graphql -f query='mutation{${mutation}(input:{}){clientMutationId}}'`;
    assert.equal(git(command), 2, mutation);
    const claude = spawnSync(process.execPath, [join(root, '.claude/hooks/guard-git.mjs')], {
      input: JSON.stringify({ tool_name: 'Bash', tool_input: { command }, cwd: root }),
      encoding: 'utf8',
    });
    assert.equal(claude.status, 2, mutation);
  }
  assert.equal(git("gh api graphql -f query='query{viewer{login}}'"), 0);
});

test('Codex git guard blocks merge text and interactive shells', () => {
  for (const c of [
    'bash -c "gh pr merge 1"',
    'cmd /c gh pr merge 1',
    "Start-Process gh -ArgumentList 'pr merge 1'",
    'echo 1 | xargs gh pr merge',
    'pwsh',
    'bash -i',
    'powershell -NoProfile',
    'python3',
    'python3.12',
    'py',
    'pwsh -Command -',
    'powershell -File -',
    'bash --noprofile --norc',
    'sh -x',
    'node --interactive',
  ]) {
    assert.equal(git(c), 2, c);
  }
  for (const c of ['node --version', 'node scripts/doctor.mjs', 'bash -lc "git status"']) {
    assert.equal(git(c), 0, c);
  }
});

test(
  'Codex git guard reads PowerShell escapes on Windows',
  { skip: process.platform !== 'win32' },
  () => {
    assert.equal(git('git pu`sh origin main'), 2);
  },
);

test('a Codex guard that cannot load blocks the call', () => {
  for (const matcher of ['^Bash$', '^apply_patch$']) {
    const r = spawnSync(hookCommand('PreToolUse', matcher), {
      shell: true,
      cwd: parse(root).root,
      input: '{}',
      encoding: 'utf8',
      env: { ...process.env, GIT_DIR: join(root, 'no-such-dir') },
    });
    assert.equal(r.status, 2, matcher);
  }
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
    assert.equal(value('model'), MODEL_OF_AGENT[name] ?? MODEL[claude.model]);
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

test('each Codex skill except beads has a Claude skill', () => {
  const codex = names('.agents/skills').filter((n) => n !== 'beads');
  assert.deepEqual(codex.sort(), names('.claude/skills').sort());
});

test('AGENTS.md has the same project rules and commands as CLAUDE.md', () => {
  const agents = read('AGENTS.md');
  const claude = read('CLAUDE.md');
  const shared = claude
    .split('## Build & Test')[1]
    .split('```bash\n')[1]
    .split('```')[0]
    .trim()
    .split('\n');
  shared.push(claude.match(/^Do not put details of the owner's home network.*$/m)[0]);
  shared.push('Do not run `bd dolt push`, and do not commit a beads export.');
  for (const line of shared) assert.ok(agents.includes(line), line);
});

test('CLAUDE.md and AGENTS.md hold no orchestrator-only text', () => {
  for (const file of ['CLAUDE.md', 'AGENTS.md']) {
    const text = read(file);
    for (const heading of ['## Agent Context Profiles', '## Session Completion']) {
      assert.ok(!text.includes(heading), `${file}: ${heading} is in docs/orchestrator.md`);
    }
    assert.ok(text.includes('docs/orchestrator.md'), file);
  }
  // Every subagent run loads CLAUDE.md.
  assert.ok(read('CLAUDE.md').replaceAll('\r', '').length <= 2500, 'CLAUDE.md is too long');
});

test('review-rules.md has the finding format of factory.md section 4', () => {
  const lines = (file) => read(file).replaceAll('\r', '').split('\n');
  const factory = lines('docs/factory.md');
  const start = factory.findIndex((l) => l.startsWith('## 4.'));
  const end = factory.findIndex((l) => l.startsWith('## 5.'));
  assert.ok(start >= 0 && end > start);
  const format = factory
    .slice(start, end)
    .filter((l) => /^(\[|`\[DEBT\]|- \*\*)/.test(l) || l.includes('`VERDICT: PASS`'));
  assert.ok(format.length >= 7, 'format lines found');
  const rules = lines('docs/review-rules.md');
  for (const line of format) assert.ok(rules.includes(line), line);
});

test('review-rules.md names each document of factory.md hard rule 9', () => {
  const factory = read('docs/factory.md');
  // Section 2 also has a numbered item 9, so start from the hard rules.
  const rulesStart = factory.indexOf('\n## 3.');
  const start = factory.indexOf('\n9. ', rulesStart);
  const end = factory.indexOf('\n10. ', start);
  assert.ok(rulesStart >= 0 && start >= 0 && end > start);
  const rule = factory.slice(start, end);
  const paths = rule
    .split('\n')
    .filter((l) => l.startsWith('|'))
    .flatMap((l) => l.match(/docs\/[\w./-]+/g) ?? []);
  assert.ok(paths.length >= 7, 'document paths found');
  const rules = read('docs/review-rules.md');
  for (const path of paths) assert.ok(rules.includes(path), path);
});

test('no agent is told to read all of factory.md', () => {
  // "Read all of docs/factory.md", "Read the whole docs/factory.md", or "Read" or
  // "Follow docs/factory.md" with no section after it. "Do not read ..." is permitted.
  const whole =
    /(?<!\b(?:not|never)\s+)\b(?:read|follow)\s+(?:(?:all\s+of|the\s+whole)\s+`?docs\/factory\.md\b|`?docs\/factory\.md`?(?:\s+(?:first|and)\b|\s*,|\.(?!\w)|\s*$))/im;
  for (const dir of ['.claude/agents', '.codex/agents']) {
    for (const file of readdirSync(join(root, dir))) {
      const text = read(`${dir}/${file}`);
      assert.doesNotMatch(text, whole, `${dir}/${file}`);
      assert.doesNotMatch(text, /Read `docs\/factory\.md`/, `${dir}/${file}`);
    }
  }
});

test('each review brief tells the reviewer to read the head by SHA, not FETCH_HEAD', () => {
  const skill = read('.claude/skills/review-panel/SKILL.md');
  const briefs = [...skill.matchAll(/```\n(Review (?:PR|the fix)[\s\S]*?)```/g)].map((m) => m[1]);
  assert.equal(briefs.length, 2);
  for (const brief of briefs) {
    assert.ok(brief.includes('git show <headRefOid>:<path>'));
    assert.ok(brief.includes('Do not run `git fetch`. Do not use `FETCH_HEAD`'));
  }
});

test('each reviewer agent names review-rules.md', () => {
  const reviewers = [
    'skeptic',
    'code-quality',
    'security',
    'docs-proofreader',
    'accessibility',
    'legal-privacy',
  ];
  for (const name of reviewers) {
    assert.ok(read(`.claude/agents/${name}.md`).includes('docs/review-rules.md'), name);
  }
});
