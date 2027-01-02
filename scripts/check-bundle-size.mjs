// Fail if the PWA's initial load, the chunk of /review, a dictionary chunk or the chunk of the
// culture notes exceeds its budget (gzip, KiB).
// "Initial" = the entry chunk and its static imports, from Vite's manifest.
// Lazy chunks (dynamic imports) are not counted, so code-splitting is never punished.
// Budgets guard low-end phones; architect-frontend owns the numbers.
// The files of /review are `assets/review-<hash>.js` and `.css` (apps/web/vite.config.ts). One
// file of each type must have that name. They share one budget, and the service worker must not
// precache them.
// It also fails if the keyboard panel is not a lazy chunk (keyboard spec section 9, rule 1).
// The keyboard chunk (the panel, its own imports and the lazy Telugu layout module) has a JS
// budget and a CSS budget. Its files must be in the service worker precache (keyboard spec
// section 10, rule 2).
// The dictionary has lazy chunks (dictionary spec section 9): the module, the screens, the entry
// body, the audio buttons and the word list. Each one counts with its static imports that the
// earlier loads do not have. The initial load must not hold the module.
// The festival code is lazy (festivals spec section 10). The festival rule chunk is the rule for
// the day, the skin list and the page views: each page loads it after the initial load. The
// festival chunk is the store, the notice and the last line, JS and CSS, with the static imports
// that the rule chunk does not have. Each festival skin has 1 drawing file, a lazy chunk of its
// own. Each of these files must be in the service worker precache. The build must hold no festival
// skin of the end-to-end tests (apps/web/src/lib/festival/test-skins/).
// The culture notes are a lazy chunk of their own (festivals spec section 10): the list and the
// page of a note, JS and CSS, with the static imports that the dictionary screens and the festival
// rule chunk do not have. Its files must be in the service worker precache.
// The chips of the top bar (the day counts) are a lazy chunk of their own (practice-days spec
// section 8, rules 5, 6 and 8): the page shell has only a slot for them. The files of the chunk,
// JS and CSS, must be in the service worker precache.
// The popup "What's new" is one lazy chunk with all release texts (whats-new spec section 6):
// JS, CSS and texts, with the static imports that the home data does not have. Its files must be
// in the service worker precache.
// The practice code (the counts of the days practiced) is each module of
// apps/web/src/lib/practice/. No file of the initial load holds a module of that folder, and each
// file that holds one is in the service worker precache (practice-days spec section 8, rules 5, 6
// and 8, and row 82 of its section 10).
// It also fails if the Telugu font or its licence files are not in the precache,
// or if the precache entry of the font has a revision.
// Run after `npm run build`.
import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { gzipSync } from 'node:zlib';

// Budgets in KiB, gzip. `dictionary` is the dictionary module (index, search and the Telugu
// rules). `dictionaryScreen` is the dictionary screens. `dictionaryBody` is the entry body chunk
// and `dictionaryAudio` is the play and slow buttons.
// `keyboardJs` and `keyboardCss` are the keyboard chunk (keyboard spec section 9).
// `dictionaryWordList` is the word list of the landing page (dictionary spec section 9,
// definition 10).
// `culture` is the chunk of the culture notes, JS and CSS (festivals spec section 10, rule 7).
// `festivalRule`, `festival` and `festivalSkin` are the festival rule chunk, the festival chunk
// and the drawing file of 1 festival skin (the same rule).
// `whatsNew` is the popup "What's new". If an entry breaks it, remove the oldest release texts and
// keep at least the 3 newest (whats-new spec section 6, rule 4).
const BUDGET = {
  js: 64,
  css: 20,
  review: 36,
  dictionary: 7,
  dictionaryScreen: 9,
  dictionaryBody: 4,
  dictionaryAudio: 2,
  dictionaryWordList: 3,
  culture: 7,
  festivalRule: 3,
  festival: 4,
  festivalSkin: 4,
  whatsNew: 6,
  keyboardJs: 12,
  keyboardCss: 3,
};
const dist = join('apps', 'web', 'dist');

let manifest;
try {
  manifest = JSON.parse(readFileSync(join(dist, '.vite', 'manifest.json'), 'utf8'));
} catch {
  console.error(`No Vite manifest in ${dist}/.vite. Run "npm run build" first.`);
  process.exit(1);
}

const seen = new Set();
const files = { js: new Set(), css: new Set() };
function walk(key) {
  if (seen.has(key)) return;
  seen.add(key);
  const chunk = manifest[key];
  if (!chunk) return;
  files.js.add(chunk.file);
  for (const css of chunk.css ?? []) files.css.add(css);
  for (const imp of chunk.imports ?? []) walk(imp); // static imports only
}
for (const [key, chunk] of Object.entries(manifest)) if (chunk.isEntry) walk(key);

const gzKiB = (set) =>
  [...set].reduce((sum, f) => sum + gzipSync(readFileSync(join(dist, f))).length, 0) / 1024;

let failed = false;
for (const kind of ['js', 'css']) {
  const size = gzKiB(files[kind]);
  const over = size > BUDGET[kind];
  failed ||= over;
  console.log(
    `${over ? 'FAIL' : 'OK  '} initial ${kind.toUpperCase()} (gzip): ${size.toFixed(1)} KiB of ${BUDGET[kind]} KiB (${files[kind].size} files)`,
  );
}
const assets = readdirSync(join(dist, 'assets'));
const review = ['js', 'css'].map((type) => {
  const names = assets.filter((f) => new RegExp(`^review-[\\w-]+\\.${type}$`).test(f));
  if (names.length !== 1) {
    console.error(
      `FAIL ${names.length} files have the name assets/review-<hash>.${type}. One must have it.`,
    );
    console.error('Check "chunkFileNames" and "assetFileNames" in apps/web/vite.config.ts.');
    process.exit(1);
  }
  return `assets/${names[0]}`;
});
const reviewSize = gzKiB(new Set(review));
const reviewOver = reviewSize > BUDGET.review;
failed ||= reviewOver;
console.log(
  `${reviewOver ? 'FAIL' : 'OK  '} review chunk, JS and CSS (gzip): ${reviewSize.toFixed(1)} KiB of ${BUDGET.review} KiB`,
);

// The keyboard panel loads on first need: no static import can put it in the initial chunks.
const PANEL = 'src/lib/keyboard/KeyboardPanel.svelte';
if (!manifest[PANEL]?.isDynamicEntry || seen.has(PANEL)) {
  console.error(`FAIL ${PANEL} is not a lazy chunk of its own in the Vite manifest.`);
  console.error(
    'Only KeyboardDock.svelte or keyboardTarget.ts can import it, with a dynamic import().',
  );
  process.exit(1);
}
console.log('OK   the keyboard panel is not in the initial chunk');

// The keyboard chunk is the panel with everything that only it loads: static imports that the
// initial load does not have, and its dynamic imports (the layout module loads with the panel).
const keyboard = { js: new Set(), css: new Set() };
const visitKeyboard = (at) => {
  if (seen.has(at) || !manifest[at] || keyboard.js.has(manifest[at].file)) return;
  keyboard.js.add(manifest[at].file);
  for (const css of manifest[at].css ?? []) keyboard.css.add(css);
  for (const imp of [...(manifest[at].imports ?? []), ...(manifest[at].dynamicImports ?? [])])
    visitKeyboard(imp);
};
visitKeyboard(PANEL);
for (const [kind, budget] of [
  ['js', BUDGET.keyboardJs],
  ['css', BUDGET.keyboardCss],
]) {
  const size = gzKiB(keyboard[kind]);
  const over = size > budget;
  failed ||= over;
  console.log(
    `${over ? 'FAIL' : 'OK  '} keyboard chunk, ${kind.toUpperCase()} (gzip): ${size.toFixed(1)} KiB of ${budget} KiB (${keyboard[kind].size} files)`,
  );
}

// The dictionary chunks load on demand. Each one counts with the static imports that the files in
// `skip` do not have. `keys` can be more than one entry.
const LESSON_PLAYER = 'src/lib/player/LessonPlayer.svelte';
const SCREEN = 'src/lib/dictionary/screen.ts';
const ENTRY_BODY = 'src/lib/dictionary/EntryBody.svelte';
const staticFiles = (keys, skip = new Set()) => {
  const own = new Set();
  const visit = (at, visited = new Set()) => {
    if (seen.has(at) || skip.has(at) || visited.has(at) || !manifest[at]) return;
    visited.add(at);
    own.add(manifest[at].file);
    for (const imp of manifest[at].imports ?? []) visit(imp, visited);
  };
  for (const key of keys) visit(key);
  return own;
};
const keysOf = (files) =>
  new Set(Object.keys(manifest).filter((key) => files.has(manifest[key].file)));
const lazy = (keys) => {
  for (const key of keys) {
    if (!manifest[key]?.isDynamicEntry || seen.has(key)) {
      console.error(`FAIL ${key} is not a lazy chunk of its own in the Vite manifest.`);
      process.exit(1);
    }
  }
};
const report = (own, budget, name) => {
  const size = gzKiB(own);
  const over = size > budget;
  failed ||= over;
  console.log(
    `${over ? 'FAIL' : 'OK  '} ${name}, lazy JS (gzip): ${size.toFixed(1)} KiB of ${budget} KiB`,
  );
};
lazy(['src/lib/dictionary/engine.ts', SCREEN, ENTRY_BODY]);
report(staticFiles(['src/lib/dictionary/engine.ts']), BUDGET.dictionary, 'dictionary module');
const screenFiles = staticFiles([SCREEN]);
report(screenFiles, BUDGET.dictionaryScreen, 'dictionary screens');
// The entry body is a chunk of its own, with the files that the screens do not have.
const screenKeys = keysOf(screenFiles);
const bodyFiles = staticFiles([ENTRY_BODY], screenKeys);
report(bodyFiles, BUDGET.dictionaryBody, 'dictionary entry body chunk');
// The audio buttons load after the body. They share files with the lesson player, which does not
// count here. The body chunk has its own row.
const AUDIO = ['src/lib/dictionary/ClipButton.svelte', 'src/lib/dictionary/SlowSwitch.svelte'];
lazy(AUDIO);
const skipForAudio = new Set([
  ...screenKeys,
  ...keysOf(bodyFiles),
  ...keysOf(staticFiles([LESSON_PLAYER])),
]);
report(staticFiles(AUDIO, skipForAudio), BUDGET.dictionaryAudio, 'dictionary audio chunks');
// The word list loads with the screens. It is a lazy chunk of its own.
const WORD_LIST = 'src/lib/dictionary/WordList.svelte';
lazy([WORD_LIST]);
report(
  staticFiles([WORD_LIST], screenKeys),
  BUDGET.dictionaryWordList,
  'dictionary word list chunk',
);
// The festival code. Each page loads the rule chunk after the initial load. The festival chunk
// loads only on a day with a festival, after the rule chunk.
const withCss = (js) =>
  new Set([...js, ...[...keysOf(js)].flatMap((key) => manifest[key].css ?? [])]);
const reportWithCss = (own, budget, name) => {
  const size = gzKiB(own);
  const over = size > budget;
  failed ||= over;
  console.log(
    `${over ? 'FAIL' : 'OK  '} ${name}, lazy JS and CSS (gzip): ${size.toFixed(1)} KiB of ${budget} KiB (${own.size} files)`,
  );
};
const FESTIVAL_RULE = 'src/lib/festival/page.svelte.ts';
const FESTIVAL = 'src/lib/festival/chunk.ts';
lazy([FESTIVAL_RULE, FESTIVAL]);
const ruleJs = staticFiles([FESTIVAL_RULE]);
const ruleKeys = keysOf(ruleJs);
const ruleFiles = withCss(ruleJs);
reportWithCss(ruleFiles, BUDGET.festivalRule, 'festival rule chunk');
const festivalFiles = withCss(staticFiles([FESTIVAL], ruleKeys));
reportWithCss(festivalFiles, BUDGET.festival, 'festival chunk');
// The drawing file of each festival skin: a lazy chunk of its own (`import.meta.glob` in
// apps/web/src/lib/festival/skins.ts). A build can have no festival skin.
const SKIN_FILE = /^src\/lib\/festival\/skins\/[^/]+\/[^/]+\.svg\?raw$/;
const skinKeys = Object.keys(manifest).filter((key) => SKIN_FILE.test(key));
lazy(skinKeys);
const skinFiles = new Set();
let largestSkin = 0;
for (const key of skinKeys) {
  const own = staticFiles([key]);
  for (const file of own) skinFiles.add(file);
  const size = gzKiB(own);
  largestSkin = Math.max(largestSkin, size);
  if (size > BUDGET.festivalSkin) {
    failed = true;
    console.log(
      `FAIL festival skin drawing file ${key} (gzip): ${size.toFixed(1)} KiB of ${BUDGET.festivalSkin} KiB`,
    );
  }
}
// The summary line says "OK" only if no drawing file is over the budget.
console.log(
  `${largestSkin > BUDGET.festivalSkin ? 'FAIL' : 'OK  '} festival skin drawing files, lazy JS (gzip): the largest is ${largestSkin.toFixed(1)} KiB of ${BUDGET.festivalSkin} KiB (${skinKeys.length} skins)`,
);
// The culture notes load from the dictionary screens, when the learner opens the view or a note.
// The chunk counts with its CSS. It shares the audio buttons with the entry page: they have their
// own row. It shares the rule for the day and the skin list with the festival rule chunk, which
// each page loads before: they have their own row too.
const CULTURE = 'src/lib/culture/Culture.svelte';
lazy([CULTURE]);
const cultureJs = staticFiles([CULTURE], new Set([...screenKeys, ...ruleKeys]));
const cultureFiles = new Set([
  ...cultureJs,
  ...[...keysOf(cultureJs)].flatMap((key) => manifest[key].css ?? []),
]);
const cultureSize = gzKiB(cultureFiles);
const cultureOver = cultureSize > BUDGET.culture;
failed ||= cultureOver;
console.log(
  `${cultureOver ? 'FAIL' : 'OK  '} culture notes chunk, lazy JS and CSS (gzip): ${cultureSize.toFixed(1)} KiB of ${BUDGET.culture} KiB (${cultureFiles.size} files)`,
);
// The page shell is in the initial load, and it loads the chips of the top bar after it shows.
// A static import of the chips would put the practice code into the initial load.
const TOP_CHIPS = 'src/lib/practice/TopChips.svelte';
lazy([TOP_CHIPS]);
const chipsJs = staticFiles([TOP_CHIPS]);
const chipsFiles = new Set([
  ...chipsJs,
  ...[...keysOf(chipsJs)].flatMap((key) => manifest[key].css ?? []),
]);
console.log(
  `OK   the chips of the top bar are a lazy chunk, JS and CSS (gzip): ${gzKiB(chipsFiles).toFixed(1)} KiB (${chipsFiles.size} files)`,
);
// The popup loads from the home data.
const WHATS_NEW = 'src/lib/whats-new/WhatsNewSheet.svelte';
lazy([WHATS_NEW]);
const whatsNewJs = staticFiles([WHATS_NEW], keysOf(staticFiles(['src/lib/path/load.ts'])));
const whatsNewFiles = new Set([
  ...whatsNewJs,
  ...[...keysOf(whatsNewJs)].flatMap((key) => manifest[key].css ?? []),
]);
const whatsNewSize = gzKiB(whatsNewFiles);
const whatsNewOver = whatsNewSize > BUDGET.whatsNew;
failed ||= whatsNewOver;
console.log(
  `${whatsNewOver ? 'FAIL' : 'OK  '} "What's new" popup chunk, lazy JS and CSS (gzip): ${whatsNewSize.toFixed(1)} KiB of ${BUDGET.whatsNew} KiB (${whatsNewFiles.size} files)`,
);
// The manifest does not list the modules of a chunk. This outcome name of search.ts stays in the
// minified code, so an initial chunk with it holds the module.
if ([...files.js].some((f) => readFileSync(join(dist, f), 'utf8').includes('other-script'))) {
  console.error('FAIL the initial load holds the dictionary module. Load it with import() only.');
  process.exit(1);
}
console.log('OK   the dictionary module is not in the initial chunks');
// The practice code is each module of this folder. It has no chunk of its own: it is in the lazy
// chunks that import it. These are the lesson player, the home data, the chips of the top bar and
// the Settings screen (its group "Motivation"). The build writes the modules of each JS file to
// `chunk-modules.json` (`chunkModules` in apps/web/vite.config.ts). A file that has 1 module of the
// folder or more holds practice code.
const PRACTICE = 'src/lib/practice/';
const MODULE_LIST = join(dist, '.vite', 'chunk-modules.json');
let modulesOf;
try {
  modulesOf = JSON.parse(readFileSync(MODULE_LIST, 'utf8'));
} catch {
  console.error(`FAIL no list of the modules of each file in ${MODULE_LIST}.`);
  console.error('The plugin "chunkModules" of apps/web/vite.config.ts writes it. Build again.');
  process.exit(1);
}
// A list of another build has other file names, and it would hide a file of this build.
const unlisted = [...files.js].filter((f) => !Array.isArray(modulesOf[f]));
if (unlisted.length > 0) {
  console.error(`FAIL ${MODULE_LIST} does not list the modules of: ${unlisted.join(', ')}`);
  console.error('The list is not from this build. Build again.');
  process.exit(1);
}
// The festival skins of the end-to-end tests are in the `--mode e2e` build only. A release that
// holds one would show a test drawing to a learner.
const TEST_SKIN = /^src\/lib\/festival\/test-skins\/|^src\/tokens\/festival-[^/]*\.e2e\.css/;
const testSkins = [
  ...Object.keys(manifest).filter((key) => TEST_SKIN.test(key)),
  ...Object.keys(modulesOf).filter(
    (f) => Array.isArray(modulesOf[f]) && modulesOf[f].some((path) => TEST_SKIN.test(path)),
  ),
];
if (testSkins.length > 0) {
  console.error(
    `FAIL the build holds a festival skin of the end-to-end tests: ${testSkins.join(', ')}`,
  );
  console.error('Only a build with "--mode e2e" has them (apps/web/src/lib/festival/skins.ts).');
  process.exit(1);
}
console.log('OK   no festival skin of the end-to-end tests is in the build');
const practiceIn = (f) => modulesOf[f].filter((path) => path.startsWith(PRACTICE));
const practiceFiles = Object.keys(modulesOf).filter((f) => practiceIn(f).length > 0);
if (practiceFiles.length === 0) {
  console.error(`FAIL no file of the build has a module of ${PRACTICE}.`);
  console.error('If the practice code has a new folder, give PRACTICE its path.');
  process.exit(1);
}
const practiceInitial = practiceFiles.filter((f) => files.js.has(f));
if (practiceInitial.length > 0) {
  const found = practiceInitial.map((f) => `${f} (${practiceIn(f).join(', ')})`);
  console.error(`FAIL the initial load holds the practice code: ${found.join('; ')}`);
  console.error(`Only a lazy chunk can import a module of apps/web/${PRACTICE}.`);
  process.exit(1);
}
console.log('OK   the practice code is not in the initial chunks');

// The Telugu font and its licence files must work offline, so they must be in the precache.
const fontRecord = JSON.parse(
  readFileSync(join('scripts', 'fonts', 'noto-sans-telugu.source.json'), 'utf8'),
);
const fontUrl = fontRecord.output.path.replace('apps/web/public/', '');
const folder = fontUrl.slice(0, fontUrl.lastIndexOf('/'));
const serviceWorker = readFileSync(join(dist, 'sw.js'), 'utf8');
const missing = [fontUrl, `${folder}/OFL.txt`, `${folder}/NOTICE.txt`].filter(
  (url) => !serviceWorker.includes(`"${url}"`),
);
if (missing.length > 0) {
  console.error(`FAIL not in the service worker precache: ${missing.join(', ')}`);
  console.error('Check "globPatterns" in apps/web/src/lib/pwa/workbox.ts, then build again.');
  process.exit(1);
}
// With a revision, the service worker downloads the font again on the first visit.
if (!serviceWorker.includes(`url:"${fontUrl}",revision:null`)) {
  console.error(`FAIL the precache entry of ${fontUrl} does not have "revision:null".`);
  console.error('Check "dontCacheBustURLsMatching" in apps/web/src/lib/pwa/workbox.ts.');
  process.exit(1);
}
console.log('OK   the Telugu font and its licence files are in the precache');
// The keyboard must work on the first offline start, so its files must be in the precache.
const keyboardUncached = [...keyboard.js, ...keyboard.css].filter(
  (file) => !serviceWorker.includes(`"${file}"`),
);
if (keyboardUncached.length > 0) {
  console.error(
    `FAIL the keyboard chunk is not in the service worker precache: ${keyboardUncached.join(', ')}`,
  );
  console.error('Check "globPatterns" in apps/web/src/lib/pwa/workbox.ts, then build again.');
  process.exit(1);
}
console.log('OK   the keyboard chunk is in the precache');
// A culture note must open offline, so the files of its chunk must be in the precache.
const cultureUncached = [...cultureFiles].filter((file) => !serviceWorker.includes(`"${file}"`));
if (cultureUncached.length > 0) {
  console.error(
    `FAIL the culture notes chunk is not in the service worker precache: ${cultureUncached.join(', ')}`,
  );
  console.error('Check "globPatterns" in apps/web/src/lib/pwa/workbox.ts, then build again.');
  process.exit(1);
}
console.log('OK   the culture notes chunk is in the precache');
// A festival day must work with no network, so the rule chunk, the festival chunk and each
// drawing file must be in the precache.
const festivalUncached = [...ruleFiles, ...festivalFiles, ...skinFiles].filter(
  (file) => !serviceWorker.includes(`"${file}"`),
);
if (festivalUncached.length > 0) {
  console.error(
    `FAIL the festival files are not in the service worker precache: ${festivalUncached.join(', ')}`,
  );
  console.error('Check "globPatterns" in apps/web/src/lib/pwa/workbox.ts, then build again.');
  process.exit(1);
}
console.log(
  `OK   the festival rule chunk, the festival chunk and the drawing files are in the precache (${ruleFiles.size + festivalFiles.size + skinFiles.size} files)`,
);
// The chips must show with no network, so the files of their chunk must be in the precache.
const chipsUncached = [...chipsFiles].filter((file) => !serviceWorker.includes(`"${file}"`));
if (chipsUncached.length > 0) {
  console.error(
    `FAIL the chips of the top bar are not in the service worker precache: ${chipsUncached.join(', ')}`,
  );
  console.error('Check "globPatterns" in apps/web/src/lib/pwa/workbox.ts, then build again.');
  process.exit(1);
}
console.log('OK   the chips of the top bar are in the precache');
// The popup must open offline, so the files of its chunk must be in the precache.
const whatsNewUncached = [...whatsNewFiles].filter((file) => !serviceWorker.includes(`"${file}"`));
if (whatsNewUncached.length > 0) {
  console.error(
    `FAIL the "What's new" popup chunk is not in the service worker precache: ${whatsNewUncached.join(', ')}`,
  );
  console.error('Check "globPatterns" in apps/web/src/lib/pwa/workbox.ts, then build again.');
  process.exit(1);
}
console.log('OK   the "What\'s new" popup chunk is in the precache');
// The counts must show at a lesson end with no network, so each file with the practice code must
// be in the precache.
const practiceUncached = practiceFiles.filter((file) => !serviceWorker.includes(`"${file}"`));
if (practiceUncached.length > 0) {
  console.error(
    `FAIL the practice code is not in the service worker precache: ${practiceUncached.join(', ')}`,
  );
  console.error('Check "globPatterns" in apps/web/src/lib/pwa/workbox.ts, then build again.');
  process.exit(1);
}
console.log(`OK   the practice code is in the precache (${practiceFiles.length} files)`);
// A learner must never download the files of /review.
const cached = review.filter((file) => serviceWorker.includes(file));
if (cached.length > 0) {
  console.error(`FAIL the service worker precaches ${cached.join(', ')}.`);
  console.error('Check "globIgnores" in apps/web/src/lib/pwa/workbox.ts.');
  process.exit(1);
}
console.log('OK   the review files are not in the precache');

if (failed) {
  console.error(
    'Budget exceeded. Reduce the load, or ask architect-frontend to change the budget.',
  );
  process.exit(1);
}
