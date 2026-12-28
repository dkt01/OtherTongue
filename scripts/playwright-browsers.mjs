// Find and repair a half-finished Playwright browser install.
// Run: node scripts/playwright-browsers.mjs [--repair]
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
  rmSync,
  statSync,
} from 'node:fs';
import { createRequire } from 'node:module';
import { homedir } from 'node:os';
import { dirname, join, relative } from 'node:path';
import { pathToFileURL } from 'node:url';

const NAMES = ['chromium', 'chromium-headless-shell', 'firefox', 'webkit', 'ffmpeg', 'winldd'];
const MOVED = '.broken-'; // Playwright ignores a name with this prefix.

/** A running install renews its lock folder every few seconds. An older lock is dead. */
const LOCK_FRESH_MS = 60_000;

/** The shared browser folder, or null if the browsers are inside node_modules. */
export function registryDir(env = process.env, platform = process.platform, home = homedir()) {
  const set = env.PLAYWRIGHT_BROWSERS_PATH;
  if (set === '0') return null;
  if (set) return set;
  if (platform === 'win32') {
    return join(env.LOCALAPPDATA ?? join(home, 'AppData', 'Local'), 'ms-playwright');
  }
  if (platform === 'darwin') return join(home, 'Library', 'Caches', 'ms-playwright');
  return join(env.XDG_CACHE_HOME ?? join(home, '.cache'), 'ms-playwright');
}

/**
 * The browsers of this Playwright version that have a folder without the marker file.
 * Playwright writes the marker last. A browser with no folder is not in the list.
 */
export function brokenBrowsers(root, browsers) {
  return browsers
    .filter(({ name }) => NAMES.includes(name))
    .map(({ name, revision }) => ({
      name,
      dir: join(root, `${name.replaceAll('-', '_')}-${revision}`),
    }))
    .filter(({ dir }) => existsSync(dir) && !existsSync(join(dir, 'INSTALLATION_COMPLETE')));
}

export function installRunning(root, now = Date.now()) {
  try {
    return now - statSync(join(root, '__dirlock')).mtimeMs < LOCK_FRESH_MS;
  } catch {
    return false;
  }
}

/**
 * Move each file of each broken folder away, then delete what no process holds open.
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
  for (const entry of readdirSync(root).filter((e) => e.startsWith(MOVED))) {
    try {
      rmSync(join(root, entry), { recursive: true, force: true });
    } catch {
      // A process holds a file. A later repair removes it.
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

function main(repair) {
  const core = playwright();
  if (!core) {
    console.error('playwright-core is not installed. Run npm ci first.');
    return 1;
  }
  const root = registryDir();
  const broken = root ? brokenBrowsers(root, core.browsers) : [];
  if (!broken.length) {
    console.log('No half-finished browser install.');
    return 0;
  }
  for (const { name, dir } of broken) console.log(`Half-finished install of ${name}: ${dir}`);
  if (installRunning(root)) {
    console.error(
      'An install runs now, or one stopped less than a minute ago. Wait, then run this again.',
    );
    return 1;
  }
  if (!repair) {
    console.log('To repair: node scripts/playwright-browsers.mjs --repair');
    return 1;
  }
  try {
    moveAside(root, broken);
  } catch (error) {
    console.error(`Cannot move a file (${error.code}): ${error.path}. Run this again.`);
    return 1;
  }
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
  process.exit(main(process.argv.includes('--repair')));
}
