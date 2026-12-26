/**
 * Prints a pack that has the list `festivals`, as JSON: `{ manifest, pack, assets }`. The manifest
 * and the pack are the texts of their files. The test of `apps/web` that runs the installer of the
 * last release reads it (`apps/web/src/lib/packs/last-release.test.ts`).
 *
 * Run: node packages/content-tools/test/festival-pack-fixture.ts
 */
import { buildPack } from '../src/pack/build.ts';
import { validateContent } from '../src/validate.ts';
import { festivalTree, TODAY } from './festival-helpers.ts';
import { lines, schemaDir, writeTree } from './helpers.ts';

const { corpus, errors } = validateContent({
  root: writeTree(festivalTree()),
  schemaDir,
  today: TODAY,
});
if (errors.length > 0) throw new Error(`The fixture has errors:\n${lines(errors).join('\n')}`);
// Alpha mode: the fixture has audio quizzes and no clip, and the list is the same in both modes.
const built = buildPack({ corpus, language: 'te', version: 1, mode: 'alpha' });
if ((built.pack.festivals ?? []).length === 0) throw new Error('The fixture pack has no festival.');

console.log(
  JSON.stringify({
    manifest: built.manifestBytes.toString('utf8'),
    pack: built.packBytes.toString('utf8'),
    assets: built.assets.map(({ path, bytes }) => ({
      path,
      base64: Buffer.from(bytes).toString('base64'),
    })),
  }),
);
