/**
 * The release checks of CI (ADR-0017 section 4).
 *   release-cli.ts changed <base commit>   rule 4.8.8 and the format check of new stores files
 *   release-cli.ts weekly                  every live stores file, by the asset digests
 */
import { resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { readBase } from '../base.ts';
import { escapeControl } from '../errors.ts';
import { Report } from '../report.ts';
import { loadManifest } from './manifest.ts';
import { checkReleases } from './release-ci.ts';
import { httpApi } from './release-net.ts';

const repoRoot = resolve(fileURLToPath(import.meta.url), '../../../../../');
const usage = 'Usage: release-cli.ts changed <base commit> | weekly';

async function main(): Promise<void> {
  const [mode, ref, ...rest] = process.argv.slice(2);
  if (rest.length || !(mode === 'changed' ? ref : mode === 'weekly' && !ref))
    throw new Error(usage);
  const root = resolve(repoRoot, 'content');
  const report = new Report();
  const manifest = loadManifest(root, report);
  // A file that fails its schema is not in the manifest, so it would pass with no check.
  if (report.errors.length)
    throw new Error('content/audio is not valid. Run npm run content:validate.');
  const base = ref ? readBase(ref, root, repoRoot).audio : undefined;
  const repo = process.env.GITHUB_REPOSITORY ?? 'dkt01/OtherTongue';
  const api = httpApi(process.env.GITHUB_TOKEN);
  const errors = await checkReleases({ manifest, base, repo, api });
  for (const error of errors) console.error(escapeControl(error));
  console.log(`Checked the audio releases: ${errors.length} error(s).`);
  if (errors.length) process.exitCode = 1;
}

main().catch((error: unknown) => {
  console.error(escapeControl(error instanceof Error ? error.message : String(error)));
  process.exitCode = 2;
});
