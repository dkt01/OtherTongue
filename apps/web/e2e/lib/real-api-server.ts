// Playwright starts this (playwright.api.config.ts). It builds the API, makes an empty database for
// the run and starts the API. A new process has empty rate limit counters (docs/specs/auth.md
// section 6.5, rule 4).
import { execFileSync, spawn } from 'node:child_process';
import { mkdirSync, writeFileSync } from 'node:fs';
import { dirname } from 'node:path';
import { binaries, repository } from './real-api-binaries.ts';
import { realApiSettings } from './real-api-env.ts';

const settings = realApiSettings();

execFileSync(
  'cargo',
  [
    'build',
    '--locked',
    // A debug argon2 takes seconds. Then tests in parallel wait too long in the hash queue and
    // get 503 (docs/specs/auth.md section 6.3).
    '--config',
    'profile.dev.package.argon2.opt-level=3',
    '-p',
    'othertongue-api',
    '--bin',
    'othertongue-api',
    '--example',
    'e2e_fixture',
  ],
  // The queries come from .sqlx/: the database of DATABASE_URL has no tables.
  { cwd: repository, stdio: 'inherit', env: { ...process.env, SQLX_OFFLINE: 'true' } },
);
const { api, fixture } = binaries();

mkdirSync(dirname(settings.databaseUrlFile), { recursive: true, mode: 0o700 });
writeFileSync(settings.databaseUrlFile, `${settings.databaseUrl}\n`, { mode: 0o600 });
execFileSync(fixture, ['database'], { env: settings.apiEnv, stdio: 'inherit' });

// The API applies the migrations when it starts. Playwright stops this process and its child.
const server = spawn(api, [], { env: settings.apiEnv, stdio: 'inherit' });
server.on('exit', (code) => process.exit(code ?? 1));
