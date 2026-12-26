// `npm run test:e2e:stack`: the tests against the Caddy image (e2e/stack/). The script
// scripts/stack-e2e.mjs starts the container and gives its address (docs/building.md). This file
// starts no server, and the app is the production build: it has no test hook and no signed-in user.
import { defineConfig, devices } from '@playwright/test';
import { testTimeouts } from './e2e/lib/timeouts';

const baseURL = process.env.OT_STACK_URL;
if (!baseURL) throw new Error('Run `npm run test:e2e:stack`: it starts Caddy and sets the URL.');

export default defineConfig({
  testDir: './e2e/stack',
  forbidOnly: !!process.env.CI,
  reporter: 'list',
  ...testTimeouts,
  // Reduced motion, as in playwright.config.ts: no test reads a part while it moves.
  use: { baseURL, reducedMotion: 'reduce' },
  projects: [{ name: 'stack', use: { ...devices['Desktop Chrome'] } }],
});
