// `npm run screenshots` only. `npm run test:e2e` does not use this file. It has the same app build
// and API stub as the end-to-end tests.
import { defineConfig, devices } from '@playwright/test';
import e2e from './playwright.config';

export default defineConfig({
  ...e2e,
  testDir: './e2e/shots',
  testMatch: '*.shots.ts',
  // The screenshots are of the app, so the voice check page does not start.
  webServer: [e2e.webServer ?? []].flat().filter(({ command }) => !command.includes('voice-check')),
  projects: [{ name: 'screenshots', use: { ...devices['Desktop Chrome'] } }],
});
