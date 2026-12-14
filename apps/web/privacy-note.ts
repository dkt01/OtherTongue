/**
 * The module `virtual:privacy-note`: the screen text of the Alpha 1 privacy note, read at build
 * time. So the app has no second copy of the text, and the other parts of the file, which are
 * not for learners, do not get into the bundle.
 */
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import type { Plugin } from 'vite';
import { parsePrivacyNote } from './src/lib/privacy/parse.ts';

export const NOTE_FILE = fileURLToPath(
  new URL('../../docs/legal/alpha-1-privacy-note.md', import.meta.url),
);
const ID = 'virtual:privacy-note';

export function privacyNote(): Plugin {
  return {
    name: 'ot-privacy-note',
    resolveId: (source) => (source === ID ? `\0${ID}` : undefined),
    load(id) {
      if (id !== `\0${ID}`) return undefined;
      this.addWatchFile(NOTE_FILE);
      const note = parsePrivacyNote(readFileSync(NOTE_FILE, 'utf8'));
      return `export default ${JSON.stringify(note)};`;
    },
  };
}
