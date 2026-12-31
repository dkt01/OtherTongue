// guard-secrets. Run: npm run test:hooks
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { run, write } from './fixtures.mjs';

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
