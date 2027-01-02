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
const BODY = 'src/lib/dictionary/EntryBody.svelte';
const CLIP = 'src/lib/dictionary/ClipButton.svelte';
const SLOW = 'src/lib/dictionary/SlowSwitch.svelte';
const SCREEN = 'src/lib/dictionary/screen.ts';
const WORD_LIST = 'src/lib/dictionary/WordList.svelte';
const CULTURE = 'src/lib/culture/Culture.svelte';
const FESTIVAL_RULE = 'src/lib/festival/page.svelte.ts';
const FESTIVAL = 'src/lib/festival/chunk.ts';
const skinKey = (skin) => `src/lib/festival/skins/te/${skin}.svg?raw`;
const TOP_CHIPS = 'src/lib/practice/TopChips.svelte';
const HOME_DATA = 'src/lib/path/load.ts';
const WHATS_NEW = 'src/lib/whats-new/WhatsNewSheet.svelte';
// The runtime modules of apps/web/src/lib/practice/.
const PRACTICE_MODULES = [
  'bar-text.ts',
  'bar.svelte.ts',
  'card-text.ts',
  'card.svelte.ts',
  'counts.ts',
  'DayFlower.svelte',
  'DayNote.svelte',
  'end.ts',
  'GoalRing.svelte',
  'MarigoldFlower.svelte',
  'SmallFlower.svelte',
  'store.svelte.ts',
  'streak-motion.svelte.ts',
  'streak.ts',
  'StreakNumber.svelte',
  'texts.ts',
  'TodayCard.svelte',
  'TopChips.svelte',
  'view.ts',
];

// Random bytes do not compress, so the gzip size is close to the byte count.
const bytes = (kib) => randomBytes(Math.round(kib * 1024));

// A small build that passes. `options` change one thing to make a case fail.
function build({
  panelJs = 4,
  layoutJs = 2,
  panelCss = 1,
  precache = true,
  bodyJs = 2,
  clipJs = 0.5,
  sharedJs = 0.5,
  bodyLazy = true,
  reviewJs = 1,
  wordListJs = 1,
  wordListLazy = true,
  chipsLazy = true,
  chipsPrecache = true,
  cultureJs = 2,
  cultureCss = 0.5,
  cultureLazy = true,
  culturePrecache = true,
  whatsNewJs = 2,
  whatsNewPrecache = true,
  // The festival rule chunk, with the rule that the culture notes share (`ruleJs`).
  pageJs = 1,
  ruleJs = 0.5,
  ruleLazy = true,
  festivalJs = 2,
  festivalCss = 0.5,
  festivalLazy = true,
  // The drawing file of each festival skin, with its size in KiB.
  skins = { kite: 1, lamp: 2 },
  skinLazy = true,
  festivalPrecache = true,
  // A key of the manifest and a module of a file, for a festival skin of the end-to-end tests.
  testSkinKey = null,
  testSkinModule = null,
  // The modules of the practice code in each file. A file with no key has none.
  practice = { 'assets/LessonPlayer.js': PRACTICE_MODULES },
  practicePrecache = true,
  // False: the build has no list of modules. A function changes the list.
  moduleList = true,
} = {}) {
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
    'assets/WordList.js': bytes(wordListJs),
    'assets/EntryBody.js': bytes(bodyJs),
    'assets/ClipButton.js': bytes(clipJs),
    'assets/SlowSwitch.js': '1',
    'assets/shared.js': bytes(sharedJs),
    'assets/LessonPlayer.js': '1',
    'assets/Culture.js': bytes(cultureJs),
    'assets/Culture.css': bytes(cultureCss),
    'assets/note.js': bytes(0.5),
    'assets/page.js': bytes(pageJs),
    'assets/rule.js': bytes(ruleJs),
    'assets/chunk.js': bytes(festivalJs),
    'assets/chunk.css': bytes(festivalCss),
    'assets/drawing.js': bytes(0.25),
    ...Object.fromEntries(
      Object.entries(skins).map(([skin, kib]) => [`assets/${skin}.js`, bytes(kib)]),
    ),
    'assets/TopChips.js': bytes(1),
    'assets/TopChips.css': bytes(0.5),
    'assets/counts.js': bytes(1),
    'assets/load.js': '1',
    'assets/WhatsNew.js': bytes(whatsNewJs),
    'assets/WhatsNew.css': bytes(0.5),
    // The home data has it too, so it does not count for the popup.
    'assets/decide.js': bytes(8),
    'assets/review-abc.js': bytes(reviewJs),
    'assets/review-abc.css': '1',
  };
  for (const [name, text] of Object.entries(files)) writeFileSync(join(dist, name), text);
  const manifest = {
    'index.html': {
      file: 'assets/index.js',
      isEntry: true,
      css: ['assets/index.css'],
      dynamicImports: [PANEL, HOME_DATA],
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
    [SCREEN]: { file: 'assets/screen.js', isDynamicEntry: true, dynamicImports: [CULTURE] },
    // The chunk counts with its CSS and its own import, and without the screens.
    [CULTURE]: {
      file: 'assets/Culture.js',
      ...(cultureLazy ? { isDynamicEntry: true } : {}),
      // The rule for the day does not count: the festival rule chunk has it.
      imports: [SCREEN, '_note.js', '_rule.js'],
      css: ['assets/Culture.css'],
    },
    [FESTIVAL_RULE]: {
      file: 'assets/page.js',
      ...(ruleLazy ? { isDynamicEntry: true } : {}),
      imports: ['index.html', '_rule.js'],
      dynamicImports: [FESTIVAL, ...Object.keys(skins).map(skinKey)],
    },
    '_rule.js': { file: 'assets/rule.js' },
    // The chunk counts with its CSS and the drawing code, and without the rule chunk.
    [FESTIVAL]: {
      file: 'assets/chunk.js',
      ...(festivalLazy ? { isDynamicEntry: true } : {}),
      imports: ['index.html', FESTIVAL_RULE, '_drawing.js'],
      css: ['assets/chunk.css'],
    },
    '_drawing.js': { file: 'assets/drawing.js' },
    ...Object.fromEntries(
      Object.keys(skins).map((skin) => [
        skinKey(skin),
        { file: `assets/${skin}.js`, ...(skinLazy ? { isDynamicEntry: true } : {}) },
      ]),
    ),
    ...(testSkinKey ? { [testSkinKey]: { file: 'assets/note.js' } } : {}),
    '_note.js': { file: 'assets/note.js' },
    [HOME_DATA]: {
      file: 'assets/load.js',
      isDynamicEntry: true,
      imports: ['_decide.js'],
      dynamicImports: [WHATS_NEW],
    },
    [WHATS_NEW]: {
      file: 'assets/WhatsNew.js',
      isDynamicEntry: true,
      imports: ['_decide.js'],
      css: ['assets/WhatsNew.css'],
    },
    '_decide.js': { file: 'assets/decide.js' },
    [WORD_LIST]: { file: 'assets/WordList.js', ...(wordListLazy ? { isDynamicEntry: true } : {}) },
    // The chunk of the chips, with its CSS and the practice code that it imports.
    [TOP_CHIPS]: {
      file: 'assets/TopChips.js',
      ...(chipsLazy ? { isDynamicEntry: true } : {}),
      imports: ['index.html', '_counts.js'],
      css: ['assets/TopChips.css'],
    },
    '_counts.js': { file: 'assets/counts.js' },
    [BODY]: { file: 'assets/EntryBody.js', ...(bodyLazy ? { isDynamicEntry: true } : {}) },
    [CLIP]: { file: 'assets/ClipButton.js', isDynamicEntry: true, imports: ['_shared.js'] },
    [SLOW]: { file: 'assets/SlowSwitch.js', isDynamicEntry: true },
    '_shared.js': { file: 'assets/shared.js' },
    'src/lib/player/LessonPlayer.svelte': {
      file: 'assets/LessonPlayer.js',
      isDynamicEntry: true,
    },
  };
  writeFileSync(join(dist, '.vite', 'manifest.json'), JSON.stringify(manifest));
  // The list of the plugin `chunkModules` (apps/web/vite.config.ts): each JS file, with its
  // modules of `src/`.
  if (moduleList) {
    const list = Object.fromEntries(
      Object.keys(files)
        .filter((name) => name.endsWith('.js'))
        .map((name) => [
          name,
          [
            `src/lib/${name.slice('assets/'.length, -'.js'.length)}.ts`,
            ...(practice[name] ?? []).map((module) => `src/lib/practice/${module}`),
            ...(testSkinModule && name === 'assets/note.js' ? [testSkinModule] : []),
          ],
        ]),
    );
    const changed = typeof moduleList === 'function' ? moduleList(list) : list;
    writeFileSync(join(dist, '.vite', 'chunk-modules.json'), JSON.stringify(changed));
  }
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
  if (chipsPrecache) {
    for (const f of ['TopChips.js', 'TopChips.css', 'counts.js'])
      cached.push(`{url:"assets/${f}",revision:null}`);
  }
  if (culturePrecache) {
    for (const f of ['Culture.js', 'Culture.css', 'note.js'])
      cached.push(`{url:"assets/${f}",revision:null}`);
  }
  if (festivalPrecache) {
    for (const f of ['page.js', 'rule.js', 'chunk.js', 'chunk.css', 'drawing.js'])
      cached.push(`{url:"assets/${f}",revision:null}`);
    for (const skin of Object.keys(skins)) cached.push(`{url:"assets/${skin}.js",revision:null}`);
  }
  if (whatsNewPrecache) {
    for (const f of ['WhatsNew.js', 'WhatsNew.css'])
      cached.push(`{url:"assets/${f}",revision:null}`);
  }
  if (practicePrecache) cached.push('{url:"assets/LessonPlayer.js",revision:null}');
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
    assert.match(out, /OK {3}keyboard chunk, JS \(gzip\): [\d.]+ KiB of 12 KiB \(2 files\)/);
    assert.match(out, /OK {3}keyboard chunk, CSS \(gzip\): [\d.]+ KiB of 3 KiB \(1 files\)/);
    assert.match(out, /the keyboard chunk is in the precache/);
  });
});

test('a keyboard chunk over 12 KiB of JS fails', () => {
  // The layout module counts with the panel.
  check({ panelJs: 7, layoutJs: 7 }, ({ status, out }) => {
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

test('a review chunk under 36 KiB passes and one over 36 KiB fails', () => {
  check({ reviewJs: 35 }, ({ status, out, err }) => {
    assert.equal(status, 0, err);
    assert.match(out, /OK {3}review chunk, JS and CSS \(gzip\): [\d.]+ KiB of 36 KiB/);
  });
  check({ reviewJs: 37 }, ({ status, out }) => {
    assert.equal(status, 1);
    assert.match(out, /FAIL review chunk/);
  });
});

test('the entry body and audio chunks within their budgets pass and print their sizes', () => {
  check({}, ({ status, out, err }) => {
    assert.equal(status, 0, err);
    assert.match(out, /OK {3}dictionary entry body chunk, lazy JS \(gzip\): [\d.]+ KiB of 4 KiB/);
    assert.match(out, /OK {3}dictionary audio chunks, lazy JS \(gzip\): [\d.]+ KiB of 2 KiB/);
  });
});

test('an entry body chunk over 4 KiB fails', () => {
  check({ bodyJs: 5 }, ({ status, out }) => {
    assert.equal(status, 1);
    assert.match(out, /FAIL dictionary entry body chunk/);
  });
});

test('audio chunks over 2 KiB fail', () => {
  check({ sharedJs: 3 }, ({ status, out }) => {
    assert.equal(status, 1);
    assert.match(out, /FAIL dictionary audio chunks/);
  });
});

test('an entry body that is not a lazy chunk of its own fails', () => {
  check({ bodyLazy: false }, ({ status, err }) => {
    assert.equal(status, 1);
    assert.match(err, /EntryBody\.svelte is not a lazy chunk of its own/);
  });
});

test('a word list chunk under 4 KiB passes and one over 4 KiB fails', () => {
  // 3.5 KiB was over the budget of 3 KiB that the chunk had before.
  check({ wordListJs: 3.5 }, ({ status, out, err }) => {
    assert.equal(status, 0, err);
    assert.match(out, /OK {3}dictionary word list chunk, lazy JS \(gzip\): 3\.5 KiB of 4 KiB/);
  });
  check({ wordListJs: 4.5 }, ({ status, out }) => {
    assert.equal(status, 1);
    assert.match(out, /FAIL dictionary word list chunk, lazy JS \(gzip\): 4\.5 KiB of 4 KiB/);
  });
});

test('a word list that is not a lazy chunk of its own fails', () => {
  check({ wordListLazy: false }, ({ status, err }) => {
    assert.equal(status, 1);
    assert.match(err, /WordList\.svelte is not a lazy chunk of its own/);
  });
});

test('a culture notes chunk within its budget passes and prints its size', () => {
  check({}, ({ status, out, err }) => {
    assert.equal(status, 0, err);
    // The chunk, its own import and its CSS. The screens are not in the count.
    assert.match(
      out,
      /OK {3}culture notes chunk, lazy JS and CSS \(gzip\): 3\.\d KiB of 7 KiB \(3 files\)/,
    );
    assert.match(out, /the culture notes chunk is in the precache/);
  });
});

test('a culture notes chunk over 7 KiB fails, and its CSS counts', () => {
  check({ cultureJs: 7 }, ({ status, out }) => {
    assert.equal(status, 1);
    assert.match(out, /FAIL culture notes chunk/);
  });
  check({ cultureJs: 3.5, cultureCss: 3.5 }, ({ status, out }) => {
    assert.equal(status, 1);
    assert.match(out, /FAIL culture notes chunk/);
  });
});

test('culture notes that are not a lazy chunk of their own fail', () => {
  check({ cultureLazy: false }, ({ status, err }) => {
    assert.equal(status, 1);
    assert.match(err, /Culture\.svelte is not a lazy chunk of its own/);
  });
});

test('a culture notes chunk that is not in the precache fails', () => {
  check({ culturePrecache: false }, ({ status, err }) => {
    assert.equal(status, 1);
    assert.match(err, /culture notes chunk is not in the service worker precache/);
    assert.match(err, /Culture\.css/);
  });
});

// The festivals spec, section 10, rules 5 and 7, and section 14, the row "Bundle check".
test('festival chunks within their budgets pass and print their sizes', () => {
  check({}, ({ status, out, err }) => {
    assert.equal(status, 0, err);
    // The page views and the rule. The initial load is not in it.
    assert.match(
      out,
      /OK {3}festival rule chunk, lazy JS and CSS \(gzip\): 1\.5 KiB of 3 KiB \(2 files\)/,
    );
    // The chunk, its CSS and the drawing code. The rule chunk is not in it.
    assert.match(
      out,
      /OK {3}festival chunk, lazy JS and CSS \(gzip\): 2\.[78] KiB of 4 KiB \(3 files\)/,
    );
    assert.match(
      out,
      /OK {3}festival skin drawing files, lazy JS \(gzip\): the largest is 2\.0 KiB of 4 KiB \(2 skins\)/,
    );
    assert.match(out, /OK {3}no festival skin of the end-to-end tests is in the build/);
    assert.match(
      out,
      /OK {3}the festival rule chunk, the festival chunk and the drawing files are in the precache \(7 files\)/,
    );
  });
});

test('a build with no festival skin passes', () => {
  check({ skins: {} }, ({ status, out, err }) => {
    assert.equal(status, 0, err);
    assert.match(
      out,
      /festival skin drawing files, lazy JS \(gzip\): the largest is 0\.0 KiB of 4 KiB \(0 skins\)/,
    );
  });
});

test('a festival rule chunk over 3 KiB fails, and the rule counts', () => {
  check({ pageJs: 2, ruleJs: 1.2 }, ({ status, out }) => {
    assert.equal(status, 1);
    assert.match(out, /FAIL festival rule chunk/);
  });
});

test('a festival chunk over 4 KiB fails, and its CSS counts', () => {
  check({ festivalJs: 3, festivalCss: 1 }, ({ status, out }) => {
    assert.equal(status, 1);
    assert.match(out, /FAIL festival chunk/);
    assert.match(out, /OK {3}festival rule chunk/);
  });
});

test('a drawing file over 4 KiB fails, and the output names its skin', () => {
  check({ skins: { kite: 1, lamp: 4.2 } }, ({ status, out }) => {
    assert.equal(status, 1);
    assert.match(
      out,
      /FAIL festival skin drawing file src\/lib\/festival\/skins\/te\/lamp\.svg\?raw/,
    );
    assert.doesNotMatch(out, /FAIL festival skin drawing file [^\n]*kite/);
    // The summary line does not say "OK" after a failure.
    assert.match(
      out,
      /FAIL festival skin drawing files, lazy JS \(gzip\): the largest is 4\.2 KiB/,
    );
    assert.doesNotMatch(out, /OK {3}festival skin drawing files/);
  });
});

test('festival code that is not a lazy chunk of its own fails', () => {
  check({ ruleLazy: false }, ({ status, err }) => {
    assert.equal(status, 1);
    assert.match(err, /page\.svelte\.ts is not a lazy chunk of its own/);
  });
  check({ festivalLazy: false }, ({ status, err }) => {
    assert.equal(status, 1);
    assert.match(err, /chunk\.ts is not a lazy chunk of its own/);
  });
  check({ skinLazy: false }, ({ status, err }) => {
    assert.equal(status, 1);
    assert.match(err, /kite\.svg\?raw is not a lazy chunk of its own/);
  });
});

test('festival files that are not in the precache fail', () => {
  check({ festivalPrecache: false }, ({ status, err }) => {
    assert.equal(status, 1);
    assert.match(err, /festival files are not in the service worker precache/);
    for (const file of ['page.js', 'rule.js', 'chunk.js', 'chunk.css', 'drawing.js', 'kite.js'])
      assert.ok(err.includes(`assets/${file}`), file);
  });
});

test('a build that holds a festival skin of the end-to-end tests fails', () => {
  check({ testSkinKey: 'src/lib/festival/test-skins/te/harvest.svg?raw' }, ({ status, err }) => {
    assert.equal(status, 1);
    assert.match(err, /FAIL the build holds a festival skin of the end-to-end tests/);
    assert.match(err, /test-skins\/te\/harvest\.svg/);
  });
  check({ testSkinKey: 'src/tokens/festival-te.e2e.css' }, ({ status, err }) => {
    assert.equal(status, 1);
    assert.match(err, /festival-te\.e2e\.css/);
  });
  // A module of a file that has no key of its own in the manifest.
  check({ testSkinModule: 'src/lib/festival/test-skins/te/river.svg' }, ({ status, err }) => {
    assert.equal(status, 1);
    assert.match(
      err,
      /FAIL the build holds a festival skin of the end-to-end tests: assets\/note\.js/,
    );
  });
  check({ testSkinModule: 'src/tokens/festival-te.css' }, ({ status, err }) => {
    assert.equal(status, 0, err);
  });
});

// Row 82 of docs/specs/practice-days.md, for the chips of the top bar.
test('chips of the top bar that are a lazy chunk in the precache pass', () => {
  check({}, ({ status, out, err }) => {
    assert.equal(status, 0, err);
    // The chunk, the practice code that it imports and its CSS. The initial load is not in it.
    assert.match(
      out,
      /OK {3}the chips of the top bar are a lazy chunk, JS and CSS \(gzip\): 2\.\d KiB \(3 files\)/,
    );
    assert.match(out, /OK {3}the chips of the top bar are in the precache/);
  });
});

test('chips of the top bar that are not a lazy chunk of their own fail', () => {
  check({ chipsLazy: false }, ({ status, err }) => {
    assert.equal(status, 1);
    assert.match(err, /TopChips\.svelte is not a lazy chunk of its own/);
  });
});

test('chips of the top bar that are not in the precache fail', () => {
  check({ chipsPrecache: false }, ({ status, err }) => {
    assert.equal(status, 1);
    assert.match(err, /chips of the top bar are not in the service worker precache/);
    assert.match(err, /TopChips\.css/);
    assert.match(err, /counts\.js/);
  });
});

test('a popup chunk within 6 KiB passes, without what the home data has', () => {
  check({}, ({ status, out, err }) => {
    assert.equal(status, 0, err);
    assert.match(
      out,
      /OK {3}"What's new" popup chunk, lazy JS and CSS \(gzip\): [\d.]+ KiB of 6 KiB/,
    );
  });
});

test('a popup chunk over 6 KiB fails', () => {
  check({ whatsNewJs: 6 }, ({ status, out }) => {
    assert.equal(status, 1);
    assert.match(out, /FAIL "What's new" popup chunk/);
  });
});

test('a popup chunk that is not in the precache fails', () => {
  check({ whatsNewPrecache: false }, ({ status, err }) => {
    assert.equal(status, 1);
    assert.match(err, /popup chunk is not in the service worker precache/);
  });
});

// Row 82 of docs/specs/practice-days.md.
test('practice code in a lazy chunk that is in the precache passes', () => {
  check({}, ({ status, out, err }) => {
    assert.equal(status, 0, err);
    assert.match(out, /OK {3}the practice code is not in the initial chunks/);
    assert.match(out, /OK {3}the practice code is in the precache \(1 files\)/);
  });
});

// Each module alone: the check does not depend on one module of the folder.
for (const module of PRACTICE_MODULES) {
  test(`${module} of the practice code alone in the initial load fails`, () => {
    const rest = PRACTICE_MODULES.filter((other) => other !== module);
    // The initial file is in the precache, so only the initial load is wrong.
    const practice = { 'assets/index.js': [module], 'assets/LessonPlayer.js': rest };
    check({ practice }, ({ status, out, err }) => {
      assert.equal(status, 1);
      assert.ok(
        err.includes(
          `the initial load holds the practice code: assets/index.js (src/lib/practice/${module})`,
        ),
        err,
      );
      assert.doesNotMatch(out, /the practice code is not in the initial chunks/);
    });
  });
}

test('practice code in a file that the entry imports fails', () => {
  // `decide.js` is not an initial file in the build of the other tests. Here the entry imports it.
  const root = build({ practice: { 'assets/decide.js': ['counts.ts'] } });
  try {
    const manifestFile = join(root, 'apps', 'web', 'dist', '.vite', 'manifest.json');
    const manifest = JSON.parse(readFileSync(manifestFile, 'utf8'));
    manifest['index.html'].imports = ['_decide.js'];
    writeFileSync(manifestFile, JSON.stringify(manifest));
    const { status, err } = run(root);
    assert.equal(status, 1);
    assert.match(err, /the initial load holds the practice code: assets\/decide\.js/);
  } finally {
    rmSync(root, { recursive: true });
  }
});

test('practice code in a chunk that is not in the precache fails', () => {
  check({ practicePrecache: false }, ({ status, err }) => {
    assert.equal(status, 1);
    assert.match(
      err,
      /the practice code is not in the service worker precache: assets\/LessonPlayer\.js/,
    );
  });
});

test('a build with no practice code fails, because the check has nothing to find', () => {
  check({ practice: {} }, ({ status, err }) => {
    assert.equal(status, 1);
    assert.match(err, /no file of the build has a module of src\/lib\/practice\//);
  });
});

test('a build with no list of modules fails', () => {
  check({ moduleList: false }, ({ status, err }) => {
    assert.equal(status, 1);
    assert.match(err, /no list of the modules of each file/);
  });
});

test('a list of modules from another build fails', () => {
  // The list has no key for the initial file of this build.
  const other = ({ 'assets/index.js': index, ...rest }) => ({
    ...rest,
    'assets/index-old.js': index,
  });
  check({ moduleList: other }, ({ status, err }) => {
    assert.equal(status, 1);
    assert.match(err, /does not list the modules of: assets\/index\.js/);
  });
});
