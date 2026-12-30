// Tests of the repair of a half-finished browser install. No test downloads a browser.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { spawn, spawnSync } from 'node:child_process';
import {
  copyFileSync,
  existsSync,
  mkdirSync,
  mkdtempSync,
  readdirSync,
  readFileSync,
  realpathSync,
  rmSync,
  utimesSync,
  writeFileSync,
} from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

import {
  brokenBrowsers,
  browserProblems,
  canRender,
  installRunning,
  missingBrowsers,
  moveAside,
  registryDir,
  removeMoved,
} from './playwright-browsers.mjs';

// scripts/playwright-browsers.mjs: the repair of a half-finished browser install.
const BROWSERS = [
  { name: 'webkit', revision: '10' },
  { name: 'chromium-headless-shell', revision: '20' },
  { name: 'firefox', revision: '30' },
  { name: 'android', revision: '40' },
];

function registry(t) {
  const root = mkdtempSync(join(tmpdir(), 'pw-browsers-'));
  t.after(() => rmSync(root, { recursive: true, force: true, maxRetries: 10 }));
  return root;
}

function folder(root, name, { complete = false } = {}) {
  const dir = join(root, name);
  mkdirSync(dir);
  writeFileSync(join(dir, 'file.dll'), 'x');
  if (complete) writeFileSync(join(dir, 'INSTALLATION_COMPLETE'), '');
  return dir;
}

test('finds only the needed folders that have no marker', (t) => {
  const root = registry(t);
  folder(root, 'webkit-10');
  folder(root, 'chromium_headless_shell-20');
  folder(root, 'firefox-30', { complete: true });
  folder(root, 'webkit-9'); // Another version. Another checkout can use it.
  folder(root, 'android-40');

  assert.deepEqual(
    brokenBrowsers(root, BROWSERS).map((b) => b.name),
    ['webkit', 'chromium-headless-shell'],
  );
});

test('a browser that is not installed is not broken', (t) => {
  assert.deepEqual(brokenBrowsers(registry(t), BROWSERS), []);
});

test('a fresh lock means that an install runs', (t) => {
  const root = registry(t);
  assert.equal(installRunning(root), false);
  mkdirSync(join(root, '__dirlock'));
  assert.equal(installRunning(root), true);
  const old = new Date(Date.now() - 3_600_000);
  utimesSync(join(root, '__dirlock'), old, old);
  assert.equal(installRunning(root), false);
});

test('moves a folder away while a program in it runs', async (t) => {
  const root = registry(t);
  const dir = folder(root, 'webkit-10');
  const exe = join(dir, process.platform === 'win32' ? 'held.exe' : 'held');
  copyFileSync(process.execPath, exe);
  // On some systems, a copy of node stops at once, because its libraries are not next to it.
  // The assertions about the move are true in that case too.
  // The program gets `dir` as its working folder. On Windows, this prevents a rename of `dir`,
  // so the test fails if the script moves the folder and not its files.
  const child = spawn(exe, ['-e', 'setInterval(() => {}, 1000)'], { stdio: 'ignore', cwd: dir });
  mkdirSync(join(dir, 'sub'));
  writeFileSync(join(dir, 'sub', 'deep.dll'), 'x');
  const closed = new Promise((resolve) => child.once('close', resolve));
  await new Promise((resolve) => {
    child.once('spawn', resolve);
    child.once('error', resolve);
  });

  // Stop the program here, not in a later t.after hook. The hook of registry() runs first, and
  // it cannot remove `root` while the program runs.
  try {
    moveAside(root, brokenBrowsers(root, BROWSERS), 1);

    // No file stays, so a new install can write each one.
    assert.equal(existsSync(exe), false);
    assert.equal(existsSync(join(dir, 'file.dll')), false);
    assert.equal(existsSync(join(dir, 'sub', 'deep.dll')), false);
  } finally {
    child.kill();
    await closed;
  }
});

test('uses the folder that Playwright uses on each system', () => {
  assert.equal(registryDir({ PLAYWRIGHT_BROWSERS_PATH: '0' }), null);
  const from = tmpdir();
  const relative = { PLAYWRIGHT_BROWSERS_PATH: 'x', INIT_CWD: from };
  assert.equal(registryDir(relative), join(from, 'x'));
  assert.equal(registryDir({ PLAYWRIGHT_BROWSERS_PATH: 'x' }), resolve('x'));
  assert.equal(registryDir({ PLAYWRIGHT_BROWSERS_PATH: from, INIT_CWD: 'y' }), from);
  assert.equal(registryDir({ LOCALAPPDATA: 'l' }, 'win32', 'h'), join('l', 'ms-playwright'));
  assert.equal(registryDir({}, 'darwin', 'h'), join('h', 'Library', 'Caches', 'ms-playwright'));
  assert.equal(registryDir({}, 'linux', 'h'), join('h', '.cache', 'ms-playwright'));
});

test('removes each moved file that no program holds', async (t) => {
  const root = registry(t);
  const aside = folder(root, '.broken-webkit-1');
  const exe = join(aside, process.platform === 'win32' ? 'a-held.exe' : 'a-held');
  copyFileSync(process.execPath, exe);
  mkdirSync(join(aside, 'sub'));
  writeFileSync(join(aside, 'sub', 'z.dll'), 'x');
  const other = folder(root, '.broken-firefox-1');
  const child = spawn(exe, ['-e', 'setInterval(() => {}, 1000)'], { stdio: 'ignore' });
  const closed = new Promise((resolve) => child.once('close', resolve));
  await new Promise((resolve) => {
    child.once('spawn', resolve);
    child.once('error', resolve);
  });

  try {
    removeMoved(root);

    assert.equal(existsSync(join(aside, 'file.dll')), false);
    assert.equal(existsSync(join(aside, 'sub')), false);
    assert.equal(existsSync(other), false);
    // Only Windows refuses to delete the file of a program that runs.
    assert.equal(existsSync(exe), process.platform === 'win32');
  } finally {
    child.kill();
    await closed;
  }
});

test('names the test browsers that have no folder', (t) => {
  const root = registry(t);
  folder(root, 'webkit-10');
  assert.deepEqual(missingBrowsers(root, BROWSERS), ['chromium', 'firefox']);
});

const SCRIPT = fileURLToPath(new URL('./playwright-browsers.mjs', import.meta.url));
const { browsers: NEEDED } = JSON.parse(
  readFileSync(new URL('../node_modules/playwright-core/browsers.json', import.meta.url), 'utf8'),
);
const WEBKIT = `webkit-${NEEDED.find((b) => b.name === 'webkit').revision}`;

/** Run the script against `browsersPath`. The download host refuses each connection. */
function script(browsersPath, ...args) {
  return spawnSync(process.execPath, [SCRIPT, ...args], {
    env: {
      ...process.env,
      // A host with no revision override, so that the folder names do not depend on the computer.
      PLAYWRIGHT_HOST_PLATFORM_OVERRIDE: 'win64',
      PLAYWRIGHT_BROWSERS_PATH: browsersPath,
      PLAYWRIGHT_DOWNLOAD_HOST: 'http://127.0.0.1:1',
    },
    encoding: 'utf8',
    timeout: 60_000,
  });
}

function assertNothingMoved(root) {
  assert.deepEqual(readdirSync(root).sort(), ['__dirlock', WEBKIT].sort());
  assert.deepEqual(readdirSync(join(root, WEBKIT)), ['file.dll']);
}

test('--repair moves nothing while an install runs', (t) => {
  const root = registry(t);
  folder(root, WEBKIT);
  mkdirSync(join(root, '__dirlock'));

  const run = script(root, '--repair');

  assert.equal(run.status, 1);
  assert.match(run.stderr, /An install runs now/);
  assertNothingMoved(root);
});

test('without --repair, the script only reports', (t) => {
  const root = registry(t);
  folder(root, WEBKIT);
  mkdirSync(join(root, '__dirlock'));
  const old = new Date(Date.now() - 3_600_000);
  utimesSync(join(root, '__dirlock'), old, old);

  const run = script(root);

  assert.equal(run.status, 1);
  assert.match(run.stdout, /Half-finished install of webkit/);
  assert.match(run.stdout, /To repair:/);
  assertNothingMoved(root);
});

test('--repair removes old moved files when no install is half-finished', (t) => {
  const root = registry(t);
  const aside = folder(root, '.broken-webkit-1');

  const run = script(root, '--repair');

  assert.equal(run.status, 0);
  assert.equal(existsSync(aside), false);
  assert.match(run.stdout, /npx playwright install chromium firefox webkit/);
});

test('says that browsers inside node_modules are not checked', () => {
  const run = script('0');
  assert.equal(run.status, 1);
  assert.match(run.stderr, /does not check browsers inside node_modules/);
  assert.equal(run.stdout, '');
});

test('says nothing when each test browser is complete', (t) => {
  const root = registry(t);
  folder(root, 'webkit-10', { complete: true });
  folder(root, 'chromium_headless_shell-20', { complete: true });
  folder(root, 'firefox-30', { complete: true });
  assert.deepEqual(browserProblems(root, BROWSERS), []);
});

test('names each half-finished and missing test browser with its fix', (t) => {
  const root = registry(t);
  folder(root, 'webkit-10');
  folder(root, 'chromium_headless_shell-20', { complete: true });

  const problems = browserProblems(root, BROWSERS);

  assert.equal(problems.length, 2);
  assert.match(problems[0], /^Half-finished install of webkit: .* --repair$/);
  assert.match(problems[1], /^Not installed: firefox\. .* run npm ci first\. /);
  assert.match(problems[1], /Run: npx playwright install firefox$/);
});

test('adds a line when an install runs', (t) => {
  const root = registry(t);
  mkdirSync(join(root, '__dirlock'));
  assert.match(browserProblems(root, BROWSERS).at(-1), /^An install runs now/);
});

test('checks the folder of the revision override of the host', (t) => {
  const root = registry(t);
  const overrides = { mac14: '9', 'mac14-arm64': '9' };
  const browsers = [{ name: 'webkit', revision: '10', revisionOverrides: overrides }];
  const old = folder(root, 'webkit_mac14_arm64_special-9');

  assert.deepEqual(missingBrowsers(root, browsers, 'mac14'), ['webkit']);
  assert.deepEqual(missingBrowsers(root, browsers, 'mac14-arm64'), []);
  assert.deepEqual(
    brokenBrowsers(root, browsers, 'mac14-arm64').map(({ dir }) => dir),
    [old],
  );
  // macOS 15 has no override.
  assert.deepEqual(missingBrowsers(root, browsers, 'mac15-arm64'), ['webkit']);
  assert.deepEqual(brokenBrowsers(root, browsers, 'mac15-arm64'), []);
});

// The real browsers.json and the real host name of playwright-core. An update of Playwright that
// moves the host name makes this test fail.
for (const [host, webkit] of [
  ['mac14', 'webkit_mac14_special'],
  ['mac14-arm64', 'webkit_mac14_arm64_special'],
  ['mac15', 'webkit'],
  ['mac15-arm64', 'webkit'],
]) {
  test(`--check on ${host} wants the folder ${webkit}`, (t) => {
    const root = registry(t);
    for (const { name, revision } of NEEDED.filter((b) => b.name !== 'webkit')) {
      folder(root, `${name.replaceAll('-', '_')}-${revision}`, { complete: true });
    }
    const run = () =>
      spawnSync(process.execPath, [SCRIPT, '--check'], {
        env: {
          ...process.env,
          PLAYWRIGHT_BROWSERS_PATH: root,
          PLAYWRIGHT_HOST_PLATFORM_OVERRIDE: host,
        },
        encoding: 'utf8',
        timeout: 60_000,
      });
    assert.match(run().stderr, /Not installed: webkit\./);

    const { revision, revisionOverrides } = NEEDED.find((b) => b.name === 'webkit');
    folder(root, `${webkit}-${revisionOverrides?.[host] ?? revision}`, { complete: true });
    const done = run();
    assert.equal(done.status, 0, done.stderr);
  });
}

test('--check prints nothing when all is well, and else exits 1', (t) => {
  const root = registry(t);
  const none = script(root, '--check');
  assert.equal(none.status, 1);
  assert.match(none.stderr, /WARN Playwright browsers: Not installed: chromium/);

  for (const { name, revision } of NEEDED) {
    folder(root, `${name.replaceAll('-', '_')}-${revision}`, { complete: true });
  }
  const all = script(root, '--check');
  assert.equal(all.status, 0, all.stderr);
  assert.equal(all.stdout + all.stderr, '');
});

/** Run the end-to-end gate with no installed browser. */
function selectedRun(t, ...options) {
  const file = fileURLToPath(new URL('../apps/web/e2e/select/run.ts', import.meta.url));
  return spawnSync(process.execPath, [file, '--base', 'HEAD', ...options], {
    env: { ...process.env, PLAYWRIGHT_BROWSERS_PATH: registry(t) },
    encoding: 'utf8',
    timeout: 60_000,
  });
}

const WARNING = /WARN Playwright browsers: Not installed/g;

// An unknown project makes Playwright fail before it starts a server or a browser.
test('with Playwright options, the end-to-end gate warns before the tests and after', (t) => {
  const run = selectedRun(t, '--project=no-such-project');

  assert.equal(run.status, 1, run.stderr);
  assert.equal(run.stderr.match(WARNING)?.length, 2);
  const playwrightAt = run.stderr.indexOf('no-such-project');
  assert.ok(playwrightAt > -1, run.stderr);
  assert.ok(run.stderr.search(WARNING) < playwrightAt, run.stderr);
  assert.ok(run.stderr.lastIndexOf('WARN Playwright') > playwrightAt, run.stderr);
});

test('without Playwright options, the end-to-end gate stops before Playwright', (t) => {
  const run = selectedRun(t);

  assert.equal(run.status, 1, run.stderr);
  assert.equal(run.stderr.match(WARNING)?.length, 1);
  assert.match(run.stderr, /The tests did not start/);
  assert.doesNotMatch(run.stdout, /Running \d+ tests?/);
});

/** A checkout with the render packages. Its Playwright needs the revisions of BROWSERS. */
function checkout(t, names) {
  return install(registry(t), names);
}

function install(dir, names = ['@playwright/test', '@axe-core/playwright', 'playwright-core']) {
  for (const name of names) {
    mkdirSync(join(dir, 'node_modules', name), { recursive: true });
    writeFileSync(join(dir, 'node_modules', name, 'package.json'), '{}');
  }
  const browsers = [...BROWSERS, { name: 'chromium', revision: '20' }];
  mkdirSync(join(dir, 'node_modules', 'playwright-core'), { recursive: true });
  writeFileSync(
    join(dir, 'node_modules', 'playwright-core', 'browsers.json'),
    JSON.stringify({ browsers }),
  );
  return dir;
}

test('a checkout can render only with each package and a complete browser', (t) => {
  const root = registry(t);
  const env = { PLAYWRIGHT_BROWSERS_PATH: root };
  const dir = checkout(t);

  folder(root, 'chromium-20', { complete: true });
  assert.equal(canRender(dir, 'chromium', env), false); // No headless shell.
  const shell = folder(root, 'chromium_headless_shell-20');
  assert.equal(canRender(dir, 'chromium', env), false); // Half-finished.
  writeFileSync(join(shell, 'INSTALLATION_COMPLETE'), '');
  assert.equal(canRender(dir, 'chromium', env), true);
  assert.equal(canRender(dir, 'firefox', env), false);

  assert.equal(canRender(checkout(t, ['@playwright/test']), 'chromium', env), false);
  const noAxe = checkout(t, ['@playwright/test', 'playwright-core']);
  assert.equal(canRender(noAxe, 'chromium', env), false);
  assert.equal(canRender(registry(t), 'chromium', env), false); // No npm ci.
});

test('--checkout prints a checkout that can render, or says what to do', (t) => {
  const root = registry(t);
  const dir = checkout(t);
  spawnSync('git', ['init', '--quiet'], { cwd: dir });
  const run = () =>
    spawnSync(process.execPath, [SCRIPT, '--checkout', 'firefox'], {
      cwd: dir,
      env: { ...process.env, PLAYWRIGHT_BROWSERS_PATH: root },
      encoding: 'utf8',
      timeout: 60_000,
    });

  const none = run();
  assert.equal(none.status, 1);
  assert.match(none.stderr, /npx playwright install firefox/);

  folder(root, 'firefox-30', { complete: true });
  const found = run();
  assert.equal(found.status, 0);
  assert.equal(realpathSync(found.stdout.trim()), realpathSync(dir));
});

test('--checkout refuses an unknown browser', () => {
  const run = spawnSync(process.execPath, [SCRIPT, '--checkout', 'chrome'], {
    encoding: 'utf8',
    timeout: 60_000,
  });
  assert.equal(run.status, 1);
  assert.match(run.stderr, /^Usage: /);
  assert.equal(run.stdout, '');
});

test('--checkout uses its own checkout first, then another checkout', (t) => {
  const root = registry(t);
  folder(root, 'firefox-30', { complete: true });
  const main = checkout(t);
  const linked = join(registry(t), 'linked');
  // A git hook sets GIT_ variables that point at this repository.
  const env = Object.fromEntries(
    Object.entries(process.env).filter(([name]) => !name.startsWith('GIT_')),
  );
  const git = (...args) => {
    const done = spawnSync('git', args, { cwd: main, env, encoding: 'utf8' });
    assert.equal(done.status, 0, done.stderr);
  };
  git('init', '--quiet');
  git('config', 'user.name', 'Test');
  git('config', 'user.email', 'test@example.invalid');
  git('config', 'commit.gpgsign', 'false');
  git('config', 'core.hooksPath', 'no-hooks');
  git('commit', '--quiet', '--allow-empty', '-m', 'start');
  git('worktree', 'add', '--quiet', '--detach', linked);

  const found = () => {
    const run = spawnSync(process.execPath, [SCRIPT, '--checkout', 'firefox'], {
      cwd: linked,
      env: { ...env, PLAYWRIGHT_BROWSERS_PATH: root },
      encoding: 'utf8',
      timeout: 60_000,
    });
    assert.equal(run.status, 0, run.stderr);
    return realpathSync.native(run.stdout.trim());
  };

  assert.equal(found(), realpathSync.native(main));
  install(linked);
  assert.equal(found(), realpathSync.native(linked));
});

test('a checkout needs the override revision that its own playwright-core names', (t) => {
  const root = registry(t);
  const env = { PLAYWRIGHT_BROWSERS_PATH: root };
  const dir = checkout(t);
  const core = join(dir, 'node_modules', 'playwright-core');
  mkdirSync(join(core, 'lib'));
  writeFileSync(join(core, 'lib', 'coreBundle.js'), "exports.utils = { hostPlatform: 'mac14' };");
  const browsers = [{ name: 'webkit', revision: '10', revisionOverrides: { mac14: '9' } }];
  writeFileSync(join(core, 'browsers.json'), JSON.stringify({ browsers }));

  folder(root, 'webkit-10', { complete: true });
  assert.equal(canRender(dir, 'webkit', env), false);
  folder(root, 'webkit_mac14_special-9', { complete: true });
  assert.equal(canRender(dir, 'webkit', env), true);
});
