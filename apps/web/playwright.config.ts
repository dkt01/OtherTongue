import { defineConfig, devices } from '@playwright/test';

const PORT = 4174;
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
    { name: 'chromium', use: chromium, testIgnore: '**/tti.spec.ts' },
    // After the other tests, so that they do not take CPU time from the measurement.
    { name: 'tti', use: chromium, testMatch: '**/tti.spec.ts', dependencies: ['chromium'] },
  ],
  webServer: {
    command: `npx vite build --mode e2e --outDir dist-e2e && npx vite preview --outDir dist-e2e --port ${PORT} --strictPort`,
    url: `http://localhost:${PORT}`,
    reuseExistingServer: false,
  },
});
