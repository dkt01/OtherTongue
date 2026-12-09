import { defaultClientConditions } from 'vite';
import { defineConfig } from 'vitest/config';
import { svelte } from '@sveltejs/vite-plugin-svelte';
import { VitePWA } from 'vite-plugin-pwa';

export default defineConfig({
  plugins: [
    svelte(),
    VitePWA({
      // Until the app has an update prompt, update silently on next load.
      registerType: 'autoUpdate',
      includeAssets: ['icon.svg'],
      manifest: {
        name: 'Other Tongue',
        short_name: 'Other Tongue',
        description: 'Learn real-world, conversational Telugu.',
        lang: 'en',
        theme_color: '#1f2937',
        background_color: '#ffffff',
        display: 'standalone',
        start_url: '/',
        icons: [{ src: 'icon.svg', sizes: 'any', type: 'image/svg+xml', purpose: 'any maskable' }],
      },
      workbox: {
        // App shell only. Content packs in public/packs/ stay out of the precache: app code
        // fetches them and keeps them in IndexedDB (ADR-0002, "Service worker caching").
        // The font licence and notice ship with the app shell (ADR-0003, "Licences").
        globPatterns: ['**/*.{js,css,html,svg,woff2}', 'fonts/**/*.txt'],
        // Without this, a pack font would match the pattern above. scripts/check-precache.mjs
        // checks the result.
        globIgnores: ['**/node_modules/**/*', 'packs/**'],
        // These file names have a content hash. With no cache-busting, the precache can reuse the
        // browser's HTTP cache and does not download the font a second time on the first visit.
        dontCacheBustURLsMatching: /^assets\/|\.[0-9a-f]{8}\.woff2$/,
      },
    }),
  ],
  build: {
    // scripts/check-bundle-size.mjs reads the manifest to find the initial chunks.
    manifest: true,
  },
  // In tests, use Svelte's browser build so `$effect` runs. Without these conditions the effect test fails.
  resolve: process.env.VITEST ? { conditions: [...defaultClientConditions] } : undefined,
  server: {
    proxy: { '/api': 'http://127.0.0.1:8080' },
  },
  test: {
    include: ['src/**/*.test.ts', 'e2e/**/*.test.ts'],
    // Tests run in happy-dom, which provides the DOM.
    environment: 'happy-dom',
  },
});
