import { defineConfig, devices } from '@playwright/test';

const PORT = 4174;
const API_PORT = 4175;
// e2e/voice-check.spec.ts uses the same number.
const VOICE_CHECK_PORT = 4176;
const chromium = { ...devices['Desktop Chrome'] };

// A production build in `e2e` mode (see src/main.ts), so the service worker is real.
export default defineConfig({
  testDir: './e2e',
  // `*.test.ts` files in e2e/lib/ are Vitest tests.
  testMatch: '**/*.spec.ts',
  forbidOnly: !!process.env.CI,
  // Also in CI, so that the log shows each test and each TTI time.
  reporter: 'list',
  use: { baseURL: `http://localhost:${PORT}` },
  projects: [
    { name: 'chromium', use: chromium, testIgnore: ['**/tti.spec.ts', '**/fold-time.spec.ts'] },
    // The focus rules of the home screen also run in Firefox.
    {
      name: 'firefox',
      use: { ...devices['Desktop Firefox'] },
      testMatch: '**/path-focus.spec.ts',
    },
    // After the other tests, so that they do not take CPU time from the measurement.
    {
      name: 'fold-time',
      use: chromium,
      testMatch: '**/fold-time.spec.ts',
      dependencies: ['chromium', 'firefox'],
    },
    {
      name: 'tti',
      use: chromium,
      testMatch: '**/tti.spec.ts',
      dependencies: ['chromium', 'firefox', 'fold-time'],
    },
  ],
  webServer: [
    {
      command: `node e2e/lib/api-stub.mjs ${API_PORT}`,
      // The stub answers every path.
      url: `http://127.0.0.1:${API_PORT}`,
      reuseExistingServer: false,
    },
    {
      command: `npx vite build --mode e2e --outDir dist-e2e && npx vite preview --outDir dist-e2e --port ${PORT} --strictPort`,
      url: `http://localhost:${PORT}`,
      reuseExistingServer: false,
      // The preview server forwards /api to the stub, not to a real API.
      env: { OT_API_URL: `http://127.0.0.1:${API_PORT}` },
    },
    // The device voice check page (voice-check/), a separate static site.
    {
      command: `npm run build:voice-check && npx vite preview --config voice-check/vite.config.ts --port ${VOICE_CHECK_PORT} --strictPort`,
      url: `http://localhost:${VOICE_CHECK_PORT}`,
      reuseExistingServer: false,
    },
  ],
});
