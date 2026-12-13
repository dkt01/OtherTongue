import assert from 'node:assert/strict';
import { test } from 'node:test';
import { check, readRepository } from './check-config-docs.mjs';

const row = (name, secret = 'No') => `| \`${name}\` | Meaning. | none | \`x\` | ${secret} |`;

/** Problems for one source file, with `names` documented and listed in the right example file. */
function problems(file, text, { doc = [], env = [], composeEnv = [], acmeEnv = [] } = {}) {
  return check({
    sources: [{ file, text }],
    doc: doc.map((name) => row(name)).join('\n'),
    env: env.map((name) => `# ${name}=x`).join('\n'),
    composeEnv: composeEnv.map((name) => `${name}=x`).join('\n'),
    acmeEnv: acmeEnv.map((name) => `${name}=x`).join('\n'),
  });
}

test('the repository documents every variable that the code reads', () => {
  assert.deepEqual(check(readRepository()), []);
});

test('reads the scripts and the agent hooks, but not its own test data', () => {
  const files = readRepository().sources.map(({ file }) => file);
  assert.ok(files.includes('.claude/hooks/lib.mjs'));
  assert.ok(files.includes('scripts/toolchain-check.mjs'));
  assert.ok(!files.includes('scripts/check-config-docs.test.mjs'));
});

const reads = [
  ['apps/api/src/a.rs', 'lookup("OT_NEW")', 'OT_NEW'],
  ['.claude/hooks/lib.mjs', 'process.env.OT_NEW', 'OT_NEW'],
  ['scripts/a.mjs', 'process.env.NEW_FLAG', 'NEW_FLAG'],
  ['apps/api/src/a.rs', 'get("SMTP_NEW")', 'SMTP_NEW'],
  ['apps/api/src/a.rs', 'std::env::var_os("NEW_FLAG")', 'NEW_FLAG'],
  ['apps/api/tests/a.rs', 'const NAME: &str = "OT_NEW";', 'OT_NEW'],
  ['apps/web/vite.config.ts', 'process.env.OT_NEW ?? "x"', 'OT_NEW'],
  ['apps/web/src/a.ts', "process.env['OT_NEW']", 'OT_NEW'],
  ['apps/web/src/a.svelte', 'import.meta.env.VITE_NEW', 'VITE_NEW'],
  ['apps/site/astro.config.mjs', 'import.meta.env["PUBLIC_NEW"]', 'PUBLIC_NEW'],
  ['infra/dns/update.sh', 'X=${OT_NEW:-1}', 'OT_NEW'],
  ['infra/dns/update.sh', 'echo "$OT_NEW"', 'OT_NEW'],
  ['infra/caddy/Caddyfile', ':{$OT_NEW:8081} {', 'OT_NEW'],
  ['infra/caddy/Caddyfile', 'respond {env.OT_NEW}', 'OT_NEW'],
];

for (const [file, text, name] of reads) {
  test(`finds ${name} in ${file}: ${text}`, () => {
    assert.deepEqual(problems(file, text), [
      `${name} (${file}): no row in docs/configuration.md`,
      `${name} (${file}): not in .env.example`,
    ]);
    assert.deepEqual(problems(file, text, { doc: [name], env: [name] }), []);
  });
}

test('a Compose variable belongs in infra/.env.example', () => {
  const file = 'infra/compose.yaml';
  const text = 'image: ${OT_NEW:?Set OT_NEW}';
  assert.deepEqual(problems(file, text, { doc: ['OT_NEW'], env: ['OT_NEW'] }), [
    `OT_NEW (${file}): not in infra/.env.example`,
  ]);
  assert.deepEqual(problems(file, text, { doc: ['OT_NEW'], composeEnv: ['OT_NEW'] }), []);
});

test('a variable of the certificate job belongs in its own example file', () => {
  for (const file of ['infra/acme/compose.yaml', 'infra/acme/renew-cert.sh']) {
    const text = 'x=${OT_NEW}';
    const found = problems(file, text, {
      doc: ['OT_NEW'],
      env: ['OT_NEW'],
      composeEnv: ['OT_NEW'],
    });
    assert.deepEqual(found, [`OT_NEW (${file}): not in infra/acme/acme.env.example`]);
    assert.deepEqual(problems(file, text, { doc: ['OT_NEW'], acmeEnv: ['OT_NEW'] }), []);
  }
  const file = 'infra/compose.yaml';
  assert.deepEqual(problems(file, 'x=${OT_NEW}', { doc: ['OT_NEW'], acmeEnv: ['OT_NEW'] }), [
    `OT_NEW (${file}): not in infra/.env.example`,
  ]);
});

test('an escaped dollar sign in Compose is not a variable', () => {
  assert.deepEqual(problems('infra/compose.yaml', 'command: echo $$HOME'), []);
});

test('ignores variables that are not settings', () => {
  const text =
    'process.env.CI; process.env.PATH; import.meta.env.MODE; process.env.NODE_ENV;' +
    'process.env.CLAUDE_PROJECT_DIR; process.env.GITHUB_OUTPUT';
  assert.deepEqual(problems('apps/web/src/a.ts', text), []);
});

test('a get method in Rust does not read a variable', () => {
  assert.deepEqual(problems('apps/api/src/a.rs', 'headers.get("ETAG")'), []);
});

test('reports a documented OT_ variable that nothing reads', () => {
  assert.deepEqual(problems('apps/api/src/a.rs', '', { doc: ['OT_GONE'] }), [
    'OT_GONE: in docs/configuration.md, but no code reads it',
  ]);
  assert.deepEqual(problems('apps/api/src/a.rs', '', { env: ['OT_GONE'] }), [
    'OT_GONE: in .env.example, but no code reads it',
  ]);
  assert.deepEqual(problems('apps/api/src/a.rs', '', { composeEnv: ['OT_GONE'] }), [
    'OT_GONE: in infra/.env.example, but no code reads it',
  ]);
  assert.deepEqual(problems('apps/api/src/a.rs', '', { acmeEnv: ['OT_GONE'] }), [
    'OT_GONE: in infra/acme/acme.env.example, but no code reads it',
  ]);
});

test('a name in prose is not a row', () => {
  const found = check({
    sources: [{ file: 'apps/api/src/a.rs', text: 'lookup("OT_NEW")' }],
    doc: 'Set `OT_NEW` to use it.',
    env: 'OT_NEW=x',
    composeEnv: '',
  });
  assert.deepEqual(found, ['OT_NEW (apps/api/src/a.rs): no row in docs/configuration.md']);
});

test('a row needs meaning, default, example and secret', () => {
  for (const bad of [
    '| `OT_NEW` | Meaning. |',
    '| `OT_NEW` | Meaning. |  | `x` | No |',
    '| `OT_NEW` | Meaning. | none | `x` | maybe |',
  ]) {
    const found = check({
      sources: [{ file: 'apps/api/src/a.rs', text: 'lookup("OT_NEW")' }],
      doc: bad,
      env: 'OT_NEW=x',
      composeEnv: '',
    });
    assert.equal(found.length, 1, bad);
    assert.match(found[0], /^OT_NEW: the row in docs\/configuration\.md needs/);
  }
});
