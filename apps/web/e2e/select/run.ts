// `npm run test:e2e:select` (docs/building.md, "Selected end-to-end tests"). Finds the changed
// files, prints the selection and runs it.
//
//   node e2e/select/run.ts [--base <ref>] [--print] [Playwright options...]
import { execFileSync, spawnSync } from 'node:child_process';
import { readdirSync } from 'node:fs';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';
import { parseArgs } from './args.ts';
import { select } from './select.ts';

const web = fileURLToPath(new URL('../../', import.meta.url));
const root = fileURLToPath(new URL('../../../../', import.meta.url));

const git = (...args: string[]) =>
  execFileSync('git', args, { cwd: root, encoding: 'utf8', maxBuffer: 64 * 1024 * 1024 });
const paths = (...args: string[]) =>
  git(...args)
    .split('\0')
    .filter(Boolean);

/** A wrong call gets a message, not a stack trace. */
function orFail<T>(run: () => T, message?: string): T {
  try {
    return run();
  } catch (error) {
    console.error(message ?? (error as Error).message);
    process.exit(1);
  }
}

const { base, print, rest } = orFail(() => parseArgs(process.argv.slice(2)));
const from = orFail(
  () => git('merge-base', base, 'HEAD').trim(),
  `No common commit of "${base}" and HEAD. The base ref must exist locally (git fetch origin).`,
);
// The work tree against the point where the branch left the base: commits, edits and new files.
const files = [
  ...paths('diff', '--no-renames', '--name-only', '-z', from),
  ...paths('ls-files', '--others', '--exclude-standard', '-z'),
];
const specs = readdirSync(new URL('../', import.meta.url)).filter((f) => f.endsWith('.spec.ts'));
const selection = select([...new Set(files)].sort(), specs);

const list = (names: string[]) => names.join(', ') || 'none';
console.log(`Changes since ${base} (${from.slice(0, 8)}): ${files.length} files`);
for (const reason of selection.reasons) console.log(`  ${reason}`);
console.log(`Smoke (Chromium, Firefox, WebKit): ${list(selection.smoke)}`);
console.log(`Chromium: ${list(selection.chromium)}`);
console.log(`Timing: ${list(selection.timing)}`);

if (!print) {
  // A half-finished or missing browser fails each of its tests at once, so name it. This is a
  // warning only: the selection or `--project` may not need that browser.
  const checkBrowsers = () =>
    spawnSync(process.execPath, [`${root}scripts/playwright-browsers.mjs`, '--check'], {
      stdio: 'inherit',
    });
  checkBrowsers();
  const cli = createRequire(import.meta.url).resolve('@playwright/test/cli');
  const run = spawnSync(
    process.execPath,
    [cli, 'test', '-c', 'playwright.select.config.ts', ...rest],
    {
      cwd: web,
      stdio: 'inherit',
      env: { ...process.env, OT_E2E_SELECT: JSON.stringify(selection) },
    },
  );
  process.exitCode = run.status ?? 1;
  // Again, because the test output can be long.
  if (process.exitCode) checkBrowsers();
}
