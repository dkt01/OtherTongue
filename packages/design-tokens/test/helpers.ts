import { readFileSync } from 'node:fs';
import { join } from 'node:path';

import { loadSources, parseRecipeInputs, ROOT } from '../src/data.ts';
import type { Sources } from '../src/data.ts';
import type { Palettes, RecipeInputs } from '../src/recipe.ts';

const here = (name: string): string =>
  readFileSync(new URL(name, import.meta.url), 'utf8').replaceAll('\r\n', '\n');

/** A file of the repository, with `\n` line ends. */
export const repoFile = (path: string): string =>
  readFileSync(join(ROOT, path), 'utf8').replaceAll('\r\n', '\n');

export const sources: Sources = loadSources();

/** The recipe inputs of the 4 sample skins. They are test data: the app ships no sample skin. */
export function sampleSkins(): Record<string, RecipeInputs> {
  const json = JSON.parse(here('./sample-skins.json')) as Record<string, unknown>;
  return Object.fromEntries(
    Object.entries(json).map(([id, inputs]) => [id, parseRecipeInputs(inputs, `sample ${id}`)]),
  );
}

/** The Telugu skin and the 4 sample skins: skin id and recipe inputs. */
export function allSkins(): [id: string, inputs: RecipeInputs][] {
  return [[sources.skin.id, sources.skin.recipe], ...Object.entries(sampleSkins())];
}

/**
 * The expected colors of the 5 palettes: a copy of the palette tables of the chapters of the
 * standard, made one time. No generator, build step or test writes this file (ADR-0021,
 * section 5, item 5). A change of the recipe changes it by hand.
 */
export function expectedPalettes(): Record<string, Palettes> {
  return JSON.parse(here('./expected-palettes.json')) as Record<string, Palettes>;
}

/** One set of recipe inputs that is near a limit of a test of the recipe, with its palettes. */
export interface LimitCase extends Palettes {
  inputs: RecipeInputs;
  /** The limits that the inputs are near, for the reader. */
  near: string[];
}

/**
 * The expected palettes of the inputs near a limit. A second program, written from the text of
 * recipe.md, made the values one time. No generator, build step or test writes this file. A
 * change of the recipe changes it by hand.
 */
export function limitPalettes(): LimitCase[] {
  return (JSON.parse(here('./limit-palettes.json')) as { cases: LimitCase[] }).cases;
}

export interface MarkdownTable {
  /** The text of the nearest heading above the table. */
  heading: string;
  headers: string[];
  rows: string[][];
}

/** Each table of a Markdown file of the repository. */
export function tablesOf(path: string): MarkdownTable[] {
  const found: MarkdownTable[] = [];
  let current: MarkdownTable | undefined;
  let heading = '';
  for (const line of repoFile(path).split('\n')) {
    if (line.startsWith('#')) heading = line.replace(/^#+\s*/, '');
    if (!line.startsWith('|')) {
      current = undefined;
      continue;
    }
    const cells = line
      .trim()
      .slice(1, -1)
      .split('|')
      .map((cell) => cell.trim());
    if (!current) {
      current = { heading, headers: cells, rows: [] };
      found.push(current);
    } else if (!cells.every((cell) => /^-+$/.test(cell))) current.rows.push(cells);
  }
  return found;
}

/** The text of a cell with no code marks. */
export const plain = (cell: string): string => cell.replaceAll('`', '').trim();
