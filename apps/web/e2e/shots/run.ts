// `npm run screenshots` (docs/building.md, "PR screenshots"). Reads the arguments, runs the
// capture in Playwright, then writes the markdown for the Review Packet.
import { spawnSync } from 'node:child_process';
import { writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { attachOptions, packetMarkdown, parseShotArgs, shotsDir, USAGE } from '../lib/shots.ts';

const web = fileURLToPath(new URL('../../', import.meta.url));
const root = join(web, '../../');

let plan;
try {
  plan = parseShotArgs(process.argv.slice(2));
} catch (error) {
  console.error((error as Error).message);
  console.error(USAGE);
  process.exit(2);
}
const { bead, routes } = plan;
const dir = join(root, shotsDir(bead));

const cli = createRequire(import.meta.url).resolve('@playwright/test/cli');
const run = spawnSync(process.execPath, [cli, 'test', '--config', 'screenshots.config.ts'], {
  cwd: web,
  stdio: 'inherit',
  env: { ...process.env, OT_SHOTS_DIR: dir, OT_SHOTS_ROUTES: JSON.stringify(routes) },
});
if (run.status !== 0) process.exit(run.status ?? 1);

const snippet = `${shotsDir(bead)}/packet-screenshots.md`;
writeFileSync(join(root, snippet), packetMarkdown(bead, routes));
console.log(`
Wrote ${snippet}. Open each image and look at it: an upload is public and cannot be undone.
Put the tables in the Screenshots section of the PR body. Then, from the repository root:

gh pr edit <n> --body-file <body.md> ${attachOptions(bead, routes)}
`);
