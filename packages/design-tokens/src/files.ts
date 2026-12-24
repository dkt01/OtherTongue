// The files that the generator writes, and the comparison with the files on the disk.
import { existsSync, readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';

import * as prettier from 'prettier';

import { coreCss, skinCss } from './css.ts';
import { ROOT, themeColors } from './data.ts';
import type { Sources } from './data.ts';
import { pairProblems, pairResults } from './pairs.ts';
import type { PairResult } from './pairs.ts';
import { inputProblems, recipe, THEMES } from './recipe.ts';
import type { Palettes, Theme } from './recipe.ts';
import { indexPage, pairsPage, skinPage, tokensPage } from './tables.ts';

/** The folder of the generated tables. Each file in it is generator output. */
export const REFERENCE_FOLDER = 'docs/design-standard/reference';
/** The folder of the token files of the web app. */
export const TOKEN_FOLDER = 'apps/web/src/tokens';

/** A path from the repository root, with forward slashes, and the text of the file. */
export interface GeneratedFile {
  path: string;
  text: string;
}

export interface SkinReport {
  palettes: Palettes;
  results: Record<Theme, PairResult[]>;
  /** The broken rules of "Rules for the inputs" (recipe.md). An empty list: the skin is usable. */
  problems: string[];
}

/**
 * The palette of the skin and the ratio of each pair. It throws a `RecipeError` if the recipe
 * finds no color (rule 4 for the inputs).
 */
export function skinReport({ data, pairs, skin }: Sources): SkinReport {
  const problems = inputProblems(skin.recipe);
  const palettes = recipe(skin.recipe);
  const results = {} as Record<Theme, PairResult[]>;
  for (const theme of THEMES) {
    const colors = themeColors(data, palettes[theme], theme);
    results[theme] = pairResults(pairs, colors);
    problems.push(...pairProblems(pairs, colors).map((line) => `${skin.id}, ${theme}: ${line}`));
  }
  return { palettes, results, problems };
}

/** The generated tables of the design standard. */
export function referenceFiles(sources: Sources, report: SkinReport): GeneratedFile[] {
  const { data, pairs, skin, standard } = sources;
  const file = (name: string, text: string): GeneratedFile => ({
    path: `${REFERENCE_FOLDER}/${name}`,
    text,
  });
  return [
    file('README.md', indexPage(skin, standard)),
    file('tokens.md', tokensPage(data, skin, standard)),
    file('pairs.md', pairsPage(pairs, standard)),
    file(`skin-${skin.id}.md`, skinPage(data, skin, report.palettes, report.results, standard)),
  ];
}

/** The 2 token files of the web app, in the format of Prettier with the settings of the project. */
export async function cssFiles(
  sources: Sources,
  report: SkinReport,
  root: string = ROOT,
): Promise<GeneratedFile[]> {
  const files = [
    { path: `${TOKEN_FOLDER}/core.css`, text: coreCss(sources.data) },
    {
      path: `${TOKEN_FOLDER}/skin-${sources.skin.id}.css`,
      text: skinCss(sources.data, sources.skin, report.palettes),
    },
  ];
  const formatted: GeneratedFile[] = [];
  for (const { path, text } of files) {
    const options = await prettier.resolveConfig(join(root, path));
    formatted.push({ path, text: await prettier.format(text, { ...options, parser: 'css' }) });
  }
  return formatted;
}

const sameText = (a: string, b: string): boolean =>
  a.replaceAll('\r\n', '\n') === b.replaceAll('\r\n', '\n');

/**
 * The files that are old: a file on the disk that is not equal to `files`, a file that is not
 * there, and a file of the reference folder that the generator does not write.
 */
export function oldFiles(files: GeneratedFile[], root: string = ROOT): string[] {
  const old: string[] = [];
  for (const { path, text } of files) {
    const full = join(root, path);
    if (!existsSync(full)) old.push(`${path}: the file is not there.`);
    else if (!sameText(readFileSync(full, 'utf8'), text)) {
      old.push(`${path}: the file is not equal to the generator output.`);
    }
  }
  const folder = join(root, REFERENCE_FOLDER);
  const written = new Set(files.map((file) => file.path));
  if (existsSync(folder) && files.some((file) => file.path.startsWith(`${REFERENCE_FOLDER}/`))) {
    for (const name of readdirSync(folder)) {
      const path = `${REFERENCE_FOLDER}/${name}`;
      if (!written.has(path)) old.push(`${path}: the generator does not write this file.`);
    }
  }
  return old;
}
