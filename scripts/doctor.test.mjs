import { test } from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

import { DISPATCH_PIN, dispatchLine } from './doctor.mjs';

test('the dispatch launch command passes the pinned model and effort', () => {
  const skill = readFileSync(
    new URL('../.claude/skills/dispatch/SKILL.md', import.meta.url),
    'utf8',
  );
  const launches = skill.split('\n').filter((line) => line.includes('claude --bg -n'));
  assert.equal(launches.length, 1);
  const flags = `--model ${DISPATCH_PIN.model} --effort ${DISPATCH_PIN.effort} `;
  assert.ok(launches[0].includes(flags), launches[0]);
});

test('OK when the user default is the pin', () => {
  for (const settings of [
    { model: 'sonnet' },
    { model: 'claude-sonnet-5-5' },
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
  assert.match(fable, /^WARN .*model fable, effort high/);
  const effort = {
    model: 'sonnet',
    modelSettings: { 'claude-sonnet-5-5': { effortLevel: 'low' } },
  };
  assert.match(dispatchLine(effort, {}), /^WARN .*model sonnet, effort low/);
  assert.match(dispatchLine({}, {}), /^WARN .*model not set/);
  assert.match(
    dispatchLine({ model: 'sonnet' }, { ANTHROPIC_MODEL: 'opus' }),
    /^WARN .*model opus/,
  );
  assert.match(dispatchLine(null, {}), /^WARN .*cannot read/);
});

test('WARN when the environment overrides the pinned effort', () => {
  const settings = { model: 'sonnet' };
  const line = dispatchLine(settings, { CLAUDE_CODE_EFFORT_LEVEL: 'high' });
  assert.match(line, /^WARN .*CLAUDE_CODE_EFFORT_LEVEL=high overrides/);
  const fromSettings = { ...settings, env: { CLAUDE_CODE_EFFORT_LEVEL: 'low' } };
  assert.match(dispatchLine(fromSettings, {}), /CLAUDE_CODE_EFFORT_LEVEL=low overrides/);
});

test('--dispatch reads the user settings and prints one line', () => {
  const dir = mkdtempSync(join(tmpdir(), 'ot-doctor-'));
  try {
    writeFileSync(join(dir, 'settings.json'), JSON.stringify({ model: 'fable' }));
    const env = { ...process.env, CLAUDE_CONFIG_DIR: dir };
    delete env.ANTHROPIC_MODEL;
    delete env.CLAUDE_CODE_EFFORT_LEVEL;
    const script = fileURLToPath(new URL('./doctor.mjs', import.meta.url));
    const out = execFileSync(process.execPath, [script, '--dispatch'], { env, encoding: 'utf8' });
    assert.match(out.trim(), /^WARN Dispatch .*model fable/);
    assert.equal(out.trim().split('\n').length, 1);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});
