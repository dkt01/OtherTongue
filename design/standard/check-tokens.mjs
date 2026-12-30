// Check: the reference page (design/standard/index.html) against the tables of the design standard
// (docs/design-standard/). The standard is the source. The page is a view of it.
//
// Run from the root of the repository: node design/standard/check-tokens.mjs
//
// The script reads files only. It writes no file and it starts no browser. It ends with exit
// code 1 if the page and the standard differ. The README of this folder gives the checks that
// need a browser.
import fs from 'node:fs';
import { fileURLToPath } from 'node:url';

const ROOT = fileURLToPath(new URL('../../', import.meta.url));
const STD = ROOT + 'docs/design-standard/';
const PAGE = ROOT + 'design/standard/index.html';
const MOCKUPS = ROOT + 'design/OtherTongue-cdta.1/';
const DRAWINGS = ROOT + 'design/OtherTongue-cdta.34/';

// ---- 1. Read the tables of the standard.

const clean = (s) =>
  s
    .trim()
    .replace(/^`([^`]*)`$/, '$1')
    .trim();

/** Each markdown table of a chapter: the nearest heading, the column heads and the rows. */
function tables(rel) {
  const lines = fs.readFileSync(STD + rel, 'utf8').split(/\r?\n/);
  const out = [];
  let heading = '';
  for (let i = 0; i < lines.length; i++) {
    const h = /^#{1,6}\s+(.*)$/.exec(lines[i]);
    if (h) heading = h[1].trim();
    if (lines[i].startsWith('|') && /^\|\s*-{3}/.test(lines[i + 1] || '')) {
      const cells = (l) =>
        l
          .replace(/^\|/, '')
          .replace(/\|\s*$/, '')
          .split('|')
          .map(clean);
      const heads = cells(lines[i]);
      const rows = [];
      let j = i + 2;
      for (; j < lines.length && lines[j].startsWith('|'); j++) rows.push(cells(lines[j]));
      out.push({ file: rel, heading, heads, rows });
      i = j - 1;
    }
  }
  return out;
}

/** The one table below a heading. `firstHead` selects between 2 tables of the same heading. */
function table(rel, heading, firstHead) {
  const found = tables(rel).filter(
    (x) =>
      x.heading === heading &&
      (!firstHead || x.heads.join('|') === firstHead || x.heads[0] === firstHead),
  );
  if (found.length !== 1) {
    throw new Error(
      `${rel}: ${found.length} tables for heading "${heading}" (${firstHead || 'any'})`,
    );
  }
  return found[0];
}

const isToken = (s) => /^--[a-z0-9-]+$/.test(s);
const SYSTEM_COLOR = /^(Canvas|CanvasText|Highlight|HighlightText|ButtonFace)$/;

/** The standard as data. Each value is the text of its table cell. */
function standard() {
  const S = {
    core: {},
    coreDark: {},
    forced: {},
    colorRows: [],
    skins: {},
    festivals: {},
    pairs: [],
    ratios: [],
  };

  // Color tokens: owner, forced-colors value, use. Values of the core colors.
  for (const [name, owner, light, dark, forced, use] of table('color/README.md', 'Color tokens')
    .rows) {
    S.colorRows.push({ name, owner, light, dark, forced, use });
    if (owner === 'Core') {
      S.core[name] = light;
      S.coreDark[name] = dark;
    }
    if (SYSTEM_COLOR.test(forced)) S.forced[name] = forced;
  }

  // Type for Latin text, and the top sizes of script text.
  for (const h of ['Font', 'Sizes', 'Line heights', 'Weights']) {
    for (const r of table('type.md', h).rows) S.core[r[0]] = r[1];
  }
  for (const r of table('type.md', 'Script sizes').rows) {
    if (r[0].startsWith('--c-')) S.core[r[0]] = r[1];
  }

  // Space, size, shape, elevation, layout, icons.
  for (const h of ['Space', 'Size', 'Shape', 'Icons']) {
    for (const r of table('tokens.md', h).rows) S.core[r[0]] = r[1];
  }
  for (const r of table('tokens.md', 'Elevation').rows) {
    S.core[r[0]] = r[1];
    S.forced[r[0]] = r[2];
  }
  for (const r of table('tokens.md', 'Layout').rows) {
    if (r[0].startsWith('--c-')) S.core[r[0]] = r[1];
  }

  // Motion and easing.
  for (const t of tables('motion.md').filter((x) => x.heading === 'Motion tokens')) {
    for (const r of t.rows) S.core[r[0]] = r[1];
  }

  // Telugu skin.
  const te = { color: {}, dark: {}, script: {}, columns: null };
  for (const [name, light, dark] of table('skins/telugu.md', 'Palette', 'Token|Light|Dark').rows) {
    te.color[name] = light;
    te.dark[name] = dark;
  }
  for (const r of table('skins/telugu.md', 'Script type').rows) {
    te.script[r[0]] = r[1].replace(/\s*\(.*\)$/, '');
  }
  for (const r of table('skins/telugu.md', 'Telugu skin').rows) {
    if (r[0].includes('--s-layout-path-columns')) te.columns = r[1];
  }
  S.skins.te = te;

  // The 4 sample skins.
  const names = ['Hindi', 'Tamil', 'Japanese', 'Spanish'];
  const facts = table('skins/outlines.md', 'Facts of the 4 outlines');
  const ids = facts.rows.find((r) => r[0] === 'Skin id').slice(1);
  const columns = facts.rows.find((r) => r[0] === 'Tile columns on a phone').slice(1);
  ids.forEach((id, k) => {
    S.skins[id] = { color: {}, dark: {}, script: {}, columns: columns[k] };
  });
  const palettes = table('skins/outlines.md', 'Palettes');
  names.forEach((n, k) => {
    if (palettes.heads[1 + 2 * k] !== `${n} light` || palettes.heads[2 + 2 * k] !== `${n} dark`) {
      throw new Error('outlines.md: palette columns moved');
    }
    for (const r of palettes.rows) {
      S.skins[ids[k]].color[r[0]] = clean(r[1 + 2 * k]);
      S.skins[ids[k]].dark[r[0]] = clean(r[2 + 2 * k]);
    }
  });
  const scripts = table('skins/outlines.md', 'Script type', 'Token');
  names.forEach((n, k) => {
    if (scripts.heads[1 + k] !== n) throw new Error('outlines.md: script columns moved');
    for (const r of scripts.rows) {
      S.skins[ids[k]].script[r[0]] = clean(r[1 + k]).replace(/\s*\(.*\)$/, '');
    }
  });
  // "Device fonts": the stacks are in the table below the script type table.
  for (const r of table('skins/outlines.md', 'Script type', 'Language').rows) {
    const k = names.indexOf(r[0]);
    if (k < 0 || S.skins[ids[k]].script['--s-script-font'] !== 'Device fonts') {
      throw new Error('outlines.md: font stack for a language that has no "Device fonts"');
    }
    S.skins[ids[k]].script['--s-script-font'] = r[1];
  }
  for (const id of ids) {
    const font = S.skins[id].script['--s-script-font'];
    if (font === 'Device fonts') throw new Error(`outlines.md: no device font stack for ${id}`);
    if (isToken(font)) S.skins[id].script['--s-script-font'] = `var(${font})`;
  }

  // Festival skins of Telugu.
  for (const [skin, name, light, dark] of table('skins/telugu.md', 'Colors of the drawn skins')
    .rows) {
    S.festivals[skin] ??= { color: {}, dark: {} };
    S.festivals[skin].color[name] = light;
    S.festivals[skin].dark[name] = dark;
  }
  // The choice of each festival skin: `sankranti-b` is option B of the design files.
  S.choices = table('skins/telugu.md', 'Drawings of the drawn skins', 'Skin').rows.map((r) => r[1]);

  // Pairs, and the ratios of the Telugu palette.
  for (const r of table('color/pairs.md', 'The list').rows) {
    S.pairs.push({ no: Number(r[0]), fg: r[1], bg: r[2], use: r[3], kind: r[4], least: r[5] });
  }
  for (const r of table('skins/telugu.md', 'Ratios').rows) {
    S.ratios.push({ no: Number(r[0]), use: r[1], light: r[2], dark: r[3] });
  }

  for (const k of Object.keys(S.core)) {
    if (!isToken(k)) throw new Error('not a token name: ' + k);
  }
  return S;
}

/** WCAG 2.x contrast ratio of 2 hex colors (color/pairs.md, "How to compute a ratio"). */
function ratio(a, b) {
  const luminance = (hex) => {
    const v = [1, 3, 5]
      .map((i) => parseInt(hex.slice(i, i + 2), 16) / 255)
      .map((c) => (c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4));
    return 0.2126 * v[0] + 0.7152 * v[1] + 0.0722 * v[2];
  };
  const [l1, l2] = [luminance(a), luminance(b)].sort((x, y) => y - x);
  return (l1 + 0.05) / (l2 + 0.05);
}

// ---- 2. Read the page.

const S = standard();
const html = fs.readFileSync(PAGE, 'utf8');
const css = /<style>([\s\S]*?)<\/style>/.exec(html)[1];
const cssNoComments = css.replace(/\/\*[\s\S]*?\*\//g, '');
const problems = [];
const counts = {};
const bad = (m) => problems.push(m);
const tally = (k, n = 1) => (counts[k] = (counts[k] || 0) + n);

/** The style sheet as rules: { media, sel, decl }. */
function rules(text) {
  const out = [];
  const declarations = (body) =>
    Object.fromEntries(
      body
        .split(';')
        .map((d) => d.trim())
        .filter(Boolean)
        .map((d) => [d.slice(0, d.indexOf(':')).trim(), d.slice(d.indexOf(':') + 1).trim()]),
    );
  const walk = (s, media) => {
    let i = 0;
    while (i < s.length) {
      const open = s.indexOf('{', i);
      if (open < 0) break;
      const sel = s.slice(i, open).trim();
      let depth = 1;
      let j = open + 1;
      for (; j < s.length && depth; j++) depth += s[j] === '{' ? 1 : s[j] === '}' ? -1 : 0;
      const body = s.slice(open + 1, j - 1);
      if (/^@(media|container|supports)/.test(sel)) walk(body, sel);
      else if (!/^@keyframes/.test(sel)) out.push({ media, sel, decl: declarations(body) });
      i = j;
    }
  };
  walk(text, '');
  return out;
}

const R = rules(cssNoComments);
const norm = (v) => String(v).replace(/\s+/g, ' ').trim();
const one = (sel, media = '') => {
  const hit = R.filter((r) => r.sel === sel && r.media === media);
  if (hit.length !== 1) {
    bad(`style sheet: ${hit.length} rules for "${sel}"${media ? ' in ' + media : ''}, expected 1`);
    return {};
  }
  return hit[0].decl;
};
/** The public tokens of a rule. A private property (--_name) is not a token. */
const pub = (decl) => Object.fromEntries(Object.entries(decl).filter(([k]) => /^--[csf]-/.test(k)));

function same(where, got, want) {
  const g = pub(got);
  for (const [k, v] of Object.entries(want)) {
    tally('values compared');
    if (!(k in g)) bad(`${where}: ${k} is not on the page`);
    else if (norm(g[k]) !== norm(v)) {
      bad(`${where}: ${k} is "${g[k]}" on the page and "${v}" in the standard`);
    }
  }
  for (const k of Object.keys(g)) {
    if (!(k in want)) bad(`${where}: ${k} is on the page and not in the standard`);
  }
}

const DARK = '@media (prefers-color-scheme: dark)';
const FORCED = '@media (forced-colors: active)';

// ---- 3. Core, theme, skins, festivals, forced colors: each value.

same('core (:root)', one(':root'), S.core);
same('core dark, device setting', one(":root:not([data-theme='light'])", DARK), S.coreDark);
same('core dark, data-theme', one(":root[data-theme='dark']"), S.coreDark);
for (const [id, s] of Object.entries(S.skins)) {
  const sel = `:root[data-skin='${id}']`;
  same(`skin ${id}, light`, one(sel), { '--s-layout-path-columns': s.columns, ...s.color });
  same(`skin ${id}, dark, device setting`, one(`${sel}:not([data-theme='light'])`, DARK), s.dark);
  same(`skin ${id}, dark, data-theme`, one(`${sel}[data-theme='dark']`), s.dark);
  same(`skin ${id}, script type`, one(`:lang(${id})`), s.script);
}
for (const [id, f] of Object.entries(S.festivals)) {
  const sel = `:root[data-skin='te'][data-festival='${id}']`;
  same(`festival ${id}, light`, one(sel), f.color);
  same(
    `festival ${id}, dark, device setting`,
    one(`${sel}:not([data-theme='light'])`, DARK),
    f.dark,
  );
  same(`festival ${id}, dark, data-theme`, one(`${sel}[data-theme='dark']`), f.dark);
}
same(
  'forced colors',
  one(':root', FORCED),
  Object.fromEntries(Object.entries(S.forced).map(([k, v]) => [k, `${v} !important`])),
);

// ---- 4. Only a layer rule sets a token. Each var() names a token of the standard.
// The forced-colors block is the last block.

const known = new Set([
  ...Object.keys(S.core),
  ...Object.keys(S.skins.te.color),
  '--s-layout-path-columns',
  ...Object.keys(S.skins.te.script),
  '--f-color-1',
  '--f-color-2',
  '--f-color-3',
]);
const CORE_RULES = new Set([
  ':root',
  ":root:not([data-theme='light'])",
  ":root[data-theme='dark']",
]);
const SKIN_RULE =
  /^:root\[data-skin='[a-z]+'\](\[data-festival='[a-z0-9-]+'\])?(:not\(\[data-theme='light'\]\)|\[data-theme='dark'\])?$/;
const SCRIPT_RULE = /^:lang\([a-z]+\)$/;
const HEX_COLOR = /#[0-9a-fA-F]{3,8}\b/;
// The one color as a number outside a token: the fallback of the scrim for an older browser
// (components/feedback.md, "Sheet and side panel", rule 7). Only a ::backdrop rule can have it,
// and each read of the scrim in a ::backdrop rule must have a fallback.
const SCRIM_FALLBACK = `var(--c-color-scrim, ${S.core['--c-color-scrim']})`;
const SCRIM_NO_FALLBACK = /var\(\s*--c-color-scrim\s*\)/;
// Script text takes its line height from the skin (type.md, "Line height of large script text").
// A drawing of one letter is not text to read.
const SCRIPT_WORD_RULE = /\.word\b|\.head\b|\[lang\b/;
const LETTER_DRAWINGS = new Set(['.logo > [lang]']);
for (const r of R) {
  const lineHeight = r.decl['line-height'] ?? '';
  const parts = /^[\d.]+(%|em)?$/.test(lineHeight) ? r.sel.split(',').map((s) => s.trim()) : [];
  for (const part of parts) {
    if (SCRIPT_WORD_RULE.test(part) && !LETTER_DRAWINGS.has(part)) {
      bad(`"${part}" has the line height ${lineHeight}: script text uses --s-script-leading`);
    }
  }
  const names = Object.keys(pub(r.decl));
  const isLayerRule = CORE_RULES.has(r.sel) || SKIN_RULE.test(r.sel) || SCRIPT_RULE.test(r.sel);
  if (names.length && !isLayerRule) {
    bad(`"${r.sel}" sets ${names.join(', ')}: only a layer rule sets a token`);
  }
  // A component has no color as a number: a hex color is only in the value of a token.
  const isBackdrop = r.sel.includes('::backdrop');
  for (const [k, v] of Object.entries(r.decl)) {
    const rest = isBackdrop ? v.replaceAll(SCRIM_FALLBACK, '') : v;
    if (HEX_COLOR.test(rest) && !/^--[csf]-/.test(k)) {
      bad(`"${r.sel}" has a color as a number: ${k}: ${v}`);
    }
    if (isBackdrop && SCRIM_NO_FALLBACK.test(v)) {
      bad(`"${r.sel}" reads --c-color-scrim with no fallback value: ${k}: ${v}`);
    }
  }
}
// A side padding that does not grow with the text is min(<space token>, <px>): the px value is
// the value of the token at 100% text (type.md, "Large text and 200%").
for (const m of cssNoComments.matchAll(/min\(var\((--c-space-\d+)\), ([\d.]+)px\)/g)) {
  tally('padding caps');
  if (parseFloat(S.core[m[1]]) * 16 !== Number(m[2])) {
    bad(`${m[0]}: ${m[1]} is ${S.core[m[1]]}, which is not ${m[2]} px at 100% text`);
  }
}
// Each of these boxes holds a large script word, so its side padding must have that form.
const CAPPED = ['.tile', '.nextcard', '.wordcard', '.wordcard.large', '.card', '.dres', '.pbody'];
const PX_CAP = /^min\(var\(--c-space-\d+\), [\d.]+px\)$/;
const SIDE_PADDING = /^padding-(inline(-start|-end)?|left|right)$/;
const values = (v) => v.match(/(?:[^\s()]|\((?:[^()]|\([^()]*\))*\))+/g) ?? [];
for (const box of CAPPED) {
  const boxRules = R.filter((r) => r.sel.split(',').some((s) => s.trim() === box));
  const hit = boxRules.filter((r) => r.decl.padding);
  if (!hit.length) bad(`"${box}" has no padding rule`);
  for (const r of boxRules) {
    for (const k of Object.keys(r.decl).filter((x) => SIDE_PADDING.test(x))) {
      bad(`"${box}" has ${k}: give its side padding in "padding", as min(<space token>, <px>)`);
    }
  }
  for (const r of hit) {
    tally('capped boxes');
    const v = values(r.decl.padding);
    const sides = v.length === 4 ? [v[1], v[3]] : [v[1] ?? v[0]];
    if (!sides.every((s) => PX_CAP.test(s))) {
      bad(
        `"${box}" has the side padding "${sides.join(' ')}": it must be min(<space token>, <px>)`,
      );
    }
  }
}
for (const m of css.matchAll(/var\((--[csf]-[a-z0-9-]+)/g)) {
  tally('var() uses');
  if (!known.has(m[1])) bad(`var(${m[1]}): not a token of the standard`);
}
for (const m of css.matchAll(/(?<![\w-])(--(?!_)[a-z][a-z0-9-]*)\s*:/g)) {
  if (!known.has(m[1])) {
    bad(`custom property ${m[1]}: not a token of the standard and not private (--_name)`);
  }
}
const lastBlock = css.slice(css.lastIndexOf(FORCED));
let depth = 0;
let end = -1;
for (let i = lastBlock.indexOf('{'); i < lastBlock.length; i++) {
  depth += lastBlock[i] === '{' ? 1 : lastBlock[i] === '}' ? -1 : 0;
  if (depth === 0) {
    end = i;
    break;
  }
}
if (lastBlock.slice(end + 1).trim() !== '') {
  bad('the forced-colors block is not the last block of the style sheet');
}
if (/@layer|light-dark\(/.test(cssNoComments)) {
  bad('the style sheet uses @layer or light-dark(): layers.md does not permit them');
}
for (const k of ['from', 'to', 'pulse', 'fade', 'breathe']) {
  if (!new RegExp(`@keyframes ${k}\\b`).test(css)) bad(`keyframes "${k}" not on the page`);
}
if ((css.match(/@keyframes/g) || []).length !== 5) bad('the page does not have 5 keyframe sets');

// ---- 5. The rows of the page: each token of the standard has its row, with the text of the standard.

const text = (h) =>
  h
    .replace(/<[^>]+>/g, '')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&amp;/g, '&')
    .replace(/\s+/g, ' ')
    .trim();
const plain = (s) =>
  s
    .replace(/\[([^\]]+)\]\([^)]*\)/g, '$1')
    .replace(/[`*]/g, '')
    .replace(/\s+/g, ' ')
    .trim();
const pageRows = [...html.matchAll(/<li data-token="([^"]+)"[^>]*>([\s\S]*?)<\/li>/g)].map((m) => ({
  name: m[1],
  text: text(m[2]),
}));
const uses = new Map();
const put = (k, v) => uses.set(k, [...(uses.get(k) || []), v]);
const add = (file, heading, useColumn, firstHead) => {
  for (const r of table(file, heading, firstHead).rows) {
    if (/^--/.test(r[0])) put(r[0], plain(r[useColumn]));
  }
};
add('color/README.md', 'Color tokens', 5);
for (const h of ['Font', 'Sizes', 'Line heights', 'Weights', 'Script sizes']) add('type.md', h, 2);
add('type.md', 'The 5 values of a skin', 1);
for (const h of ['Space', 'Size', 'Shape', 'Layout', 'Icons']) add('tokens.md', h, 2);
add('tokens.md', 'Elevation', 3);
for (const t of tables('motion.md').filter((x) => x.heading === 'Motion tokens')) {
  for (const r of t.rows) put(r[0], plain(r[2]));
}
const seen = new Map();
for (const r of pageRows) {
  seen.set(r.name, (seen.get(r.name) || 0) + 1);
  tally('token rows');
  if (!uses.has(r.name)) bad(`row ${r.name}: not a token of the standard`);
  else if (!uses.get(r.name).some((u) => r.text.includes(u))) {
    bad(
      `row ${r.name}: the use text differs from the standard ("${uses.get(r.name).join('" or "')}")`,
    );
  }
}
for (const k of uses.keys()) if (!seen.has(k)) bad(`token ${k}: no row on the page`);
// The smallest script size has 2 rows: one in "Type" and one for each skin.
for (const [k, n] of seen) if (n !== 1 && k !== '--s-script-size-min') bad(`token ${k}: ${n} rows`);
for (const c of S.colorRows) {
  const r = pageRows.find((x) => x.name === c.name);
  if (r && !r.text.includes(`Owner: ${c.owner}`)) bad(`row ${c.name}: owner differs`);
  if (r && !r.text.includes(`Forced colors: ${plain(c.forced)}`)) {
    bad(`row ${c.name}: forced-colors value differs`);
  }
}

// ---- 6. Pairs: each row of the pair list, and each ratio of each palette of the page.

const PAIR_ROW =
  /<li data-fg="([^"]+)" data-bg="([^"]+)" data-least="([^"]+)"><span class="no">(\d+)<\/span>/g;
const pairRows = [...html.matchAll(PAIR_ROW)];
if (pairRows.length !== S.pairs.length) {
  bad(`pairs: ${pairRows.length} rows on the page, ${S.pairs.length} in the standard`);
}
for (const p of S.pairs) {
  const r = pairRows.find((x) => Number(x[4]) === p.no);
  tally('pair rows');
  if (!r || r[1] !== p.fg || r[2] !== p.bg || Number(r[3]) !== parseFloat(p.least)) {
    bad(`pair ${p.no}: differs from the standard`);
  }
}
const colorsOf = (id, dark) => ({
  ...one(':root'),
  ...(dark ? one(":root[data-theme='dark']") : {}),
  ...one(`:root[data-skin='${id}']`),
  ...(dark ? one(`:root[data-skin='${id}'][data-theme='dark']`) : {}),
});
const lowest = {};
for (const id of Object.keys(S.skins)) {
  for (const theme of ['light', 'dark']) {
    const v = colorsOf(id, theme === 'dark');
    const low = { text: 99, textPair: 0, mark: 99, markPair: 0 };
    let fails = 0;
    for (const p of S.pairs) {
      const least = parseFloat(p.least);
      const r = ratio(v[p.fg], v[p.bg]);
      tally('ratios computed');
      if (r < least) {
        fails++;
        bad(`skin ${id}, ${theme}: pair ${p.no} has ${r.toFixed(2)}:1, least ${p.least}`);
      }
      if (least === 4.5 && r < low.text) Object.assign(low, { text: r, textPair: p.no });
      if (least === 3 && r < low.mark) Object.assign(low, { mark: r, markPair: p.no });
      if (id === 'te') {
        const row = S.ratios.find((x) => x.no === p.no);
        tally('Telugu ratios compared');
        if (!row || row[theme] !== `${r.toFixed(2)}:1`) {
          bad(
            `Telugu, ${theme}: pair ${p.no} is ${r.toFixed(2)}:1 from the page colors and ${row && row[theme]} in telugu.md`,
          );
        }
      }
    }
    lowest[`${id} ${theme}`] =
      `text ${low.text.toFixed(2)}:1 (pair ${low.textPair}), mark ${low.mark.toFixed(2)}:1 (pair ${low.markPair}), ${fails} fail`;
  }
}

// ---- 7. Named motions, icons, version, and the script text of the page.

const pageText = text(html);
const motions = table('motion.md', 'Named motions').rows;
for (const m of motions) {
  tally('named motions');
  if (!pageText.includes(`${m[0]}. ${plain(m[1])}`)) bad(`named motion ${m[0]}: not on the page`);
  if (!pageText.includes(plain(m[2]))) bad(`named motion ${m[0]}: the text "What moves" differs`);
}
const playControls = html.match(/data-play="m\d+"|data-open="sheet-lang">Play motion/g) || [];
if (playControls.length < motions.length) bad('a named motion has no control that plays it');
const symbols = [...html.matchAll(/<symbol id="(i-[a-z0-9]+)"/g)].map((m) => m[1]);
if (symbols.length !== 35)
  bad(`icons: ${symbols.length} symbols, expected 34 icons and the flower`);
for (const m of html.matchAll(/href="#(i-[a-z0-9]+)"/g)) {
  if (!symbols.includes(m[1])) bad(`icon ${m[1]}: no symbol`);
}
// The festival drawings: the 3 symbols of each choice of the Telugu skin are on the page. Each one
// is an exact copy of the symbol of the design files (skins/telugu.md, "Drawings of the drawn
// skins", rule 1). The page has no other festival symbol. A <use> with an href in the markup finds
// a symbol. A <use> of a slot has no href in the markup: the script of the page makes it from the
// selected row of the festival list (data-fest and data-option). Thus each row must be a choice of
// the standard, and each choice must have one row.
const FESTIVAL_SYMBOL =
  /<symbol id="([a-z0-9-]+-(?:card|badge|tile)-[abc])"[^>]*>[\s\S]*?<\/symbol>/g;
const drawn = new Map([...html.matchAll(FESTIVAL_SYMBOL)].map((m) => [m[1], m[0]]));
const wanted = new Set();
for (const choice of S.choices) {
  const [, skin, letter] = /^(.+)-([abc])$/.exec(choice);
  if (!S.festivals[skin]) bad(`choice ${choice}: the skin has no colors in the standard`);
  const design = fs.readFileSync(`${DRAWINGS}option-${letter}.html`, 'utf8');
  for (const slot of ['card', 'badge', 'tile']) {
    const id = `${skin}-${slot}-${letter}`;
    wanted.add(id);
    tally('festival symbols');
    const source = new RegExp(`<symbol id="${id}"[^>]*>[\\s\\S]*?</symbol>`).exec(design);
    if (!source) bad(`festival symbol ${id}: not in the design files`);
    else if (drawn.get(id) !== source[0])
      bad(`festival symbol ${id}: the page differs from the design file`);
    if (
      /style=|#[0-9a-fA-F]{3,8}\b|<text|\sid=/.test(
        (drawn.get(id) ?? '').replace(/^<symbol id="[^"]+"/, ''),
      )
    ) {
      bad(`festival symbol ${id}: it has a style, a color value, a text or an inner id`);
    }
  }
}
for (const id of drawn.keys())
  if (!wanted.has(id)) bad(`festival symbol ${id}: not a choice of the standard`);
if (Object.keys(S.festivals).length !== S.choices.length)
  bad('festival skins: colors and choices differ');
for (const m of html.matchAll(/<use href="#([a-z0-9-]+-(?:card|badge|tile)-[abc])"/g)) {
  if (!drawn.has(m[1])) bad(`festival drawing ${m[1]}: no symbol`);
}
const FESTIVAL_ROW = /<li class="frow" data-fest="([^"]*)" data-option="([^"]*)"/g;
const festivalRows = [...html.matchAll(FESTIVAL_ROW)].map((m) => `${m[1]}-${m[2]}`);
if (festivalRows.length !== (html.match(/<li class="frow"/g) ?? []).length) {
  bad('festival list: a row has no data-fest or no data-option');
}
for (const row of festivalRows) {
  tally('festival rows');
  if (!S.choices.includes(row)) bad(`festival row ${row}: not a choice of the standard`);
}
for (const choice of S.choices) {
  const count = festivalRows.filter((row) => row === choice).length;
  if (count !== 1) bad(`choice ${choice}: ${count} rows in the festival list of the page`);
}
const version = /\*\*Version:\*\* (\d+) \((\d{4}-\d\d-\d\d)\)/.exec(
  fs.readFileSync(STD + 'README.md', 'utf8'),
);
if (!html.includes(`version ${version[1]} of the standard, of ${version[2]}`)) {
  bad(`the page does not show "version ${version[1]} ... ${version[2]}"`);
}
// Each run of Telugu, Devanagari, Tamil or Japanese text on the page is in the standard or in the
// mockups of bead OtherTongue-cdta.1. The page adds no word of its own.
const chapters = fs
  .readdirSync(STD, { recursive: true })
  .filter((f) => String(f).endsWith('.md'))
  .map((f) => fs.readFileSync(STD + f, 'utf8'));
const mockups = ['option-b.html', 'option-b-system.html'].map((f) =>
  fs.readFileSync(MOCKUPS + f, 'utf8'),
);
const sources = [...chapters, ...mockups].join('\n');
const body = html.slice(html.indexOf('<body>'), html.indexOf('<script>'));
const SCRIPT_TEXT =
  />([^<]*[\p{Script=Telugu}\p{Script=Devanagari}\p{Script=Tamil}\p{Script=Hiragana}\p{Script=Katakana}\p{Script=Han}][^<]*)</gu;
for (const m of new Set([...body.matchAll(SCRIPT_TEXT)].map((x) => x[1].trim()))) {
  tally('script texts');
  if (!sources.includes(m)) bad(`script text "${m}": not in the standard and not in the mockups`);
}
if (/\sstyle="/.test(html)) bad('the page has a style attribute');
if (/(src|href)="(https?:)?\/\//.test(html) || /@import|url\(/.test(css)) {
  bad('the page names an outside file');
}
const bytes = fs.statSync(PAGE).size;
if (bytes >= 500_000) bad(`the page has ${bytes} bytes: the limit is 500 KB`);

// ---- 8. Result.

console.log('counts:', JSON.stringify(counts));
console.log('lowest ratios and failed pairs, from the colors of the page:');
console.log(JSON.stringify(lowest, null, 1));
console.log('page bytes:', bytes);
if (problems.length) {
  console.log(`FAIL: ${problems.length} differences`);
  for (const p of problems.slice(0, 60)) console.log(' - ' + p);
  process.exit(1);
}
console.log('PASS: 0 differences between the page and the tables of the standard');
