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
        // App shell only for now. Content packs and audio get their own caches (offline ADR).
        globPatterns: ['**/*.{js,css,html,svg,woff2}'],
      },
    }),
  ],
  build: {
    // scripts/check-bundle-size.mjs reads the manifest to find the initial chunks.
    manifest: true,
  },
  // In tests, resolve Svelte's browser build so that `$effect` runs. Vite's default client
  // conditions already include `browser`, but Vitest only applies them to its server-side
  // resolution when they are set here (checked: without this line the effect test fails).
  resolve: process.env.VITEST ? { conditions: [...defaultClientConditions] } : undefined,
  server: {
    proxy: { '/api': 'http://127.0.0.1:8080' },
  },
  test: {
    include: ['src/**/*.test.ts'],
    // Tests run in happy-dom, which provides the DOM.
    environment: 'happy-dom',
  },
});
