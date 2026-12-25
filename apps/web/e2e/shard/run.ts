// `npm run test:e2e:shard` (docs/building.md, "CI jobs"). Runs one shard of the end-to-end tests.
//
//   node e2e/shard/run.ts --shard=<current>/<total> [Playwright options...]
import { spawnSync } from 'node:child_process';
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { deal, parseShard, testLines } from './split.ts';

const web = fileURLToPath(new URL('../../', import.meta.url));
const cli = createRequire(import.meta.url).resolve('@playwright/test/cli');

const args = process.argv.slice(2);
const shard = args.find((arg) => arg.startsWith('--shard='));
const { current, total } = parseShard(shard?.slice('--shard='.length));
const rest = args.filter((arg) => arg !== shard);

const listed = spawnSync(process.execPath, [cli, 'test', ...rest, '--list', '--reporter=json'], {
  cwd: web,
  encoding: 'utf8',
  maxBuffer: 64 * 1024 * 1024,
  stdio: ['ignore', 'pipe', 'inherit'],
});
if (listed.status !== 0) {
  process.stderr.write(listed.stdout ?? '');
  process.exit(listed.status ?? 1);
}
const all = testLines(JSON.parse(listed.stdout).suites);
const lines = deal(all, current, total);
// An empty test list must not look like a shard that passed.
if (!lines.length) throw new Error(`Shard ${current}/${total} has none of ${all.length} tests.`);
console.log(`Shard ${current}/${total}: ${lines.length} of ${all.length} tests`);

const temp = mkdtempSync(join(tmpdir(), 'ot-e2e-shard-'));
const list = join(temp, 'tests.txt');
writeFileSync(list, `${lines.join('\n')}\n`);
const run = spawnSync(process.execPath, [cli, 'test', ...rest, `--test-list=${list}`], {
  cwd: web,
  stdio: 'inherit',
});
rmSync(temp, { recursive: true, force: true });
process.exitCode = run.status ?? 1;
