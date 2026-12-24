import { fileURLToPath } from 'node:url';
import { defaultClientConditions } from 'vite';
import { defineConfig } from 'vitest/config';
import { svelte } from '@sveltejs/vite-plugin-svelte';
import { VitePWA } from 'vite-plugin-pwa';
import { buildNumber } from './build-number.ts';
import { noLocalPacks } from './e2e/lib/no-local-packs.ts';
import { privacyNote } from './privacy-note.ts';
import { workboxOptions } from './src/lib/pwa/workbox';

export default defineConfig(({ mode }) => ({
  plugins: [
    svelte(),
    privacyNote(),
    noLocalPacks(),
    VitePWA({
      // A new version waits until the user taps "Reload" (ADR-0002). The app registers the
      // service worker itself: src/lib/pwa/update.svelte.ts.
      registerType: 'prompt',
      injectRegister: false,
      includeAssets: ['icon.svg', 'apple-touch-icon.png'],
      manifest: {
        name: 'Other Tongue',
        short_name: 'Other Tongue',
        description: 'Learn real-world, conversational Telugu.',
        lang: 'en',
        // The page color of the light theme: `--s-color-bg` in src/tokens/skin-te.css.
        theme_color: '#fff8fa',
        background_color: '#fff8fa',
        display: 'standalone',
        start_url: '/',
        // iOS ignores SVG icons, and one icon with purpose 'any maskable' is discouraged.
        // The maskable icon is a separate file with a safe zone. scripts/make-pwa-icons.mjs makes the PNG files.
        icons: [
          { src: 'icon-192.png', sizes: '192x192', type: 'image/png', purpose: 'any' },
          { src: 'icon-512.png', sizes: '512x512', type: 'image/png', purpose: 'any' },
          {
            src: 'icon-maskable-512.png',
            sizes: '512x512',
            type: 'image/png',
            purpose: 'maskable',
          },
          { src: 'icon.svg', sizes: 'any', type: 'image/svg+xml', purpose: 'any' },
        ],
      },
      // Precache, navigation fallback and runtime rules. scripts/check-precache.mjs and
      // scripts/check-bundle-size.mjs check the built sw.js.
      workbox: workboxOptions,
    }),
  ],
  // The API client sends it as OT-App-Build (packages/api-client/src/runtime-config.ts). The
  // dev server and the tests need it too. It fails in a shallow clone.
  define: {
    // "true" for a manual run with VITE_PLAYGROUND=true, and for the e2e build (keyboard spec
    // section 12.3). A fixed value lets the production build drop the playground.
    'import.meta.env.VITE_PLAYGROUND': JSON.stringify(
      process.env.VITE_PLAYGROUND === 'true' || mode === 'e2e' ? 'true' : '',
    ),
    __APP_BUILD__: JSON.stringify(buildNumber(fileURLToPath(new URL('.', import.meta.url)))),
  },
  build: {
    // scripts/check-bundle-size.mjs reads the manifest to find the initial chunks.
    manifest: true,
    rolldownOptions: {
      output: {
        // The JS and the CSS of the /review route, and no other file, get the name
        // `review-<hash>`. The size budget and the precache exclusion find them by this name.
        chunkFileNames: ({ facadeModuleId }) =>
          facadeModuleId?.replaceAll('\\', '/').endsWith('/src/lib/review/ReviewPage.svelte')
            ? 'assets/review-[hash].js'
            : 'assets/[name]-[hash].js',
        // The style file of that chunk arrives here as `ReviewPage.css`, the name of the
        // component and not of the chunk. This rule gives it the name `review-<hash>.css`.
        assetFileNames: ({ names }) =>
          names.includes('ReviewPage.css')
            ? 'assets/review-[hash][extname]'
            : 'assets/[name]-[hash][extname]',
      },
    },
  },
  // In tests, use Svelte's browser build so `$effect` runs. Without these conditions the effect test fails.
  resolve: process.env.VITEST ? { conditions: [...defaultClientConditions] } : undefined,
  // `vite preview` also uses this proxy. OT_API_URL points it at another API (the e2e tests do).
  server: {
    proxy: { '/api': process.env.OT_API_URL ?? 'http://127.0.0.1:8080' },
  },
  test: {
    include: [
      'src/**/*.test.ts',
      'e2e/**/*.test.ts',
      'screenreader/**/*.test.ts',
      'voice-check/*.test.ts',
    ],
    // Tests run in happy-dom, which provides the DOM.
    environment: 'happy-dom',
  },
}));
