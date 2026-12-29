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

// A half-finished or missing browser fails each of its tests at once. scripts/gate.mjs can hold
// the output until the command ends, so a warning alone shows only after the tests. Without
// Playwright options, the run needs all browsers, so it stops. With options, such as `--project`,
// it may not need the broken one, so it only warns.
const checkBrowsers = () =>
  spawnSync(process.execPath, [`${root}scripts/playwright-browsers.mjs`, '--check'], {
    stdio: 'inherit',
  }).status === 0;

function runTests() {
  if (!checkBrowsers() && !rest.length) {
    console.error(
      'The tests did not start. Fix or wait for each problem above. Then run this command again.',
    );
    return 1;
  }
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
  const status = run.status ?? 1;
  // Again, because the test output can be long.
  if (status) checkBrowsers();
  return status;
}

if (!print) process.exitCode = runTests();
