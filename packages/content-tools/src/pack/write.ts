import { mkdirSync, rmSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import type { BuiltPack } from './build.ts';

/**
 * Write one built pack below `outDir`:
 *
 *   <packId>/manifest.json
 *   <packId>/<version>/pack.json   (and the files of the manifest)
 *
 * It first removes the `<packId>` folder, so that an old version does not stay in the web build.
 */
export function writePack(outDir: string, built: BuiltPack): void {
  const { packId, version } = built.manifest;
  const folder = join(outDir, packId);
  rmSync(folder, { recursive: true, force: true });
  const versionFolder = join(folder, String(version));
  mkdirSync(versionFolder, { recursive: true });
  writeFileSync(join(versionFolder, 'pack.json'), built.packBytes);
  for (const asset of built.assets) {
    const abs = join(versionFolder, asset.path);
    mkdirSync(dirname(abs), { recursive: true });
    writeFileSync(abs, asset.bytes);
  }
  writeFileSync(join(folder, 'manifest.json'), built.manifestBytes);
}
