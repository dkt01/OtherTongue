import { defineConfig, devices } from '@playwright/test';
import { ports } from './e2e/lib/ports';
import { previewServer } from './e2e/lib/preview';
import { signedIn } from './e2e/lib/signed-in';
import { BUILD_TIMEOUT_MS, FIREFOX_TEST_TIMEOUT_MS, testTimeouts } from './e2e/lib/timeouts';
import { WEBKIT_ONLY } from './e2e/select/map';

const { app: PORT, api: API_PORT, voiceCheck: VOICE_CHECK_PORT } = ports;
const chromium = { ...devices['Desktop Chrome'] };
const webkitOnly = WEBKIT_ONLY.map((file) => `**/${file}`);
const preview = previewServer(PORT, `http://127.0.0.1:${API_PORT}`, '127.0.0.1');

// A production build in `e2e` mode (see src/main.ts), so the service worker is real.
export default defineConfig({
  testDir: './e2e',
  // `*.test.ts` files in e2e/lib/ are Vitest tests.
  testMatch: '**/*.spec.ts',
  forbidOnly: !!process.env.CI,
  // Also in CI, so that the log shows each test and each TTI time.
  reporter: 'list',
  ...testTimeouts,
  // Most tests start signed in: the app shows the sign-in page to anyone else.
  // Reduced motion: a part then only fades, so a test of the layout never reads a part while it
  // moves. motion.spec.ts turns the motion on (docs/building.md, "Motion in the tests").
  use: { baseURL: preview.url, storageState: signedIn(preview.url), reducedMotion: 'reduce' },
  projects: [
    {
      name: 'chromium',
      use: chromium,
      // e2e/api/ needs the real API (playwright.api.config.ts), e2e/stack/ the Caddy image
      // (playwright.stack.config.ts).
      // The WebKit-only specs are in the `webkit` project.
      testIgnore: [
        '**/tti.spec.ts',
        '**/fold-time.spec.ts',
        '**/keyboard-timing.spec.ts',
        ...webkitOnly,
        '**/e2e/api/**',
        '**/e2e/stack/**',
      ],
    },
    // The focus rules of the home screen, of the account screens, of the dictionary, of /review and of
    // the privacy note, the links to and from /review, the color choice of Settings, the on-screen
    // keyboard, the layout of the lesson player and of a typed answer step, the helper for pinned
    // parts, the layout groups of the word path, the places, and the smoke set, also run in Firefox.
    {
      name: 'firefox',
      timeout: FIREFOX_TEST_TIMEOUT_MS,
      use: {
        ...devices['Desktop Firefox'],
        // With `-silent`, Firefox can open its first window before SessionStore watches it. Then
        // `context.close()` fails with `_maybeDontRestoreTabs` (microsoft/playwright#43413, bead
        // OtherTongue-gbae). Without it, each launch waits for Firefox to finish its startup.
        launchOptions: { ignoreDefaultArgs: ['-silent'] },
      },
      testMatch: [
        '**/path-focus.spec.ts',
        '**/e2e/auth.spec.ts',
        '**/e2e/recovery.spec.ts',
        '**/e2e/email.spec.ts',
        '**/new-codes.spec.ts',
        '**/theme.spec.ts',
        '**/e2e/review.spec.ts',
        '**/review-links.spec.ts',
        '**/e2e/privacy.spec.ts',
        '**/keyboard.spec.ts',
        '**/keyboard-a11y.spec.ts',
        '**/lesson-layout.spec.ts',
        '**/typed-step-layout.spec.ts',
        '**/e2e/dictionary.spec.ts',
        '**/pack-signature.spec.ts',
        '**/pinned-parts.spec.ts',
        '**/word-path.spec.ts',
        '**/places.spec.ts',
        // Only the tests with the mark @firefox: the keys and Escape in the popup "What's new".
        '**/e2e/whats-new.spec.ts',
        // Only the tests with the mark @firefox: the keys of the group "Motivation" of Settings.
        '**/e2e/practice-days.spec.ts',
        '**/smoke.spec.ts',
      ],
    },
    // The signature check of the content packs, the helper for pinned parts (its scroll and focus
    // rules), the places and the smoke set run on all three engines. So do the layout groups of the
    // word path: the spec skips its other tests outside Chromium.
    {
      name: 'webkit',
      use: { ...devices['Desktop Safari'] },
      testMatch: [
        ...webkitOnly,
        '**/pack-signature.spec.ts',
        '**/pinned-parts.spec.ts',
        '**/word-path.spec.ts',
        '**/places.spec.ts',
        '**/smoke.spec.ts',
      ],
    },
    // The groups of the keyboard spec (section 12.3) that its table gives to WebKit.
    {
      name: 'webkit-keyboard',
      use: { ...devices['Desktop Safari'] },
      testMatch: ['**/keyboard.spec.ts', '**/keyboard-a11y.spec.ts'],
      grep: /12\.3 group (1|2|3|4|8|14|15)\b/,
    },
    // After the other tests, so that they do not take CPU time from the measurement.
    {
      name: 'fold-time',
      use: chromium,
      testMatch: '**/fold-time.spec.ts',
      dependencies: ['chromium', 'firefox', 'webkit', 'webkit-keyboard'],
    },
    {
      name: 'tti',
      use: chromium,
      testMatch: '**/tti.spec.ts',
      dependencies: ['chromium', 'firefox', 'webkit', 'webkit-keyboard', 'fold-time'],
    },
    // The timings of the keyboard spec (section 9). Last, so that nothing runs beside it.
    {
      name: 'keyboard-timing',
      use: chromium,
      testMatch: '**/keyboard-timing.spec.ts',
      dependencies: ['chromium', 'firefox', 'webkit', 'webkit-keyboard', 'fold-time', 'tti'],
    },
  ],
  webServer: [
    {
      command: `node e2e/lib/api-stub.mjs ${API_PORT}`,
      // The stub answers every path.
      url: `http://127.0.0.1:${API_PORT}`,
      reuseExistingServer: false,
    },
    // The preview server forwards /api to the stub, not to a real API.
    preview,
    // The device voice check page (voice-check/), a separate static site.
    {
      command: `npm run build:voice-check && npx vite preview --config voice-check/vite.config.ts --port ${VOICE_CHECK_PORT} --strictPort --bypass-lock`,
      url: `http://localhost:${VOICE_CHECK_PORT}`,
      reuseExistingServer: false,
      timeout: BUILD_TIMEOUT_MS,
    },
  ],
});
