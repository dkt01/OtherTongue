// TalkBack tests on an Android phone over ADB (docs/building.md, "Screen reader tests"). No
// browser starts on this computer. The `*.sr.ts` names keep the files out of `npm test` and of
// `npm run test:e2e`.
import { defineConfig } from '@playwright/test';
import { previewServer } from './e2e/lib/preview';
import { API_PORT, APP_PORT } from './screenreader/talkback/fixtures.ts';

// `adb reverse` connects over IPv4, and `vite preview` alone can listen on `::1` only.
const preview = previewServer(APP_PORT, `http://127.0.0.1:${API_PORT}`);

export default defineConfig({
  testDir: './screenreader/talkback',
  testMatch: '**/*.sr.ts',
  forbidOnly: !!process.env.CI,
  reporter: 'list',
  // One phone, one TalkBack.
  workers: 1,
  // Each key waits until TalkBack is quiet (screenreader/talkback/fixtures.ts).
  timeout: 300_000,
  webServer: [
    {
      command: `node screenreader/talkback/stub.mjs ${API_PORT}`,
      url: `http://127.0.0.1:${API_PORT}`,
      reuseExistingServer: false,
    },
    {
      ...preview,
      command: `${preview.command} --host 127.0.0.1`,
      url: `http://127.0.0.1:${APP_PORT}`,
    },
  ],
});
