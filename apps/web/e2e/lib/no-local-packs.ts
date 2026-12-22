// The end-to-end build must not have content packs. The build copies public/, and an earlier
// `npm run build` or `npm run dev:web` leaves packs in public/packs. The app would then install
// that pack on each first visit, and the TTI budget would measure it. So this plugin removes
// packs/ from the build output only. A test that needs a pack serves its own. The CI end-to-end
// jobs build no packs, so a local run also matches them.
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
