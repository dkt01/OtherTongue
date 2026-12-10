// `npm run screenshots` only. `npm run test:e2e` does not use this file. It has the same build,
// servers and API stub as the end-to-end tests.
import { defineConfig, devices } from '@playwright/test';
import e2e from './playwright.config';

export default defineConfig({
  ...e2e,
  testDir: './e2e/shots',
  testMatch: '*.shots.ts',
  projects: [{ name: 'screenshots', use: { ...devices['Desktop Chrome'] } }],
});
