// Find and repair a half-finished Playwright browser install.
// Run: node scripts/playwright-browsers.mjs [--repair]
// Check before a test run. It prints nothing when all is well:
//      node scripts/playwright-browsers.mjs --check
// Find a checkout whose packages can start an installed browser, for a render script:
//      node scripts/playwright-browsers.mjs --checkout [chromium|firefox|webkit]
//
// A WebKit process can stay alive after its test run is killed. It holds files open in the
// shared browser folder. A later `playwright install` then removes only some of the files and
// stops with EEXIST. Windows can rename an open file, but not always the folder that holds it.
// So the repair moves each file away and installs again. It stops no process.
import { spawnSync } from 'node:child_process';
import {
  existsSync,
  mkdirSync,
  readdirSync,
  readFileSync,
  realpathSync,
  renameSync,
  rmdirSync,
  statSync,
  unlinkSync,
} from 'node:fs';
import { createRequire } from 'node:module';
import { homedir } from 'node:os';
import { dirname, isAbsolute, join, relative, resolve } from 'node:path';
import { pathToFileURL } from 'node:url';

const NAMES = ['chromium', 'chromium-headless-shell', 'firefox', 'webkit', 'ffmpeg', 'winldd'];
const MOVED = '.broken-'; // Playwright ignores a name with this prefix.

/** The browsers that the end-to-end tests of this repository use. */
const E2E = ['chromium', 'firefox', 'webkit'];

/** A running install renews its lock folder every few seconds. An older lock is dead. */
const LOCK_FRESH_MS = 60_000;

/** The shared browser folder, or null if the browsers are inside node_modules. */
export function registryDir(env = process.env, platform = process.platform, home = homedir()) {
  const set = env.PLAYWRIGHT_BROWSERS_PATH;
  if (set === '0') return null;
  // Playwright resolves a relative path against the folder where npm started.
  if (set) return isAbsolute(set) ? set : resolve(env.INIT_CWD || process.cwd(), set);
  if (platform === 'win32') {
    return join(env.LOCALAPPDATA ?? join(home, 'AppData', 'Local'), 'ms-playwright');
  }
  if (platform === 'darwin') return join(home, 'Library', 'Caches', 'ms-playwright');
  return join(env.XDG_CACHE_HOME ?? join(home, '.cache'), 'ms-playwright');
}

/**
 * The host name that the playwright-core in `dir` uses in `revisionOverrides`, such as
 * `mac14-arm64`, or null if the package cannot load.
 */
function hostPlatform(dir) {
  try {
    const require = createRequire(import.meta.url);
    return require(join(dir, 'lib', 'coreBundle.js')).utils.hostPlatform;
  } catch {
    return null;
  }
}

/**
 * The folder of each browser, as Playwright names it. A host in `revisionOverrides` of
 * browsers.json (WebKit on macOS 14) has another revision and another folder name.
 * Without `host`, the playwright-core in `core` names the host of this computer.
 */
function folders(root, browsers, host, core = playwright()?.dir) {
  return browsers
    .filter(({ name }) => NAMES.includes(name))
    .map(({ name, revision, revisionOverrides }) => {
      const key = revisionOverrides && (host ?? hostPlatform(core));
      const override = revisionOverrides?.[key];
      const prefix = override ? `${name}_${key}_special` : name;
      return {
        name,
        dir: join(root, `${prefix.replaceAll('-', '_')}-${override ?? revision}`),
      };
    });
}

/**
 * The browsers of this Playwright version that have a folder without the marker file.
 * Playwright writes the marker last. A browser with no folder is not in the list.
 */
export function brokenBrowsers(root, browsers, host) {
  return folders(root, browsers, host).filter(
    ({ dir }) => existsSync(dir) && !existsSync(join(dir, 'INSTALLATION_COMPLETE')),
  );
}

/** The names to give to `playwright install` for the test browsers that have no folder. */
export function missingBrowsers(root, browsers, host) {
  const names = folders(root, browsers, host)
    .filter(({ dir }) => !existsSync(dir))
    .map(({ name }) => name.replace('-headless-shell', ''));
  return [...new Set(names)].filter((name) => E2E.includes(name));
}

export function installRunning(root, now = Date.now()) {
  try {
    return now - statSync(join(root, '__dirlock')).mtimeMs < LOCK_FRESH_MS;
  } catch {
    return false;
  }
}

const BUSY =
  'An install runs now, or one stopped less than a minute ago. Wait. Then run this again.';
const REPAIR = 'To repair: node scripts/playwright-browsers.mjs --repair';
const halfFinished = ({ name, dir }) => `Half-finished install of ${name}: ${dir}`;

/** `missing` is the list of names that `missingBrowsers` gives. */
function notInstalled(missing) {
  const names = missing.join(' ');
  return (
    `Not installed: ${names}. If you updated this checkout, run npm ci first. ` +
    'Then set the environment variable PLAYWRIGHT_SKIP_BROWSER_GC to 1. ' +
    `Run: npx playwright install ${names}`
  );
}

/** One line for each problem that stops a test browser, with the command that fixes it. */
export function browserProblems(root, browsers, now = Date.now(), host) {
  const problems = brokenBrowsers(root, browsers, host).map(
    (broken) => `${halfFinished(broken)}. ${REPAIR}`,
  );
  const missing = missingBrowsers(root, browsers, host);
  if (missing.length) problems.push(notInstalled(missing));
  if (problems.length && installRunning(root, now)) problems.push(BUSY);
  return problems;
}

/** The problems of this checkout. Without `npm ci`, or with browsers in node_modules, no check. */
export function currentProblems() {
  const core = playwright();
  const root = registryDir();
  return core && root ? browserProblems(root, core.browsers) : [];
}

/**
 * Move each file of each broken folder away.
 * The empty folders stay. The install removes them or writes into them.
 */
export function moveAside(root, broken, now = Date.now()) {
  for (const { name, dir } of broken) {
    const aside = join(root, `${MOVED}${name}-${now}`);
    for (const entry of readdirSync(dir, { recursive: true, withFileTypes: true })) {
      if (entry.isDirectory()) continue;
      const file = join(entry.parentPath, entry.name);
      const target = join(aside, relative(dir, file));
      mkdirSync(dirname(target), { recursive: true });
      renameSync(file, target);
    }
  }
}

function removeWhatIsFree(path, isDirectory) {
  try {
    if (isDirectory) {
      for (const entry of readdirSync(path, { withFileTypes: true })) {
        removeWhatIsFree(join(path, entry.name), entry.isDirectory());
      }
      rmdirSync(path);
    } else {
      unlinkSync(path);
    }
  } catch {
    // A process holds a file. It and its folders stay for a later repair.
  }
}

/** Delete the files that `moveAside` moved, one by one, so that only held files stay. */
export function removeMoved(root) {
  if (!existsSync(root)) return;
  for (const entry of readdirSync(root, { withFileTypes: true })) {
    if (entry.name.startsWith(MOVED)) {
      removeWhatIsFree(join(root, entry.name), entry.isDirectory());
    }
  }
}

/** The folder of playwright-core and the browsers that it needs, or null without `npm ci`. */
export function playwright() {
  try {
    const require = createRequire(import.meta.url);
    const dir = dirname(require.resolve('playwright-core/package.json'));
    const { browsers } = JSON.parse(readFileSync(join(dir, 'browsers.json'), 'utf8'));
    return { dir, browsers };
  } catch {
    return null;
  }
}

/** The packages that a render script loads (.claude/agents/accessibility.md). */
const RENDER_PACKAGES = ['@playwright/test', '@axe-core/playwright', 'playwright-core'];

/** True if the packages of `checkout` are installed and their `engine` is on the computer. */
export function canRender(checkout, engine = 'chromium', env = process.env) {
  const modules = join(checkout, 'node_modules');
  if (!RENDER_PACKAGES.every((name) => existsSync(join(modules, name, 'package.json')))) {
    return false;
  }
  let browsers;
  try {
    const file = join(modules, 'playwright-core', 'browsers.json');
    ({ browsers } = JSON.parse(readFileSync(file, 'utf8')));
  } catch {
    return false;
  }
  const root = registryDir(env) ?? join(modules, 'playwright-core', '.local-browsers');
  // A headless launch of Chromium uses the headless shell. A normal install gives both builds,
  // and the render scripts and the end-to-end setup expect both. So one build alone is refused.
  const names = engine === 'chromium' ? ['chromium', 'chromium-headless-shell'] : [engine];
  const needed = folders(
    root,
    browsers.filter(({ name }) => names.includes(name)),
    undefined,
    join(modules, 'playwright-core'),
  );
  return (
    needed.length === names.length &&
    needed.every(({ dir }) => existsSync(join(dir, 'INSTALLATION_COMPLETE')))
  );
}

/** The checkouts of this repository, with the one that holds the current folder first. */
function checkouts(cwd = process.cwd()) {
  const git = (...args) => spawnSync('git', args, { cwd, encoding: 'utf8' }).stdout ?? '';
  const own = git('rev-parse', '--show-toplevel').trim();
  const all = git('worktree', 'list', '--porcelain')
    .split('\n')
    .filter((line) => line.startsWith('worktree '))
    .map((line) => line.slice('worktree '.length).trim());
  return [...new Set([own, ...all])].filter(Boolean);
}

function findCheckout(engine) {
  if (!['chromium', 'firefox', 'webkit'].includes(engine)) {
    console.error(
      'Usage: node scripts/playwright-browsers.mjs --checkout [chromium|firefox|webkit]',
    );
    return 1;
  }
  const found = checkouts().find((checkout) => canRender(checkout, engine));
  if (found) {
    console.log(found);
    return 0;
  }
  console.error(
    `No checkout has both the packages and an installed ${engine} browser. ` +
      'In a checkout that you made, run npm ci. Then set PLAYWRIGHT_SKIP_BROWSER_GC=1. ' +
      `Run: npx playwright install ${engine}`,
  );
  return 1;
}

/** The exit code is 1 when a line shows. */
function check() {
  const problems = currentProblems();
  for (const problem of problems) console.error(`WARN Playwright browsers: ${problem}`);
  return problems.length ? 1 : 0;
}

function main(repair) {
  const core = playwright();
  if (!core) {
    console.error('playwright-core is not installed. Run npm ci first.');
    return 1;
  }
  const root = registryDir();
  if (!root) {
    console.error(
      'PLAYWRIGHT_BROWSERS_PATH is 0. This script does not check browsers inside node_modules.',
    );
    return 1;
  }
  const broken = brokenBrowsers(root, core.browsers);
  const busy = installRunning(root);
  if (!broken.length) {
    if (repair && !busy) removeMoved(root);
    console.log('No half-finished browser install.');
    const missing = missingBrowsers(root, core.browsers);
    if (missing.length) console.log(notInstalled(missing));
    return 0;
  }
  for (const entry of broken) console.log(halfFinished(entry));
  if (busy) {
    console.error(BUSY);
    return 1;
  }
  if (!repair) {
    console.log(REPAIR);
    return 1;
  }
  try {
    moveAside(root, broken);
  } catch (error) {
    console.error(`Cannot move a file (${error.code}): ${error.path}. Run this again.`);
    return 1;
  }
  removeMoved(root);
  const names = broken.map(({ name }) => name);
  // Skip the removal of other browser versions: other checkouts can use them.
  const run = spawnSync(process.execPath, [join(core.dir, 'cli.js'), 'install', ...names], {
    stdio: 'inherit',
    env: { ...process.env, PLAYWRIGHT_SKIP_BROWSER_GC: '1' },
  });
  return run.status ?? 1;
}

// import.meta.url has no symbolic links, so remove them from argv[1] too.
if (process.argv[1] && import.meta.url === pathToFileURL(realpathSync(process.argv[1])).href) {
  const at = process.argv.indexOf('--checkout');
  if (process.argv.includes('--check')) process.exit(check());
  process.exit(
    at === -1
      ? main(process.argv.includes('--repair'))
      : findCheckout(process.argv[at + 1] ?? 'chromium'),
  );
}
