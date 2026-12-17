import assert from 'node:assert/strict';
import { cpSync, mkdirSync, readFileSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { spawnSync } from 'node:child_process';
import { randomBytes } from 'node:crypto';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';

const script = fileURLToPath(new URL('./check-bundle-size.mjs', import.meta.url));
const fontRecord = fileURLToPath(new URL('./fonts/noto-sans-telugu.source.json', import.meta.url));

const PANEL = 'src/lib/keyboard/KeyboardPanel.svelte';
const LAYOUT = '../../packages/lang-te/src/keyboard.ts';

// Random bytes do not compress, so the gzip size is close to the byte count.
const bytes = (kib) => randomBytes(Math.round(kib * 1024));

// A small build that passes. `options` change one thing to make a case fail.
function build({ panelJs = 4, layoutJs = 2, panelCss = 1, precache = true } = {}) {
  const root = mkdtempSync(join(tmpdir(), 'ot-bundle-'));
  const dist = join(root, 'apps', 'web', 'dist');
  mkdirSync(join(dist, '.vite'), { recursive: true });
  mkdirSync(join(dist, 'assets'));
  mkdirSync(join(root, 'scripts', 'fonts'), { recursive: true });
  cpSync(fontRecord, join(root, 'scripts', 'fonts', 'noto-sans-telugu.source.json'));
  const files = {
    'assets/index.js': '1',
    'assets/index.css': '1',
    'assets/KeyboardPanel.js': bytes(panelJs),
    'assets/KeyboardPanel.css': bytes(panelCss),
    'assets/keyboard.js': bytes(layoutJs),
    'assets/engine.js': '1',
    'assets/screen.js': '1',
    'assets/review-abc.js': '1',
    'assets/review-abc.css': '1',
  };
  for (const [name, text] of Object.entries(files)) writeFileSync(join(dist, name), text);
  const manifest = {
    'index.html': {
      file: 'assets/index.js',
      isEntry: true,
      css: ['assets/index.css'],
      dynamicImports: [PANEL],
    },
    [PANEL]: {
      file: 'assets/KeyboardPanel.js',
      isDynamicEntry: true,
      imports: ['index.html'],
      dynamicImports: [LAYOUT],
      css: ['assets/KeyboardPanel.css'],
    },
    [LAYOUT]: { file: 'assets/keyboard.js', isDynamicEntry: true },
    'src/lib/dictionary/engine.ts': { file: 'assets/engine.js', isDynamicEntry: true },
    'src/lib/dictionary/screen.ts': { file: 'assets/screen.js', isDynamicEntry: true },
  };
  writeFileSync(join(dist, '.vite', 'manifest.json'), JSON.stringify(manifest));
  const record = JSON.parse(readFileSync(fontRecord, 'utf8'));
  const fontUrl = record.output.path.replace('apps/web/public/', '');
  const folder = fontUrl.slice(0, fontUrl.lastIndexOf('/'));
  const cached = [fontUrl, `${folder}/OFL.txt`, `${folder}/NOTICE.txt`, 'assets/index.js'].map(
    (url) => (url === fontUrl ? `{url:"${url}",revision:null}` : `{url:"${url}",revision:"1"}`),
  );
  if (precache) {
    for (const f of ['KeyboardPanel.js', 'KeyboardPanel.css', 'keyboard.js'])
      cached.push(`{url:"assets/${f}",revision:null}`);
  }
  writeFileSync(join(dist, 'sw.js'), `precacheAndRoute([${cached.join(',')}])`);
  return root;
}

function run(root) {
  const result = spawnSync('node', [script], { cwd: root, encoding: 'utf8' });
  return { status: result.status, out: result.stdout, err: result.stderr };
}

function check(options, assertions) {
  const root = build(options);
  try {
    assertions(run(root));
  } finally {
    rmSync(root, { recursive: true });
  }
}

test('a build within the keyboard budgets passes and prints the chunk sizes', () => {
  check({}, ({ status, out, err }) => {
    assert.equal(status, 0, err);
    assert.match(out, /OK {3}keyboard chunk, JS \(gzip\): [\d.]+ KiB of 10 KiB \(2 files\)/);
    assert.match(out, /OK {3}keyboard chunk, CSS \(gzip\): [\d.]+ KiB of 3 KiB \(1 files\)/);
    assert.match(out, /the keyboard chunk is in the precache/);
  });
});

test('a keyboard chunk over 10 KiB of JS fails', () => {
  // The layout module counts with the panel.
  check({ panelJs: 6, layoutJs: 6 }, ({ status, out }) => {
    assert.equal(status, 1);
    assert.match(out, /FAIL keyboard chunk, JS/);
  });
});

test('a keyboard chunk over 3 KiB of CSS fails', () => {
  check({ panelCss: 4 }, ({ status, out }) => {
    assert.equal(status, 1);
    assert.match(out, /FAIL keyboard chunk, CSS/);
  });
});

test('a keyboard chunk that is not in the precache fails', () => {
  check({ precache: false }, ({ status, err }) => {
    assert.equal(status, 1);
    assert.match(err, /keyboard chunk is not in the service worker precache/);
    assert.match(err, /KeyboardPanel\.js/);
  });
});
