// NVDA tests on Windows (docs/building.md, "Screen reader tests"). NVDA takes the keyboard and the
// focus of the computer: run them in CI, or leave the computer alone while they run. The `*.sr.ts`
// names keep the files out of `npm test` and of `npm run test:e2e`.
import { screenReaderConfig } from '@guidepup/playwright';
import { defineConfig, devices } from '@playwright/test';
import { ports } from './e2e/lib/ports';
import { previewServer } from './e2e/lib/preview';

const { app: PORT, api: API_PORT } = ports;

export default defineConfig({
  // One worker, and a headed browser: one NVDA reads one window.
  ...screenReaderConfig,
  testDir: './screenreader/nvda',
  testMatch: '**/*.sr.ts',
  globalSetup: './screenreader/nvda/firewall.ts',
  forbidOnly: !!process.env.CI,
  reporter: 'list',
  timeout: 180_000,
  expect: { timeout: 15_000 },
  use: { ...screenReaderConfig.use, baseURL: `http://localhost:${PORT}`, trace: 'off' },
  projects: [
    { name: 'chromium', use: { ...devices['Desktop Chrome'], headless: false, locale: 'en-US' } },
  ],
  webServer: [
    {
      command: `node e2e/lib/api-stub.mjs ${API_PORT}`,
      url: `http://127.0.0.1:${API_PORT}`,
      reuseExistingServer: false,
    },
    previewServer(PORT, `http://127.0.0.1:${API_PORT}`),
  ],
});
