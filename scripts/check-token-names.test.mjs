import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';
import {
  OLD_NAMES_MAX,
  checkTokenNames,
  cssRules,
  customProperties,
  parseOldNames,
  repositoryFiles,
  tokenFileOwner,
} from './check-token-names.mjs';

const script = fileURLToPath(new URL('./check-token-names.mjs', import.meta.url));

// A small app that passes: 2 token files, a style file, a component, a script and the page.
const CORE = `
:root {
  --c-color-ok: #14532d;
  --c-space-4: 1rem;
  --c-elev-card: 0 2px 0 var(--s-color-shadow);
}
@media (prefers-color-scheme: dark) {
  :root:not([data-theme='light']) {
    --c-color-ok: #dcfce7;
  }
}
:root[data-theme='dark'] {
  --c-color-ok: #dcfce7;
}
`;
const SKIN = `
:root[data-skin='te'] {
  --s-color-accent: #1d4ed8;
  --s-color-shadow: #00000000;
  --s-layout-path-columns: 2;
}
:root[data-skin='te'],
:lang(te) {
  --s-script-font: 'Noto Sans Telugu', sans-serif;
}
@media (prefers-color-scheme: dark) {
  :root[data-skin='te']:not([data-theme='light']) {
    --s-color-accent: #93c5fd;
    --s-color-shadow: #00000000;
  }
}
:root[data-skin='te'][data-theme='dark'] {
  --s-color-accent: #93c5fd;
  --s-color-shadow: #00000000;
}
`;
const GOOD = {
  'index.html': '<!doctype html><html lang="en" data-skin="te"><body></body></html>',
  'src/tokens/core.css': CORE,
  'src/tokens/skin-te.css': SKIN,
  'src/app.css': ':root { color: var(--s-color-accent); padding: var(--c-space-4); }',
  'src/lib/Panel.svelte': `
<script>
  let rows = 3;
</script>
<div class="panel" style:--rows={rows}></div>
<style>
  .panel {
    --_fill: var(--s-color-accent);
    --panel: #d3d6dc;
    background: var(--panel);
    color: var(--_fill);
    gap: calc(var(--rows) * 1px);
  }
</style>`,
  'src/lib/read.ts':
    "export const ok = (el) => getComputedStyle(el).getPropertyValue('--c-color-ok');",
};
const OLD = ['--panel', '--rows'];

/** The problems of the small app with some files added, replaced or removed (`null`). */
function problems(change = {}, oldNames = OLD) {
  const all = { ...GOOD, ...change };
  const files = Object.entries(all)
    .filter(([, text]) => text !== null)
    .map(([path, text]) => ({ path, text }));
  return checkTokenNames({ files, oldNames });
}

/** Passes if one problem, and no other, has each part of text. */
function assertOne(found, ...parts) {
  assert.equal(found.length, 1, found.join('\n'));
  for (const part of parts) assert.ok(found[0].includes(part), `${found[0]} has no "${part}"`);
}

test('the small app passes', () => {
  assert.deepEqual(problems(), []);
});

test('the token files of the repository pass, with the list of old names', () => {
  assert.deepEqual(checkTokenNames(repositoryFiles()), []);
});

test('(a) fails for a token that is read in var() and that no token file declares', () => {
  assertOne(
    problems({ 'src/lib/x.css': '.x {\n  color: var(--s-color-accent-hover);\n}' }),
    'src/lib/x.css:2: (a) --s-color-accent-hover',
  );
});

test('(a) fails for a read in getPropertyValue, in a Svelte style and in a var() fallback', () => {
  assertOne(
    problems({ 'e2e/x.spec.ts': "const v = style.getPropertyValue('--c-space-5');" }),
    'e2e/x.spec.ts:1: (a) --c-space-5',
  );
  assertOne(
    problems({
      'src/lib/X.svelte': '<p>x</p>\n<style>\n  p { margin: var(--c-space-9); }\n</style>',
    }),
    'src/lib/X.svelte:3: (a) --c-space-9',
  );
  assertOne(
    problems({ 'src/lib/x.css': '.x { color: var(--_x, var(--c-color-okay)); }' }),
    '(a) --c-color-okay',
  );
});

test('(a) fails for a token that a token file reads and that no token file declares', () => {
  const core = CORE.replace('var(--s-color-shadow)', 'var(--s-color-shadow-9)');
  assertOne(
    problems({ 'src/tokens/core.css': core }),
    'src/tokens/core.css',
    '(a) --s-color-shadow-9',
  );
});

test('(a) fails for each read of a festival token: no file declares one', () => {
  assertOne(problems({ 'src/lib/x.css': '.x { fill: var(--f-color-1); }' }), '(a) --f-color-1');
});

test('(b) fails for a skin file that sets a core token', () => {
  const skin = SKIN.replace('--s-layout-path-columns: 2;', '--c-color-focus: #0b6b74;');
  assertOne(
    problems({ 'src/tokens/skin-te.css': skin }),
    'src/tokens/skin-te.css:5: (b) --c-color-focus is a token of another owner',
    'only --s-* tokens',
  );
});

test('(b) fails for a core file that sets a skin token or a festival token', () => {
  assertOne(
    problems({
      'src/tokens/core.css': CORE.replace(
        '--c-space-4: 1rem;',
        '--c-space-4: 1rem; --s-color-card: #fff;',
      ),
    }),
    '(b) --s-color-card is a token of another owner',
  );
  const found = problems({
    'src/tokens/core.css': CORE.replace(
      '--c-space-4: 1rem;',
      '--c-space-4: 1rem; --f-color-1: #e9a100;',
    ),
  });
  assertOne(found, '(b) --f-color-1 is a token of another owner');
});

test('(b) applies to each block of a token file: a dark block and a forced-colors block', () => {
  const dark = SKIN.replace(
    "[data-theme='dark'] {\n  --s-color-accent: #93c5fd;",
    "[data-theme='dark'] {\n  --s-color-accent: #93c5fd;\n  --c-color-ok: #ffffff;",
  );
  assert.notEqual(dark, SKIN);
  const found = problems({ 'src/tokens/skin-te.css': dark });
  assert.ok(
    found.some((problem) => problem.includes('(b) --c-color-ok is a token of another owner')),
    found.join('\n'),
  );
  const forced = `${SKIN}\n@media (forced-colors: active) {\n  :root[data-skin='te'] {\n    --c-color-ok: CanvasText;\n  }\n}\n`;
  assertOne(
    problems({ 'src/tokens/skin-te.css': forced }),
    '(b) --c-color-ok is a token of another owner',
  );
});

for (const [name, why] of [
  ['--c-colour-ok', 'a group that is not in the standard'],
  ['--c-color-ok-fill-soft-2', 'more than 4 parts after the letter'],
  ['--c-color', 'no role'],
  ['--c-Color-ok', 'an upper case letter'],
  ['--c-color-ok_fill', 'an underscore'],
  ['--c-motif-letter', 'the group motif, which is not a custom property'],
  ['--x-color-ok', 'a letter that is not an owner'],
  ['--_private', 'a private property'],
  ['--panel', 'a name with no owner'],
]) {
  test(`(b) fails for a token file that declares ${name}: ${why}`, () => {
    const core = CORE.replace('--c-space-4: 1rem;', `--c-space-4: 1rem;\n  ${name}: 1px;`);
    assertOne(problems({ 'src/tokens/core.css': core }), `(b) ${name} does not obey the name rule`);
  });
}

test('(b) accepts a name with 2, 3 and 4 parts after the letter, and a number in a scale', () => {
  const core = CORE.replace(
    '--c-space-4: 1rem;',
    '--c-space-4: 1rem; --c-space-12: 3rem; --c-icon-line: 2; --c-motion-press-scale: 0.94;',
  );
  assert.deepEqual(problems({ 'src/tokens/core.css': core }), []);
});

test('(b) fails for a token file with a name that gives no owner', () => {
  assertOne(
    problems({ 'src/tokens/festival.css': ':root { --f-color-1: #e9a100; }' }),
    'src/tokens/festival.css: (b)',
    'core.css or skin-<id>.css',
  );
  assert.equal(tokenFileOwner('src/tokens/core.css'), 'c');
  assert.equal(tokenFileOwner('src/tokens/skin-te.css'), 's');
  assert.equal(tokenFileOwner('src/tokens/skin-hi.css'), 's');
  assert.equal(tokenFileOwner('src/tokens/readme.md'), undefined);
  assert.equal(tokenFileOwner('src/lib/tokens/core.css'), undefined);
});

test('(c) fails for a style file outside the token folder that declares a token', () => {
  assertOne(
    problems({ 'src/lib/player/lesson.css': '.lesson {\n  --s-color-accent: #ff0000;\n}' }),
    'src/lib/player/lesson.css:2: (c) --s-color-accent',
  );
});

test('(c) fails for a Svelte directive, a script and a style attribute that set a token', () => {
  assertOne(
    problems({ 'src/lib/X.svelte': '<div style:--c-space-4="2rem"></div>' }),
    'src/lib/X.svelte:1: (c) --c-space-4',
  );
  assertOne(
    problems({ 'src/lib/x.ts': "\nroot.style.setProperty('--s-color-accent', color);" }),
    'src/lib/x.ts:2: (c) --s-color-accent',
  );
  assertOne(
    problems({ 'index.html': '<html data-skin="te" style="--s-color-accent: red"></html>' }),
    'index.html:1: (c) --s-color-accent',
  );
  assertOne(
    problems({ 'src/lib/X.svelte': '<style>\n  :global(:root) { --c-color-ok: red }\n</style>' }),
    'src/lib/X.svelte:2: (c) --c-color-ok',
  );
});

test('(d) fails for a custom property that is not a token, not private and not in the list', () => {
  assertOne(
    problems({ 'src/lib/x.css': '.x {\n  --fill: red;\n}' }),
    'src/lib/x.css:2: (d) --fill',
    'scripts/token-names-old.txt',
  );
  assertOne(problems({ 'src/lib/x.css': '.x { color: var(--accent); }' }), '(d) --accent');
  assertOne(
    problems({ 'src/lib/X.svelte': '<div style:--cap="1px"></div>' }),
    'src/lib/X.svelte:1: (d) --cap',
  );
  assertOne(
    problems({ 'e2e/x.spec.ts': "dialog.style.setProperty('--keyboard', '1px');" }),
    'e2e/x.spec.ts:1: (d) --keyboard',
  );
  assertOne(problems({ 'src/tokens/core.css': CORE.replace('1rem', 'var(--step)') }), '(d) --step');
});

test('(d) accepts a private property and a name of the list', () => {
  const css =
    '.x { --_fill: var(--s-color-accent); --cap: 1px; color: var(--_fill); top: var(--cap); }';
  assert.deepEqual(problems({ 'src/lib/x.css': css }, [...OLD, '--cap']), []);
});

test('(d) fails for a name of the list that has no use', () => {
  assertOne(
    problems({}, [...OLD, '--cap']),
    'scripts/token-names-old.txt: (d) --cap has no use. Remove it from the list.',
  );
});

test('(d) fails for a line of the list that is a token, a private name or not a name', () => {
  for (const name of ['--c-space-4', '--_fill', 'panel', '--9']) {
    const found = problems({}, [...OLD, name]);
    assertOne(found, `(d) ${name} is not an old private name`);
  }
});

test('(d) fails for a name that is in the list 2 times, and for a list that got longer', () => {
  assertOne(problems({}, [...OLD, '--rows']), '(d) A name is in the list 2 times');
  const names = Array.from({ length: OLD_NAMES_MAX + 1 }, (_, i) => `--n${i}`);
  const css = `.x { ${names.map((name) => `${name}: 1px`).join('; ')} }`;
  const found = problems({ 'src/lib/x.css': css, 'src/lib/Panel.svelte': null }, names);
  assertOne(found, `(d) The list has ${OLD_NAMES_MAX + 1} names`, 'only gets shorter');
});

test('(e) fails for a color token that has no dark value', () => {
  const light = CORE.replace('--c-space-4: 1rem;', '--c-space-4: 1rem; --c-color-wrong: #7f1d1d;');
  assertOne(
    problems({ 'src/tokens/core.css': light }),
    'src/tokens/core.css: (e) The color token --c-color-wrong has no dark value.',
    'for a dark device',
    'and for the choice "Dark"',
  );
});

test('(e) fails for a token that only 1 of the 2 dark blocks has', () => {
  const noChoice = CORE.replace(":root[data-theme='dark'] {\n  --c-color-ok: #dcfce7;\n}", '');
  assert.notEqual(noChoice, CORE);
  assertOne(
    problems({ 'src/tokens/core.css': noChoice }),
    'src/tokens/core.css: (e) The 2 dark blocks differ: --c-color-ok has a value only for a dark device',
  );
  // Also a token that is not a color: the 2 lists must be equal.
  const shadow = CORE.replace(
    ":root[data-theme='dark'] {",
    ":root[data-theme='dark'] {\n  --c-elev-card: none;",
  );
  assert.notEqual(shadow, CORE);
  assertOne(
    problems({ 'src/tokens/core.css': shadow }),
    '(e) The 2 dark blocks differ: --c-elev-card has a value only for the choice "Dark"',
  );
});

test('(e) fails if the 2 dark blocks of a token file differ', () => {
  const skin = SKIN.replace(
    "[data-theme='dark'] {\n  --s-color-accent: #93c5fd;",
    "[data-theme='dark'] {\n  --s-color-accent: #93c5fe;",
  );
  assert.notEqual(skin, SKIN);
  assertOne(
    problems({ 'src/tokens/skin-te.css': skin }),
    'src/tokens/skin-te.css: (e) The 2 dark blocks differ: --s-color-accent is #93c5fd',
    '#93c5fe',
  );
});

test('(e) fails for a dark value of a token that has no light value', () => {
  const core = CORE.replace(
    /--c-color-ok: #dcfce7;/g,
    '--c-color-ok: #dcfce7; --c-color-focus: #ffcb52;',
  );
  assertOne(problems({ 'src/tokens/core.css': core }), '(e) --c-color-focus has a dark value');
});

test('(e) does not ask for a dark value of a token that is not a color', () => {
  // --c-space-4, --s-layout-path-columns and --s-script-font have one value.
  assert.deepEqual(problems(), []);
});

test('(e) does not read a forced-colors block as a dark block', () => {
  const core = `${CORE}\n@media (forced-colors: active) {\n  :root, :root[data-theme='dark'] {\n    --c-color-ok: CanvasText;\n  }\n}\n`;
  assert.deepEqual(problems({ 'src/tokens/core.css': core }), []);
});

test('a comment is not a use', () => {
  const css = '/* --fill: red; var(--accent) */\n.x { /* var(--c-space-9) */ color: red; }';
  assert.deepEqual(problems({ 'src/lib/x.css': css }), []);
  const svelte =
    '<style>\n  /* The header (--head-keys: 1 row). var(--gone) */\n  p { color: red; }\n</style>';
  assert.deepEqual(problems({ 'src/lib/X.svelte': svelte }), []);
});

test('a command option in a script is not a custom property', () => {
  const code =
    "const args = ['--mode', 'e2e'];\nconst map = { '--bead': 1 };\nlet n = 3;\nconst m = n ? --n : 0;";
  assert.deepEqual(problems({ 'e2e/x.ts': code }), []);
});

test('only style, markup and script files are read', () => {
  assert.deepEqual(
    problems({ 'public/notes.txt': 'var(--accent)', 'public/a.png': '--fill: red' }),
    [],
  );
});

test('cssRules gives each rule its selector, its at-rules and its declarations', () => {
  const rules = cssRules(`
.a, .b { --x: clamp(
    1px,
    2px
  ); color: red; --y: 'a;b{c}' }
@media (min-width: 48rem) {
  .c { --z: 1 }
  @supports (gap: 1px) { .d { --w: 2; } }
}`);
  assert.deepEqual(
    rules.map(({ selector, at, declarations }) => [
      selector,
      at,
      declarations.map(({ name, value }) => `${name}=${value}`),
    ]),
    [
      ['.a, .b', [], ['--x=clamp( 1px, 2px )', "--y='a;b{c}'"]],
      ['.c', ['@media (min-width: 48rem)'], ['--z=1']],
      ['.d', ['@media (min-width: 48rem)', '@supports (gap: 1px)'], ['--w=2']],
    ],
  );
});

test('customProperties gives the line of each use', () => {
  const { found } = customProperties(
    'src/lib/X.svelte',
    '<script>\n  el.style.setProperty("--a", "1");\n</script>\n<p style:--b="2" style="--c: 3"></p>\n<style>\n  p {\n    --d: var(--e);\n  }\n</style>',
  );
  assert.deepEqual(found.map(({ name, kind, line }) => `${name} ${kind} ${line}`).sort(), [
    '--a set 2',
    '--b set 4',
    '--c set 4',
    '--d set 7',
    '--e read 7',
  ]);
});

test('parseOldNames skips comments and empty lines', () => {
  assert.deepEqual(parseOldNames('# old names\n--cap\r\n\n  --gap  \n# end\n'), ['--cap', '--gap']);
});

function repository(files) {
  const root = mkdtempSync(join(tmpdir(), 'ot-token-names-'));
  for (const [path, text] of Object.entries(files)) {
    mkdirSync(dirname(join(root, path)), { recursive: true });
    writeFileSync(join(root, path), text);
  }
  return root;
}

const inWeb = (files) =>
  Object.fromEntries(Object.entries(files).map(([path, text]) => [`apps/web/${path}`, text]));

test('the command passes for a good repository and prints the counts', () => {
  const root = repository({
    ...inWeb(GOOD),
    'apps/web/e2e/a.spec.ts': 'export {};',
    'apps/web/public/theme.js': '// no custom property',
    'scripts/token-names-old.txt': '# old\n--panel\n--rows\n',
  });
  try {
    const run = spawnSync(process.execPath, [script, root], { encoding: 'utf8' });
    assert.equal(run.status, 0, run.stderr);
    assert.match(
      run.stdout,
      /The token names pass: 8 files of apps\/web, 2 token files, 2 old private names\./,
    );
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
});

test('the command fails with the path of each problem', () => {
  const root = repository({
    ...inWeb(GOOD),
    'apps/web/src/tokens/skin-te.css': SKIN.replace(
      '--s-layout-path-columns: 2;',
      '--c-color-focus: #0b6b74;',
    ),
    'apps/web/e2e/a.spec.ts': "const v = getComputedStyle(el).getPropertyValue('--s-color-gone');",
    'apps/web/public/theme.js': '// no custom property',
    'scripts/token-names-old.txt': '--panel\n--rows\n--cap\n',
  });
  try {
    const run = spawnSync(process.execPath, [script, root], { encoding: 'utf8' });
    assert.equal(run.status, 1);
    assert.match(run.stderr, /^apps\/web\/src\/tokens\/skin-te\.css:5: \(b\) --c-color-focus/m);
    assert.match(run.stderr, /^apps\/web\/e2e\/a\.spec\.ts:1: \(a\) --s-color-gone/m);
    assert.match(run.stderr, /^scripts\/token-names-old\.txt: \(d\) --cap has no use/m);
    assert.match(run.stderr, /3 problems\. See docs\/building\.md, "Token name check"\./);
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
});
