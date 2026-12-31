// Upgrades of infra/upgrade/upgrade.sh that succeed, with fake docker and curl commands.
// Run: npm run test:infra
// Needs sh and tar on the PATH (Git Bash on Windows).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { rmSync } from 'node:fs';
import { join } from 'node:path';
import { OLD, NEW, digest, host } from './fake-host.mjs';

test('moves stack.env to the new release after a pull and a backup', (t) => {
  const h = host(t);
  const before = h.read('stack.env');
  const { status, output } = h.run();
  assert.equal(status, 0, output);
  const env = h.read('stack.env');
  assert.match(env, new RegExp(`^OT_CADDY_IMAGE=ghcr.io/example/caddy:${NEW}$`, 'm'));
  assert.match(env, new RegExp(`^OT_CADDY_DIGEST=${digest('c')}$`, 'm'));
  assert.match(env, new RegExp(`^OT_API_DIGEST=${digest('d')}$`, 'm'));
  assert.equal(h.read(`stack.env.before-${NEW}`), before);
  assert.ok(!h.exists('stack.env.next'));
  assert.ok(h.exists(`src/${NEW}/infra/compose.yaml`));
  const calls = h.calls();
  assert.ok(calls.indexOf(' pull') < calls.indexOf('backup\n'));
  assert.ok(calls.indexOf('backup\n') < calls.indexOf(' up -d'));
  assert.ok(output.includes(`${OLD} ${digest('a')} ${digest('b')}`), output);
});

test('-y does not ask', (t) => {
  const h = host(t);
  const { status, output } = h.run(['-y', NEW, digest('c'), digest('d')], '');
  assert.equal(status, 0, output);
});

test('a second run of one version keeps the release before it', (t) => {
  const h = host(t, { newFiles: { 'apps/api/migrations/2.sql': 'new\n' } });
  const before = h.read('stack.env');
  h.write('health', '{"status":"down"}\n');
  assert.equal(h.run().status, 1);
  rmSync(join(h.dir, 'health'));
  const { status, output } = h.run();
  assert.equal(status, 0, output);
  assert.match(output, new RegExp(`To go back: sh \\S+ ${OLD} a{64} b{64}`));
  assert.match(output, /database migrations/);
  assert.equal(h.read(`stack.env.before-${NEW}`), before);
});

test('names what it does not update', (t) => {
  const h = host(t, {
    newFiles: {
      'infra/dns/update.sh': 'new\n',
      'infra/backup/backup.sh': 'new\n',
      'docs/operations.md': 'new\n',
      'apps/api/migrations/2.sql': 'new\n',
    },
  });
  const { status, output } = h.run();
  assert.equal(status, 0, output);
  assert.ok(
    output.includes(
      `upgrade: read "Upgrade notes" before you continue, in ${h.shellDir}/src/${NEW}/docs/operations.md\n`,
    ),
    output,
  );
  assert.match(output, /infra\/dns changed/);
  assert.match(output, /infra\/backup changed/);
  assert.match(output, /database migrations/);
  assert.doesNotMatch(output, /infra\/acme changed/);
});
