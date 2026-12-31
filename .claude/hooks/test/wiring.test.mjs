// The registration of the hooks in settings.json. Run: npm run test:hooks
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { join } from 'node:path';
import { readFileSync, existsSync } from 'node:fs';
import { hooks } from './fixtures.mjs';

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
