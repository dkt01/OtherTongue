import { readdirSync, readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { SLOTS } from './drawing';
import { hasSkin, loadSkin, skinKey } from './skins';

/** The drawing files that a release has, and those of the end-to-end tests. */
const FILES = import.meta.glob<string>('./skins/*/*.svg', {
  eager: true,
  query: '?raw',
  import: 'default',
});
const TEST_FILES = import.meta.glob<string>('./test-skins/*/*.svg', {
  eager: true,
  query: '?raw',
  import: 'default',
});
/** The token files of the festival skins, by their file name. The test runner gives no CSS text. */
const TOKEN_DIR = join(dirname(fileURLToPath(import.meta.url)), '..', '..', 'tokens');
const TOKENS = Object.fromEntries(
  readdirSync(TOKEN_DIR)
    .filter((name) => /^festival-[a-z0-9-]+(\.e2e)?\.css$/.test(name))
    .map((name) => [name, readFileSync(join(TOKEN_DIR, name), 'utf8')]),
);
/** The festival records of each language. */
const RECORDS = import.meta.glob<{ id: string; kind: string; skin?: string }>(
  '../../../../../content/*/festivals/*.json',
  { eager: true, import: 'default' },
);

/** The skins of each language, from the paths of the drawing files. */
function skinList(paths: readonly string[]): Record<string, string[]> {
  const list: Record<string, string[]> = {};
  for (const path of paths) {
    const [language, skin] = skinKey(path)?.split('/') ?? [];
    if (language && skin) (list[language] ??= []).push(skin);
  }
  return list;
}
const skinsOf = (files: Record<string, string>) => skinList(Object.keys(files));
const recordSkins = (language: string) =>
  Object.entries(RECORDS)
    .filter(([path]) => path.includes(`/content/${language}/festivals/`))
    .flatMap(([, record]) => (record.skin ? [record.skin] : []));
const tokenFile = (language: string, test = false) =>
  TOKENS[`festival-${language}${test ? '.e2e' : ''}.css`] ?? '';
/** The skins that a token file declares a color for, with no comment text. */
const tokenSkins = (css: string) =>
  new Set(
    [...css.replace(/\/\*[\s\S]*?\*\//g, '').matchAll(/\[data-festival='([^']*)'\]/g)].map(
      ([, skin]) => skin,
    ),
  );

const VIEW_BOX = { card: '0 0 120 120', badge: '-10 -10 20 20', tile: '0 0 72 72' };
const CLASSES = new Set(['f1', 'f2', 'f3', 'l1', 'l2', 'l3', 'glow']);

/** The problems of a drawing file (skins/README.md). Empty for a good file. */
function problems(file: string): string[] {
  const found: string[] = [];
  const parsed = new DOMParser().parseFromString(file, 'image/svg+xml');
  const symbols = [...parsed.querySelectorAll('symbol')];
  if (symbols.map((symbol) => symbol.id).join() !== SLOTS.join())
    found.push(`symbols: ${symbols.map((symbol) => symbol.id).join()}`);
  for (const symbol of symbols) {
    if (symbol.getAttribute('viewBox') !== VIEW_BOX[symbol.id as keyof typeof VIEW_BOX])
      found.push(`${symbol.id}: viewBox ${symbol.getAttribute('viewBox')}`);
    for (const shape of symbol.querySelectorAll('*')) {
      const classes = (shape.getAttribute('class') ?? '').split(/\s+/).filter(Boolean);
      if (symbol.id === 'card' && classes.length > 0) found.push('card: a shape has a class');
      for (const name of classes) if (!CLASSES.has(name)) found.push(`${symbol.id}: .${name}`);
    }
  }
  const text = file.replace(/<!--[\s\S]*?-->/g, '');
  if (/<(style|script|text|image|foreignObject|a)[\s>]/i.test(text)) found.push('element');
  if (/\sstyle\s*=/i.test(text)) found.push('a style attribute');
  if (/\son[a-z]+\s*=/i.test(text)) found.push('an event attribute');
  if (/#[0-9a-f]{3,8}\b|rgb\(|hsl\(|url\(|href\s*=/i.test(text))
    found.push('a color or an address');
  return found;
}

describe('the skin of a drawing file', () => {
  it('reads the language and the skin from the path', () => {
    expect(skinKey('./skins/te/sankranti.svg')).toBe('te/sankranti');
    expect(skinKey('./skins/te/new-year.svg')).toBe('te/new-year');
    expect(skinKey('./skins/hi/holi.svg')).toBe('hi/holi');
    expect(skinKey('./test-skins/te/harvest.svg')).toBe('te/harvest');
  });

  it('takes no path that is not a drawing file of a skin', () => {
    for (const path of [
      './skins/te/README.md',
      './skins/te/Sankranti.svg',
      './skins/sankranti.svg',
      './skins/te/deep/sankranti.svg',
      `./skins/te/${'a'.repeat(33)}.svg`,
      'skins/te/sankranti.svg',
      './skins/te/sankranti.svg?raw',
    ])
      expect(skinKey(path), path).toBeUndefined();
  });
});

describe('the skins of a build', () => {
  afterEach(() => {
    vi.unstubAllEnvs();
    vi.resetModules();
  });

  it('has no test skin in a build that is not the test build', async () => {
    expect(hasSkin('te', 'harvest')).toBe(false);
    expect(hasSkin('te', undefined)).toBe(false);
    expect(hasSkin('te', '')).toBe(false);
    await expect(loadSkin('te', 'harvest')).rejects.toThrow('No festival skin te/harvest');
  });

  it('has each test skin in the test build, with its drawing file', async () => {
    vi.stubEnv('MODE', 'e2e');
    vi.resetModules();
    const skins = await import('./skins');
    for (const [language, list] of Object.entries(skinsOf(TEST_FILES))) {
      for (const skin of list) {
        expect(skins.hasSkin(language, skin)).toBe(true);
        expect(await skins.loadSkin(language, skin)).toBe(
          TEST_FILES[`./test-skins/${language}/${skin}.svg`],
        );
      }
    }
    expect(skins.hasSkin('te', 'no-such-skin')).toBe(false);
    expect(skins.hasSkin('xx', 'harvest')).toBe(false);
    await expect(skins.loadSkin('te', 'no-such-skin')).rejects.toThrow('No festival skin');
  });

  it('gives one load for 2 calls, and tries again after a failed load', async () => {
    vi.stubEnv('MODE', 'e2e');
    vi.resetModules();
    const skins = await import('./skins');
    expect(skins.loadSkin('te', 'harvest')).toBe(skins.loadSkin('te', 'harvest'));
    const failed = skins.loadSkin('te', 'no-such-skin');
    await expect(failed).rejects.toThrow();
    expect(skins.loadSkin('te', 'no-such-skin')).not.toBe(failed);
    await expect(skins.loadSkin('te', 'no-such-skin')).rejects.toThrow();
  });
});

// Spec section 10, rule 9: the skins of the app, the festival records and the token file agree.
describe('the skins that a release ships', () => {
  const shipped = skinsOf(FILES);

  it('has a festival record for each skin: a skin with no record is an error', () => {
    for (const [language, list] of Object.entries(shipped))
      for (const skin of list) expect(recordSkins(language), `${language}/${skin}`).toContain(skin);
  });

  it('has the colors of each skin in the token file, and no color of a skin with no drawing', () => {
    const languages = new Set([
      ...Object.keys(shipped),
      ...Object.keys(TOKENS).flatMap(
        (name) => /^festival-([a-z0-9-]+)\.css$/.exec(name)?.[1] ?? [],
      ),
    ]);
    expect([...languages]).toContain('te');
    for (const language of languages)
      expect([...tokenSkins(tokenFile(language))].sort(), language).toEqual(
        [...(shipped[language] ?? [])].sort(),
      );
  });

  it('has only good drawing files', () => {
    for (const [path, file] of Object.entries(FILES)) expect(problems(file), path).toEqual([]);
  });

  // Not an error: the app shows such a festival with the culture note only (section 6, rule 3).
  it('lists each festival of the kind "decorate" that has no skin files', () => {
    const decorate = Object.entries(RECORDS).flatMap(([path, record]) => {
      const language = /\/content\/([^/]+)\/festivals\//.exec(path)?.[1];
      return language && record.kind === 'decorate' ? [{ language, ...record }] : [];
    });
    expect(decorate.length).toBeGreaterThan(0);
    const waiting = decorate.filter(
      ({ language, skin }) => !skin || !(shipped[language] ?? []).includes(skin),
    );
    console.info(
      `Festivals of the kind "decorate" with no skin files (${waiting.length} of ${decorate.length}): ` +
        waiting.map(({ id, skin }) => `${id} (${skin ?? 'no skin name'})`).join(', '),
    );
    // A record of this kind names its skin, so a drawing file can get that name.
    for (const { id, skin } of decorate) expect(skin, id).toMatch(/^[a-z0-9-]{1,32}$/);
    for (const { language, skin } of waiting) expect(hasSkin(language, skin)).toBe(false);
  });
});

describe('the skins of the end-to-end tests', () => {
  const test = skinsOf(TEST_FILES);

  it('has 2 skins, for the tests of 2 festivals on one day', () => {
    expect(test).toEqual({ te: ['harvest', 'river'] });
  });

  it('has no skin of a festival record, so no test skin is the look of a festival', () => {
    const real = new Set(Object.values(RECORDS).flatMap((record) => record.skin ?? []));
    expect(real.size).toBeGreaterThan(0);
    for (const list of Object.values(test))
      for (const skin of list) expect(real.has(skin), skin).toBe(false);
  });

  it('has no name of a skin that a release ships', () => {
    const shipped = skinsOf(FILES);
    for (const [language, list] of Object.entries(test))
      for (const skin of list) expect(shipped[language] ?? []).not.toContain(skin);
  });

  it('has the colors of each test skin in the test token file only', () => {
    for (const [language, list] of Object.entries(test)) {
      expect([...tokenSkins(tokenFile(language, true))].sort()).toEqual([...list].sort());
      for (const skin of list) expect(tokenSkins(tokenFile(language)).has(skin)).toBe(false);
    }
  });

  it('has only good drawing files', () => {
    for (const [path, file] of Object.entries(TEST_FILES)) expect(problems(file), path).toEqual([]);
  });

  it('finds the problems of a bad drawing file', () => {
    const bad = `<svg xmlns="http://www.w3.org/2000/svg">
      <symbol id="card" viewBox="0 0 100 100"><path class="f1" d="M0 0h9" /></symbol>
      <symbol id="tile" viewBox="0 0 72 72"><path class="red" style="fill:red" d="M0 0h9" /></symbol>
    </svg>`;
    expect(problems(bad)).toEqual([
      'symbols: card,tile',
      'card: viewBox 0 0 100 100',
      'card: a shape has a class',
      'tile: .red',
      'a style attribute',
    ]);
    expect(problems('<svg xmlns="http://www.w3.org/2000/svg"><style>a{}</style></svg>')).toContain(
      'element',
    );
    expect(
      problems('<svg xmlns="http://www.w3.org/2000/svg"><path fill="#fff" d="M0 0" /></svg>'),
    ).toContain('a color or an address');
  });
});
