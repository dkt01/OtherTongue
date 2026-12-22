// The end-to-end build must not have the content packs of an earlier local build. The build
// copies public/, so after `npm run build` it would serve public/packs, the app would install
// that pack on each first visit, and the TTI budget would measure it. A test that needs a pack
// serves its own. CI builds no packs, so this also makes a local run the same as CI.
import { rmSync } from 'node:fs';
import { resolve } from 'node:path';
import type { Plugin } from 'vite';

export function noLocalPacks(): Plugin {
  let packs: string;
  return {
    name: 'ot-no-local-packs',
    apply: (_, { command, mode }) => command === 'build' && mode === 'e2e',
    configResolved({ root, build }) {
      packs = resolve(root, build.outDir, 'packs');
    },
    // The build copies public/ before it writes the bundle.
    writeBundle() {
      rmSync(packs, { recursive: true, force: true });
    },
  };
}
