import { test } from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import {
  copyFileSync,
  mkdirSync,
  mkdtempSync,
  readdirSync,
  readFileSync,
  rmSync,
  writeFileSync,
} from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

import { LAUNCH_FLAGS, SAFETY_LINE } from './claude-launch.mjs';
import { checks, DISPATCH_PIN, dispatchLine } from './doctor.mjs';
import { GATES } from './local-gates.mjs';

test('doctor checks each tool that a local gate starts', () => {
  const names = new Set(checks.map((c) => c.name));
  // Part of Git Bash.
  const builtIn = new Set(['mkdir']);
  const checkOf = {
    cargo: 'cargo',
    'cargo sqlx': 'sqlx-cli',
    'cargo deny': 'cargo-deny',
    sqlx: 'sqlx-cli',
    node: 'Node.js',
    npm: 'npm',
    git: 'Git',
    curl: 'curl',
    docker: 'Docker',
    sh: 'sh',
    python3: 'python3',
    'pre-commit': 'pre-commit',
  };
  const tools = GATES.flatMap(([, command]) =>
    command
      .replace(/ # .*$/, '')
      .split('&&')
      .map((part) => part.trim().split(/\s+/)),
  ).map((words) => {
    // Leading NAME=value words set the environment. They are not the tool.
    const [first, second] = words.slice(words.findIndex((word) => !/^[A-Za-z_]\w*=/.test(word)));
    return first === 'cargo' && ['sqlx', 'deny'].includes(second) ? `cargo ${second}` : first;
  });
  for (const tool of tools) {
    if (builtIn.has(tool)) continue;
    assert.ok(names.has(checkOf[tool]), `doctor has no check for ${tool}`);
  }
  // Scripts that the gates run start these tools. The gate command scan cannot see them.
  const startedByScripts = [
    'timeout', // scripts/ci-playwright-install.test.mjs (npm test)
    'tar', // infra/upgrade/fake-host.mjs (npm test)
    'sha256sum', // infra/audio-mirror/test.sh
    'oasdiff', // scripts/api-contract.mjs
  ];
  for (const tool of startedByScripts) {
    assert.ok(names.has(tool), `doctor has no check for ${tool}`);
  }
});

test('the dispatch launch command passes the pinned model and effort', () => {
  const skill = readFileSync(
    new URL('../.claude/skills/dispatch/SKILL.md', import.meta.url),
    'utf8',
  );
  const launches = skill.split('\n').filter((line) => line.includes('claude --bg -n'));
  assert.equal(launches.length, 1);
  // The skill and the queue runner read the flags from one source.
  assert.ok(launches[0].includes(' $flags '), launches[0]);
  // No launch with no flags: an empty result would leave each flag unpinned.
  assert.match(
    skill,
    /flags="\$\(node scripts\/claude-launch\.mjs\)" && \[ -n "\$flags" \] \|\| \{.*exit 1; \}/,
  );
  assert.ok(skill.includes(SAFETY_LINE));
  assert.doesNotMatch(launches[0], /--(model|effort|permission-mode|settings)\b/);
  assert.deepEqual(LAUNCH_FLAGS, [
    ...['--model', DISPATCH_PIN.model, '--effort', DISPATCH_PIN.effort],
    ...['--permission-mode', 'auto', '--no-chrome'],
    ...['--settings', '.claude/bead-session.settings.json'],
  ]);
});

const beadSettings = () =>
  JSON.parse(
    readFileSync(new URL('../.claude/bead-session.settings.json', import.meta.url), 'utf8'),
  );

test('the bead session settings only narrow what a session can do', () => {
  const settings = beadSettings();
  const allowed = [
    'disableClaudeAiConnectors',
    'disableArtifact',
    'disableBundledSkills',
    'enabledPlugins',
    'skillOverrides',
    'permissions',
  ];
  for (const key of Object.keys(settings)) {
    assert.ok(allowed.includes(key), key);
  }
  assert.deepEqual(Object.keys(settings.permissions), ['deny']);
  for (const [plugin, value] of Object.entries(settings.enabledPlugins)) {
    assert.equal(value, false, plugin);
  }
  for (const [skill, value] of Object.entries(settings.skillOverrides)) {
    assert.equal(value, 'off', skill);
  }
});

test('the bead session settings keep the skills that the factory uses', () => {
  const settings = beadSettings();
  const project = readdirSync(new URL('../.claude/skills/', import.meta.url));
  for (const skill of [...project, 'gh-stack', 'asd-ste100']) {
    for (const key of Object.keys(settings.skillOverrides)) {
      assert.ok(key !== skill && !key.endsWith(`:${skill}`), key);
    }
    for (const [plugin, enabled] of Object.entries(settings.enabledPlugins)) {
      assert.ok(enabled || !plugin.startsWith(`${skill}@`), plugin);
    }
  }
});

test('OK when the user default is the pin', () => {
  for (const settings of [
    { model: 'sonnet' },
    { model: 'claude-sonnet-5-6' },
    { model: 'sonnet[1m]' },
    { model: 'claude-sonnet-5-6[1m]' },
    { model: 'claude-sonnet-5-6-20261001' },
    // The top-level key does not apply to current models.
    { model: 'sonnet', effortLevel: 'high' },
    // A saved level of a different model does not apply.
    { model: 'sonnet', modelSettings: { 'claude-fable-5-2': { effortLevel: 'high' } } },
  ]) {
    assert.match(dispatchLine(settings, {}), /^OK .*--model sonnet --effort medium/);
  }
});

test('WARN when the user default differs', () => {
  const fable = dispatchLine(
    { model: 'fable', modelSettings: { 'claude-fable-5-2': { effortLevel: 'high' } } },
    {},
  );
  assert.match(fable, /^WARN .*model fable/);
  const effort = {
    model: 'sonnet',
    modelSettings: { 'claude-sonnet-5-6': { effortLevel: 'low' } },
  };
  assert.match(dispatchLine(effort, {}), /^WARN .*effort low/);
  // An older Sonnet key does not hide the level of the current model.
  const olderKey = {
    model: 'sonnet',
    modelSettings: {
      'claude-sonnet-4-5': { effortLevel: 'medium' },
      'claude-sonnet-5-6': { effortLevel: 'high' },
    },
  };
  assert.match(dispatchLine(olderKey, {}), /^WARN .*effort high/);
  assert.match(dispatchLine({ model: 'claude-sonnet-4-5' }, {}), /^WARN .*model claude-sonnet-4-5/);
  assert.match(dispatchLine({}, {}), /^WARN .*model not set/);
  assert.match(
    dispatchLine({ model: 'sonnet' }, { ANTHROPIC_MODEL: 'opus' }),
    /^WARN .*model opus/,
  );
  assert.match(dispatchLine(null, {}), /^WARN .*cannot read/);
  assert.match(dispatchLine({ model: 'sonnet' }, {}, [null, {}]), /^WARN .*cannot read/);
});

test('WARN when the environment overrides the pinned effort', () => {
  const settings = { model: 'sonnet' };
  const high = { CLAUDE_CODE_EFFORT_LEVEL: 'high' };
  const overrides = /^WARN .*CLAUDE_CODE_EFFORT_LEVEL=high overrides/;
  assert.match(dispatchLine(settings, high), overrides);
  assert.match(dispatchLine(null, high), overrides);
  assert.match(dispatchLine({ ...settings, env: high }, {}), overrides);
  assert.match(dispatchLine(settings, {}, [{}, { env: high }]), overrides);
});

test('the variable sets the effective effort', () => {
  const settings = {
    model: 'sonnet',
    modelSettings: { 'claude-sonnet-5-6': { effortLevel: 'high' } },
  };
  assert.match(dispatchLine(settings, { CLAUDE_CODE_EFFORT_LEVEL: 'medium' }), /^OK /);
  // A settings file replaces the shell value.
  const project = [{ env: { CLAUDE_CODE_EFFORT_LEVEL: 'medium' } }];
  assert.match(dispatchLine(settings, { CLAUDE_CODE_EFFORT_LEVEL: 'high' }, project), /^OK /);
});

test('--dispatch reads the user and project settings from a path with a space', () => {
  const root = mkdtempSync(join(tmpdir(), 'ot doctor-'));
  try {
    for (const dir of ['scripts', '.claude', 'user']) mkdirSync(join(root, dir));
    for (const file of [
      'package.json',
      'scripts/claude-launch.mjs',
      'scripts/doctor.mjs',
      'scripts/oasdiff.mjs',
      'scripts/playwright-browsers.mjs',
    ]) {
      copyFileSync(new URL(`../${file}`, import.meta.url), join(root, file));
    }
    const env = { ...process.env, CLAUDE_CONFIG_DIR: join(root, 'user') };
    delete env.ANTHROPIC_MODEL;
    delete env.CLAUDE_CODE_EFFORT_LEVEL;
    const run = () =>
      execFileSync(process.execPath, [join(root, 'scripts', 'doctor.mjs'), '--dispatch'], {
        env,
        encoding: 'utf8',
      }).trim();

    writeFileSync(join(root, 'user', 'settings.json'), JSON.stringify({ model: 'fable' }));
    assert.match(run(), /^WARN Dispatch .*model fable\)$/);

    const local = { env: { CLAUDE_CODE_EFFORT_LEVEL: 'low' } };
    writeFileSync(join(root, '.claude', 'settings.local.json'), JSON.stringify(local));
    assert.match(run(), /^WARN Dispatch .*CLAUDE_CODE_EFFORT_LEVEL=low overrides/);
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
});
