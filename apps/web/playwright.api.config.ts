// `npm run test:e2e:api`: the end-to-end tests against the real API (e2e/api/). They need
// PostgreSQL, Mailpit and Cargo (docs/building.md). The other tests use a stub API
// (playwright.config.ts). Do not run both at the same time: they use the same ports.
import { defineConfig, devices } from '@playwright/test';
import { ports } from './e2e/lib/ports';
import { previewServer } from './e2e/lib/preview';
import { realApiSettings } from './e2e/lib/real-api-env';
import { testTimeouts } from './e2e/lib/timeouts';

const { origin, apiUrl } = realApiSettings();

export default defineConfig({
  testDir: './e2e/api',
  forbidOnly: !!process.env.CI,
  reporter: 'list',
  ...testTimeouts,
  // A test does not run again after a 429 (docs/specs/auth.md section 6.5, rule 4).
  retries: 0,
  // Reduced motion, as in playwright.config.ts: no test reads a part while it moves.
  use: { baseURL: origin, reducedMotion: 'reduce' },
  projects: [{ name: 'api', use: { ...devices['Desktop Chrome'] } }],
  webServer: [
    {
      command: 'node e2e/lib/real-api-server.ts',
      url: `${apiUrl}/api/health`,
      reuseExistingServer: false,
      // The first build of the API takes some minutes.
      timeout: 15 * 60_000,
      stdout: 'pipe',
    },
    // The web build can take more than 60 s after a Cargo build (limit: e2e/lib/timeouts.ts).
    previewServer(ports.app, apiUrl),
  ],
});
