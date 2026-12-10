// Build of the device voice check page (README.md in this folder). It is not part of the app
// build. Relative paths, because GitHub Pages serves it from a sub-folder.
import { fileURLToPath } from 'node:url';
import { defineConfig } from 'vite';

export default defineConfig({
  root: fileURLToPath(new URL('.', import.meta.url)),
  base: './',
  build: {
    // The polyfill calls fetch. The page makes no request of its own.
    modulePreload: { polyfill: false },
    // Fixed names: public/sw.js lists the files that it saves.
    rolldownOptions: {
      output: { entryFileNames: 'main.js', assetFileNames: 'style[extname]' },
    },
  },
});
