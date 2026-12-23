// The name check of the design tokens (ADR-0021, section 4; docs/building.md, "Token name check").
// A design token is a CSS custom property `--<c|s|f>-<group>-<role>[-<variant>]`. The letter is
// the owner: `c` core, `s` language skin, `f` festival skin. Only a token file of the owner sets a
// token: apps/web/src/tokens/core.css (`c`) or apps/web/src/tokens/skin-<id>.css (`s`).
//
// The check reads apps/web: `src`, `e2e`, `public` and `index.html`. It finds a custom property in
// a declaration, in `var()`, in a Svelte `style:--x` directive, in `setProperty` and in
// `getPropertyValue`. It fails in these cases:
//   (a) A `--c-`, `--s-` or `--f-` name is read, and no token file declares it.
//   (b) A token file declares a name of another owner, or a name that does not obey the name rule.
//   (c) A file outside the token folder sets a token.
//   (d) Another custom property does not start with `--_`, and it is not in
//       scripts/token-names-old.txt. That list holds the old private names. It only gets shorter.
//   (e) A color token has no dark value, or the 2 dark blocks of a token file differ.
// It needs no build and no `npm ci`.
//
//   node scripts/check-token-names.mjs [repository root]
import { readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

// The groups of the design standard. `motif` is not here: a motif is the id of a drawing file,
// not a custom property.
export const GROUPS = [
  'color',
  'type',
  'script',
  'space',
  'size',
  'shape',
  'elev',
  'layout',
  'icon',
  'motion',
  'ease',
];
// The group and the role are 1 part each. The variant is 1 part or 2 parts.
const TOKEN_NAME = new RegExp(`^--[csf]-(${GROUPS.join('|')})(-[a-z0-9]+){1,3}$`);
const TOKEN_PREFIX = /^--[csf]-/;
const OLD_NAME = /^--[A-Za-z][A-Za-z0-9_-]*$/;
/**
 * The count of old private names when the check was added (bead OtherTongue-cdta.10). A new
 * private property gets a `--_` name, so the list never needs a new line.
 */
export const OLD_NAMES_MAX = 29;

export const TOKEN_FOLDER = 'src/tokens/';
const SCANNED = /\.(css|svelte|ts|js|mjs|cjs|html|svg)$/;

/** The owner letter of a token file, from its path in apps/web. Undefined: not a token file. */
export function tokenFileOwner(path) {
  if (!path.startsWith(TOKEN_FOLDER) || !path.endsWith('.css')) return undefined;
  const name = path.slice(TOKEN_FOLDER.length);
  if (name === 'core.css') return 'c';
  if (/^skin-[a-z0-9-]+\.css$/.test(name)) return 's';
  return '?';
}

const blank = (text) => text.replace(/[^\n]/g, ' ');
/** CSS comments become spaces, so that each index and each line number stays the same. */
const withoutCssComments = (css) => css.replace(/\/\*[\s\S]*?\*\//g, blank);
const lineOf = (text, index) => text.slice(0, index).split('\n').length;

/**
 * The rules of a style sheet that has no comments. Each rule has its selector, the at-rules
 * around it (`at`) and its custom property declarations with their index in `css`.
 */
export function cssRules(css) {
  const rules = [];
  const open = [];
  let start = 0;
  const declaration = (end) => {
    const match = /^(\s*)(--[A-Za-z0-9_-]+)\s*:([\s\S]*)$/.exec(css.slice(start, end));
    if (match && open.length > 0) {
      open.at(-1).declarations.push({
        name: match[2],
        value: match[3].replace(/\s+/g, ' ').trim(),
        index: start + match[1].length,
      });
    }
  };
  for (let i = 0; i < css.length; i += 1) {
    const char = css[i];
    if (char === '"' || char === "'") {
      // A string can hold `;`, `{` and `}`.
      const end = css.indexOf(char, i + 1);
      i = end === -1 ? css.length : end;
    } else if (char === '{') {
      open.push({ prelude: css.slice(start, i).replace(/\s+/g, ' ').trim(), declarations: [] });
      start = i + 1;
    } else if (char === ';') {
      declaration(i);
      start = i + 1;
    } else if (char === '}') {
      // The last declaration of a rule needs no `;`.
      declaration(i);
      const rule = open.pop();
      if (rule && !rule.prelude.startsWith('@')) {
        rules.push({
          selector: rule.prelude,
          at: open.map((outer) => outer.prelude).filter((prelude) => prelude.startsWith('@')),
          declarations: rule.declarations,
        });
      }
      start = i + 1;
    }
  }
  return rules;
}

/**
 * Each custom property that a file sets or reads: `{ name, line, kind }`. `kind` is `set` or
 * `read`. Also the rules of each style sheet in the file.
 */
export function customProperties(path, text) {
  const found = [];
  const rules = [];
  const add = (kind, name, index) => found.push({ name, kind, line: lineOf(text, index) });
  const each = (source, pattern, kind, offset = 0) => {
    for (const match of source.matchAll(pattern)) {
      add(kind, match[1], offset + match.index + match[0].indexOf(match[1]));
    }
  };
  /** A style sheet that starts at `offset` in the file. */
  const sheet = (css, offset) => {
    const plain = withoutCssComments(css);
    for (const rule of cssRules(plain)) {
      rules.push(rule);
      for (const { name, index } of rule.declarations) add('set', name, offset + index);
    }
  };

  let code = text;
  if (path.endsWith('.css')) {
    sheet(text, 0);
    code = withoutCssComments(text);
  } else if (/\.(svelte|html|svg)$/.test(path)) {
    // The style elements are style sheets. The other text is markup and script.
    code = text.replace(/(<style\b[^>]*>)([\s\S]*?)(<\/style>)/g, (all, head, css, tail, index) => {
      sheet(css, index + head.length);
      // `var()` in a comment of a style element is not a use.
      return head + withoutCssComments(css) + tail;
    });
    // A Svelte directive `style:--x={...}` and a `style` attribute set a property.
    each(code, /\bstyle:(--[A-Za-z0-9_-]+)/g, 'set');
    for (const match of code.matchAll(/\bstyle\s*=\s*(["'])([\s\S]*?)\1/g)) {
      const at = match.index + match[0].indexOf(match[2]);
      each(match[2], /(?:^|[;\s])(--[A-Za-z0-9_-]+)\s*:/g, 'set', at);
    }
  }
  each(code, /\bsetProperty\(\s*["'`](--[A-Za-z0-9_-]+)["'`]/g, 'set');
  each(code, /\bgetPropertyValue\(\s*["'`](--[A-Za-z0-9_-]+)["'`]/g, 'read');
  each(code, /\bvar\(\s*(--[A-Za-z0-9_-]+)/g, 'read');
  return { found, rules };
}

/** The dark rules of a token file: for a dark device, and for the choice "Dark". */
function darkLists(rules) {
  const device = new Map();
  const choice = new Map();
  const base = new Map();
  for (const rule of rules) {
    const media = rule.at.join(' ');
    let list = base;
    if (/prefers-color-scheme:\s*dark/.test(media)) list = device;
    else if (/forced-colors/.test(media)) continue;
    else if (/\[data-theme=(["'])dark\1\]/.test(rule.selector)) list = choice;
    for (const { name, value } of rule.declarations) list.set(name, value.toLowerCase());
  }
  return { base, device, choice };
}

/**
 * The problems of the token names. `files` are `{ path, text }` with a path in apps/web that has
 * forward slashes. `oldNames` are the lines of scripts/token-names-old.txt.
 */
export function checkTokenNames({ files, oldNames }) {
  const problems = [];
  const declared = new Set();
  const used = new Set();
  const scans = files
    .filter(({ path }) => SCANNED.test(path))
    .map(({ path, text }) => ({
      path,
      owner: tokenFileOwner(path),
      ...customProperties(path, text),
    }));

  for (const { path, owner, found, rules } of scans) {
    if (owner === undefined) continue;
    if (owner === '?') {
      problems.push(
        `${path}: (b) The check does not know the owner of this token file. A token file is core.css or skin-<id>.css.`,
      );
      continue;
    }
    /** The names that case (b) refuses. Case (e) does not report them a second time. */
    const refused = new Set();
    for (const { name, kind, line } of found) {
      if (kind !== 'set') continue;
      declared.add(name);
      if (!TOKEN_NAME.test(name) || name[2] !== owner) refused.add(name);
      if (!TOKEN_NAME.test(name)) {
        problems.push(
          `${path}:${line}: (b) ${name} does not obey the name rule: --<c|s|f>-<group>-<role>[-<variant>], lowercase, at most 4 parts after the letter, with a group of the design standard.`,
        );
      } else if (name[2] !== owner) {
        problems.push(
          `${path}:${line}: (b) ${name} is a token of another owner. This file sets only --${owner}-* tokens.`,
        );
      }
    }

    const { base, device, choice } = darkLists(rules);
    const DEVICE = 'a dark device (@media (prefers-color-scheme: dark))';
    const CHOICE = `the choice "Dark" ([data-theme='dark'])`;
    for (const name of base.keys()) {
      if (refused.has(name) || !/^--[csf]-color-/.test(name)) continue;
      if (!device.has(name) && !choice.has(name)) {
        problems.push(
          `${path}: (e) The color token ${name} has no dark value. Give it a value for ${DEVICE} and for ${CHOICE}.`,
        );
      }
    }
    for (const name of new Set([...device.keys(), ...choice.keys()])) {
      if (refused.has(name)) continue;
      if (!base.has(name)) {
        problems.push(`${path}: (e) ${name} has a dark value, but no value in the light theme.`);
      } else if (device.has(name) !== choice.has(name)) {
        problems.push(
          `${path}: (e) The 2 dark blocks differ: ${name} has a value only for ${device.has(name) ? DEVICE : CHOICE}.`,
        );
      } else if (device.get(name) !== choice.get(name)) {
        problems.push(
          `${path}: (e) The 2 dark blocks differ: ${name} is ${device.get(name)} for a dark device and ${choice.get(name)} for the choice "Dark".`,
        );
      }
    }
  }

  const old = new Set(oldNames);
  for (const { path, owner, found } of scans) {
    for (const { name, kind, line } of found) {
      const place = `${path}:${line}`;
      if (TOKEN_PREFIX.test(name)) {
        if (kind === 'set' && owner === undefined) {
          problems.push(
            `${place}: (c) ${name} is a token. Only a token file in ${TOKEN_FOLDER} sets a token. A component sets only private properties (--_*).`,
          );
        } else if (kind === 'read' && !declared.has(name)) {
          problems.push(`${place}: (a) ${name} is read, but no token file declares it.`);
        }
      } else if (owner !== undefined && kind === 'set') {
        // Case (b) has this name.
      } else if (!name.startsWith('--_')) {
        used.add(name);
        if (!old.has(name)) {
          problems.push(
            `${place}: (d) ${name} is not a token, and it is not a private property (--_*). It is not in scripts/token-names-old.txt.`,
          );
        }
      }
    }
  }

  const list = 'scripts/token-names-old.txt';
  for (const name of old) {
    if (!OLD_NAME.test(name) || TOKEN_PREFIX.test(name) || name.startsWith('--_')) {
      problems.push(`${list}: (d) ${name} is not an old private name.`);
    } else if (!used.has(name)) {
      problems.push(`${list}: (d) ${name} has no use. Remove it from the list.`);
    }
  }
  if (old.size !== oldNames.length) problems.push(`${list}: (d) A name is in the list 2 times.`);
  if (old.size > OLD_NAMES_MAX) {
    problems.push(
      `${list}: (d) The list has ${old.size} names. The limit is ${OLD_NAMES_MAX}: the list only gets shorter. Give a new private property a name that starts with --_.`,
    );
  }
  return problems;
}

/** The names of a list file: one name on each line. A line that starts with `#` is a comment. */
export function parseOldNames(text) {
  return text
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter((line) => line && !line.startsWith('#'));
}

/** The files of apps/web that the check reads. */
export function repositoryFiles(root = fileURLToPath(new URL('../', import.meta.url))) {
  const web = join(root, 'apps', 'web');
  const files = [{ path: 'index.html', text: readFileSync(join(web, 'index.html'), 'utf8') }];
  for (const folder of ['src', 'e2e', 'public']) {
    for (const entry of readdirSync(join(web, folder), { recursive: true, withFileTypes: true })) {
      if (!entry.isFile() || !SCANNED.test(entry.name)) continue;
      const full = join(entry.parentPath, entry.name);
      const path = full.slice(web.length + 1).replaceAll('\\', '/');
      files.push({ path, text: readFileSync(full, 'utf8') });
    }
  }
  return {
    files,
    oldNames: parseOldNames(readFileSync(join(root, 'scripts', 'token-names-old.txt'), 'utf8')),
  };
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  // The tests give the root of a temporary repository.
  const input = repositoryFiles(process.argv[2]);
  const problems = checkTokenNames(input);
  if (problems.length > 0) {
    // A path of the list file is from the repository root. Each other path is in apps/web.
    for (const problem of problems) {
      console.error(problem.startsWith('scripts/') ? problem : `apps/web/${problem}`);
    }
    console.error(`${problems.length} problems. See docs/building.md, "Token name check".`);
    process.exit(1);
  }
  const tokens = input.files.filter(({ path }) => tokenFileOwner(path) !== undefined).length;
  console.log(
    `The token names pass: ${input.files.length} files of apps/web, ${tokens} token files, ${input.oldNames.length} old private names.`,
  );
}
