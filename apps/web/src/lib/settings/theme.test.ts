import 'fake-indexeddb/auto';
import { readFileSync } from 'node:fs';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { THEMES, type Theme } from './definitions';
import { createSettingsStore, type SettingsStore } from './settings.svelte';
import { createThemeChoice } from './theme.svelte';

// Vitest runs in apps/web.
const read = (path: string) => readFileSync(path, 'utf8');
const script = read('public/theme.js');
const skin = read('src/tokens/skin-te.css');
/** The first rule of `css` with this selector, as a list of `name: value`. */
function declarations(css: string, selector: string): string[] {
  const from = css.indexOf(`${selector} {`);
  if (from < 0) throw new Error(`No rule for ${selector}`);
  return [...css.slice(from, css.indexOf('}', from)).matchAll(/(--[\w-]+):\s*([^;]+);/g)].map(
    (match) => `${match[1]}: ${match[2]}`,
  );
}
/** The value of `--s-color-bg` in the first rule with this selector: the page color of a theme. */
function pageColor(selector: string): string {
  const color = declarations(skin, selector)
    .map((line) => /^--s-color-bg: (#[0-9a-f]{6})$/.exec(line)?.[1])
    .find(Boolean);
  if (!color) throw new Error(`No page color for ${selector}`);
  return color;
}
/** The page colors of the Telugu skin. The token file is the source: no test copies a value. */
const PAGE = {
  light: pageColor(":root[data-skin='te']"),
  dark: pageColor(":root[data-skin='te'][data-theme='dark']"),
};
/** public/theme.js, as the `<script>` of index.html runs it. */
const start = () => new Function(script)();

const root = document.documentElement;
const scheme = () => document.querySelector<HTMLMetaElement>('meta[name="color-scheme"]')!.content;
const themeColors = () =>
  [...document.querySelectorAll<HTMLMetaElement>('meta[name="theme-color"]')].map((m) => m.content);

let dbCounter = 0;
const open: SettingsStore[] = [];
function store(name = `theme-db-${dbCounter++}`) {
  const s = createSettingsStore(name);
  open.push(s);
  return { name, s };
}

beforeEach(() => {
  localStorage.clear();
  delete root.dataset.theme;
  delete window.otTheme;
  // The head of index.html.
  document.head.innerHTML = read('index.html')
    .match(/<meta name="(color-scheme|theme-color)"[^>]*>/g)!
    .join('');
});
afterEach(async () => {
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
  while (open.length) await open.pop()?.close();
});

const EXPECTED = {
  system: { theme: undefined, scheme: 'light dark', colors: [PAGE.light, PAGE.dark], copy: null },
  light: { theme: 'light', scheme: 'light', colors: [PAGE.light, PAGE.light], copy: 'light' },
  dark: { theme: 'dark', scheme: 'dark', colors: [PAGE.dark, PAGE.dark], copy: 'dark' },
} satisfies Record<Theme, unknown>;

function expectPage(choice: Theme) {
  expect({
    theme: root.dataset.theme,
    scheme: scheme(),
    colors: themeColors(),
    copy: localStorage.getItem('otTheme'),
  }).toEqual(EXPECTED[choice]);
}

describe('public/theme.js', () => {
  it('uses "system" with no copy', () => {
    start();
    expect(window.otTheme!.read()).toBe('system');
    expectPage('system');
  });

  it.each(THEMES)('applies the choice "%s", keeps a copy and shows it at the next start', (c) => {
    start();
    window.otTheme!.apply(c === 'dark' ? 'light' : 'dark'); // another choice before
    window.otTheme!.apply(c);
    expectPage(c);
    delete root.dataset.theme;
    start();
    expectPage(c);
  });

  it('uses "system" for a copy that is not a choice', () => {
    localStorage.setItem('otTheme', 'purple');
    start();
    expect(window.otTheme!.read()).toBe('system');
    expect(root.dataset.theme).toBeUndefined();
  });

  it('still applies a choice when the browser refuses localStorage', () => {
    const refuse = () => {
      throw new DOMException('no', 'SecurityError');
    };
    vi.stubGlobal('localStorage', { getItem: refuse, setItem: refuse, removeItem: refuse });
    start();
    expect(window.otTheme!.read()).toBe('system');
    window.otTheme!.apply('dark');
    expect(root.dataset.theme).toBe('dark');
  });
});

describe('the color choice', () => {
  it.each(THEMES)('saves "%s" in the settings, and a new start shows it', async (choice) => {
    start();
    const { name, s } = store();
    const theme = createThemeChoice(() => s);
    await theme.choose(choice);
    expect(theme.choice).toBe(choice);
    expectPage(choice);
    await s.close();

    localStorage.clear(); // only the database has the choice now
    delete root.dataset.theme;
    const { s: again } = store(name);
    const next = createThemeChoice(() => again);
    await next.load();
    expect(next.choice).toBe(choice);
    expectPage(choice);
  });

  it('starts from the copy, then shows the setting of the database, here the default', async () => {
    localStorage.setItem('otTheme', 'dark');
    start();
    const { s } = store();
    const theme = createThemeChoice(() => s);
    expect(theme.choice).toBe('dark');
    await theme.load(); // nothing stored: the default
    expect(theme.choice).toBe('system');
    expectPage('system');
  });

  it('keeps the copy and opens nothing when the device has no settings database', async () => {
    localStorage.setItem('otTheme', 'dark');
    start();
    const settings = vi.fn(() => store().s);
    const theme = createThemeChoice(settings, async () => false);
    await theme.load();
    expect(settings).not.toHaveBeenCalled();
    expect(theme.choice).toBe('dark');
  });

  it('keeps the copy when the database does not open', async () => {
    vi.spyOn(console, 'warn').mockImplementation(() => undefined);
    vi.spyOn(indexedDB, 'open').mockImplementation(() => {
      throw new Error('blocked');
    });
    localStorage.setItem('otTheme', 'dark');
    start();
    const { s } = store();
    const theme = createThemeChoice(() => s);
    await theme.load();
    expect(theme.choice).toBe('dark');
    expectPage('dark');
  });

  it('keeps a choice made before the stored setting loaded', async () => {
    start();
    const { s } = store();
    const theme = createThemeChoice(() => s);
    const loaded = theme.load();
    await theme.choose('light');
    await loaded;
    expect(theme.choice).toBe('light');
    expectPage('light');
  });
});

describe('the styles of the choice', () => {
  // The 2 token files hold the colors. `scripts/check-token-names.mjs` also compares the dark lists.
  const core = read('src/tokens/core.css');

  it.each([
    ['core', core, ":root:not([data-theme='light'])", ":root[data-theme='dark']", 9],
    [
      'the Telugu skin',
      skin,
      ":root[data-skin='te']:not([data-theme='light'])",
      ":root[data-skin='te'][data-theme='dark']",
      24,
    ],
  ])(
    'has the same dark colors of %s for a dark device and for the choice "Dark"',
    (_name, css, deviceSelector, choiceSelector, count) => {
      const device = declarations(css, deviceSelector);
      expect(device).toHaveLength(count);
      expect(declarations(css, choiceSelector)).toEqual(device);
    },
  );

  // The token files are generator output. These 3 files hold copies of the page color, because
  // they apply before the style files load or outside the page.
  it('gives theme.js the page colors of the skin', () => {
    expect(PAGE.light).not.toBe(PAGE.dark);
    expect(script).toContain(`PAGE = { light: '${PAGE.light}', dark: '${PAGE.dark}' }`);
  });

  it('gives index.html the page colors of the skin, for the browser frame', () => {
    const html = read('index.html');
    expect(html).toContain(
      `<meta name="theme-color" content="${PAGE.light}" media="(prefers-color-scheme: light)" />`,
    );
    expect(html).toContain(
      `<meta name="theme-color" content="${PAGE.dark}" media="(prefers-color-scheme: dark)" />`,
    );
  });

  it('gives the manifest the light page color of the skin', () => {
    const config = read('vite.config.ts');
    expect(config).toContain(`theme_color: '${PAGE.light}'`);
    expect(config).toContain(`background_color: '${PAGE.light}'`);
  });

  it('has a forced-colors block as the last block of each token file', () => {
    for (const css of [core, skin]) {
      const at = css.lastIndexOf('@media');
      expect(css.slice(at)).toMatch(/^@media \(forced-colors: active\) \{/);
      expect(css.indexOf("[data-theme='dark']")).toBeLessThan(at);
    }
  });

  it('selects the Telugu skin on the root element of index.html, as fixed text', () => {
    expect(read('index.html')).toContain('<html lang="en" data-skin="te">');
  });

  it('is loaded in <head> by a file, after the meta tags that it changes', () => {
    const html = read('index.html');
    const at = html.indexOf('<script src="/theme.js"></script>');
    expect(at).toBeGreaterThan(html.lastIndexOf('name="theme-color"'));
    expect(at).toBeLessThan(html.indexOf('</head>'));
  });
});
