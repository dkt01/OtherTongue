// The text of the 2 token files that the generator makes (ADR-0021, sections 2 and 3), and the
// drift check of the 2 files of the web app: apps/web/src/tokens/ holds the generator output.
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { pathToFileURL } from 'node:url';

import * as prettier from 'prettier';
import { describe, expect, test } from 'vitest';

import { ROOT } from '../src/data.ts';
import { cssFiles, oldFiles, skinReport, TOKEN_FOLDER } from '../src/files.ts';
import { sources } from './helpers.ts';

interface Rule {
  selector: string;
  at: string[];
  declarations: { name: string; value: string }[];
}
/** The name check of the web app. It is a script with no types. */
interface NameCheck {
  checkTokenNames(input: { files: { path: string; text: string }[]; oldNames: string[] }): string[];
  cssRules(css: string): Rule[];
}

const nameCheck = (await import(
  pathToFileURL(join(ROOT, 'scripts', 'check-token-names.mjs')).href
)) as NameCheck;

const report = skinReport(sources);
const files = await cssFiles(sources, report);
const text = (name: string): string => files.find((file) => file.path.endsWith(`/${name}`))!.text;
const withoutComments = (css: string): string => css.replace(/\/\*[\s\S]*?\*\//g, '');
/** The rules of a generated file. A declaration has only its name and its value. */
const rulesOf = (name: string): Rule[] =>
  nameCheck.cssRules(withoutComments(text(name))).map((rule) => ({
    ...rule,
    declarations: rule.declarations.map(({ name: token, value }) => ({ name: token, value })),
  }));
const names = (rule: Rule): string[] => rule.declarations.map((d) => d.name);

describe('the generated token files', () => {
  test('are core.css and the file of the Telugu skin', () => {
    expect(files.map((file) => file.path)).toEqual([
      `${TOKEN_FOLDER}/core.css`,
      `${TOKEN_FOLDER}/skin-te.css`,
    ]);
  });

  test('pass the token name check of the web app', () => {
    const input = files.map((file) => ({
      path: file.path.replace('apps/web/', ''),
      text: file.text,
    }));
    expect(nameCheck.checkTokenNames({ files: input, oldNames: [] })).toEqual([]);
  });

  test('are in the format of Prettier, so the format check of the project passes', async () => {
    for (const file of files) {
      const options = await prettier.resolveConfig(join(ROOT, file.path));
      expect(await prettier.check(file.text, { ...options, parser: 'css' }), file.path).toBe(true);
    }
  });

  test('say that they are generated', () => {
    for (const file of files) expect(file.text).toContain('Generated file. Do not edit it');
  });

  // The drift check of the 2 files (ADR-0021, section 2.3, item 1). Thus the pair check of
  // pairs.test.ts covers the colors that ship (section 5, item 7).
  test('are current in the web app. If this fails, run `npm run tokens:generate` and commit the files', () => {
    expect(oldFiles(files)).toEqual([]);
  });

  test('a token file of the app with another value is old', () => {
    const root = mkdtempSync(join(tmpdir(), 'design-tokens-css-'));
    try {
      for (const { path, text } of files) {
        mkdirSync(dirname(join(root, path)), { recursive: true });
        writeFileSync(join(root, path), text);
      }
      expect(oldFiles(files, root)).toEqual([]);
      const skin = files[1]!;
      // A color that a person changed by hand.
      writeFileSync(
        join(root, skin.path),
        skin.text.replace('--s-color-bg: #', '--s-color-bg: #0'),
      );
      expect(oldFiles(files, root)).toEqual([
        `${skin.path}: the file is not equal to the generator output.`,
      ]);
    } finally {
      rmSync(root, { recursive: true, force: true });
    }
  });

  test('use only hex colors and system colors', () => {
    const system = /^[A-Z][A-Za-z]+$/;
    for (const name of ['core.css', 'skin-te.css']) {
      expect(text(name)).not.toMatch(/light-dark\(|color-mix\(|oklch\(/);
      for (const rule of rulesOf(name)) {
        for (const { name: token, value } of rule.declarations) {
          if (!/^--[cs]-color-/.test(token)) continue;
          const forced = rule.at.some((at) => at.includes('forced-colors'));
          expect(value, token).toMatch(forced ? system : /^#([0-9a-f]{6}|[0-9a-f]{8})$/);
        }
      }
    }
  });
});

describe('core.css', () => {
  const rules = rulesOf('core.css');

  test('has the blocks of ADR-0021 section 3, with the forced-colors block last', () => {
    expect(rules.map((rule) => [rule.at.join(' '), rule.selector])).toEqual([
      ['', ':root'],
      ['@media (prefers-color-scheme: dark)', ":root:not([data-theme='light'])"],
      ['', ":root[data-theme='dark']"],
      ['@media (forced-colors: active)', ':root:root'],
    ]);
  });

  test('declares each core token, and only core tokens', () => {
    const core = sources.data.tokens.filter((token) => token.owner === 'c').map((t) => t.name);
    expect(names(rules[0]!)).toEqual(core);
    for (const rule of rules) for (const name of names(rule)) expect(name).toMatch(/^--c-/);
  });

  test('has the values of the standard, with hex colors in lower case', () => {
    const value = (index: number, name: string): string | undefined =>
      rules[index]!.declarations.find((d) => d.name === name)?.value;
    expect(value(0, '--c-color-ok')).toBe('#0f5132');
    expect(value(1, '--c-color-ok')).toBe('#cff7de');
    expect(value(2, '--c-color-ok')).toBe('#cff7de');
    expect(value(0, '--c-shape-radius-card')).toBe('22px');
    expect(value(0, '--c-script-size-hero')).toBe('4rem');
    expect(value(0, '--c-ease-enter')).toBe('cubic-bezier(0.2, 0.8, 0.2, 1)');
    expect(value(0, '--c-elev-action')).toBe('0 6px 16px var(--s-color-shadow-3)');
  });

  test('the 2 dark blocks have the 9 core colors', () => {
    expect(names(rules[1]!)).toHaveLength(9);
    expect(rules[1]!.declarations).toEqual(rules[2]!.declarations);
  });

  test('the forced-colors block has the 9 core colors and the 2 elevation tokens', () => {
    const forced = rules[3]!.declarations;
    expect(forced).toHaveLength(11);
    expect(forced.find((d) => d.name === '--c-color-scrim')?.value).toBe('Canvas');
    expect(forced.filter((d) => d.name.startsWith('--c-elev-')).map((d) => d.value)).toEqual([
      'none',
      'none',
    ]);
  });
});

describe('the file of the Telugu skin', () => {
  const rules = rulesOf('skin-te.css');
  const root = ":root[data-skin='te']";

  test('has the blocks of ADR-0021 section 3, with the forced-colors block last', () => {
    expect(rules.map((rule) => [rule.at.join(' '), rule.selector])).toEqual([
      ['', root],
      ['', `${root}, :lang(te)`],
      ['@media (prefers-color-scheme: dark)', `${root}:not([data-theme='light'])`],
      ['', `${root}[data-theme='dark']`],
      ['@media (forced-colors: active)', `:root${root}`],
    ]);
  });

  test('declares each skin token, and only skin tokens', () => {
    const own = sources.data.tokens.filter((token) => token.owner === 's').map((t) => t.name);
    expect([...names(rules[0]!), ...names(rules[1]!)].sort()).toEqual([...own].sort());
    for (const rule of rules) for (const name of names(rule)) expect(name).toMatch(/^--s-/);
    expect(names(rules[1]!)).toEqual([
      '--s-script-font',
      '--s-script-scale',
      '--s-script-size-min',
      '--s-script-leading',
      '--s-script-cluster',
    ]);
  });

  test('has the recipe output in the 3 color blocks', () => {
    const colors = (index: number): Record<string, string> =>
      Object.fromEntries(
        rules[index]!.declarations.filter((d) => d.name.startsWith('--s-color-')).map((d) => [
          d.name,
          d.value.toUpperCase(),
        ]),
      );
    expect(colors(0)).toEqual(report.palettes.light);
    expect(colors(2)).toEqual(report.palettes.dark);
    expect(colors(3)).toEqual(report.palettes.dark);
    expect(rules[0]!.declarations.at(-1)).toEqual({ name: '--s-layout-path-columns', value: '2' });
  });

  test('the forced-colors block has the 21 colors that are not shadow colors', () => {
    const forced = rules[4]!.declarations;
    expect(forced).toHaveLength(21);
    expect(forced.some((d) => d.name.includes('shadow'))).toBe(false);
    expect(forced.find((d) => d.name === '--s-color-accent')?.value).toBe('Highlight');
    expect(forced.find((d) => d.name === '--s-color-key-fn')?.value).toBe('ButtonFace');
  });
});

/**
 * The count of the attribute selectors and the pseudo-classes of a selector of the token files:
 * the middle number of its specificity. A selector of these files has no id, no class and no type
 * selector, so this count is enough to compare 2 of them. `:not()` counts as its argument.
 */
function specificity(selector: string): number {
  const inner = selector.replace(/:not\(([^)]*)\)/g, '$1');
  const attributes = (inner.match(/\[[^\]]*\]/g) ?? []).length;
  const pseudo = (inner.replace(/\[[^\]]*\]/g, '').match(/:[a-z-]+/g) ?? []).length;
  return attributes + pseudo;
}

describe('the forced-colors selector wins against each theme selector of its file', () => {
  for (const name of ['core.css', 'skin-te.css']) {
    test(name, () => {
      const rules = rulesOf(name);
      const forced = rules.at(-1)!;
      expect(forced.at.join(' ')).toContain('forced-colors');
      for (const rule of rules.slice(0, -1)) {
        // The script values have 2 selectors, and no theme block sets them.
        if (rule.selector.includes(':lang(')) continue;
        expect(specificity(forced.selector), rule.selector).toBeGreaterThanOrEqual(
          specificity(rule.selector),
        );
      }
    });
  }
});
