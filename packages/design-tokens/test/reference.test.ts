// The drift check of the generated tables (ADR-0021, section 2.3): a file of
// docs/design-standard/reference/ that is not equal to a new run of the generator fails CI.
import { spawnSync } from 'node:child_process';
import type { SpawnSyncReturns } from 'node:child_process';
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';

import { afterAll, describe, expect, test } from 'vitest';

import { ROOT } from '../src/data.ts';
import { oldFiles, REFERENCE_FOLDER, referenceFiles, skinReport } from '../src/files.ts';
import type { GeneratedFile } from '../src/files.ts';
import { sources } from './helpers.ts';

const files = referenceFiles(sources, skinReport(sources));

describe('the generated tables of the design standard', () => {
  test('are current. If this fails, run `npm run tokens:generate` and commit the files', () => {
    expect(oldFiles(files)).toEqual([]);
  });

  test('are the 4 files of the reference folder, and each one says that it is generated', () => {
    expect(files.map((file) => file.path)).toEqual([
      'docs/design-standard/reference/README.md',
      'docs/design-standard/reference/tokens.md',
      'docs/design-standard/reference/pairs.md',
      'docs/design-standard/reference/skin-te.md',
    ]);
    for (const file of files) {
      expect(file.text.split('\n')[2]).toMatch(/^<!-- Generated file\. Do not edit it\./);
      expect(file.text.endsWith('\n')).toBe(true);
      expect(file.text).not.toMatch(/\n{3,}|[ \t]\n/);
    }
  });

  test('have a row for each token, each pair and each color of the skin', () => {
    const rows = (name: string, start: string): number =>
      files
        .find((file) => file.path.endsWith(`/${name}`))!
        .text.split('\n')
        .filter((line) => line.startsWith(start)).length;
    expect(rows('tokens.md', '| `--')).toBe(sources.data.tokens.length);
    expect(rows('pairs.md', '| ')).toBe(sources.pairs.length + 2);
    // The colors, the script values and the tile columns.
    expect(rows('skin-te.md', '| `--s-')).toBe(30);
  });

  test('show the version and the date of the index of the standard', () => {
    const { version, date } = sources.standard;
    for (const file of files) {
      expect(file.text.split('\n')[4], file.path).toBe(
        `- **Version of the design standard:** ${version} (${date}). [Change log](../changing-the-standard.md#change-log).`,
      );
    }
  });

  // Each run starts Node.js again, and a loaded computer makes a start slow. Thus these 2 tests
  // have a longer time limit than the 5 s of Vitest.
  const script = join(ROOT, 'packages', 'design-tokens', 'src', 'generate.ts');
  const generator = (option: string): SpawnSyncReturns<string> =>
    spawnSync(process.execPath, [script, option], { encoding: 'utf8' });

  test('the generator runs with Node.js and finds no old file', { timeout: 60_000 }, () => {
    const check = generator('--check');
    expect(check.status, check.stderr).toBe(0);
    // The 4 tables and the 2 token files of the web app (css.test.ts).
    expect(check.stdout).toContain('The 6 generated files are current.');
  });

  test('the generator refuses an option that it does not know', { timeout: 60_000 }, () => {
    expect(generator('--write').status).toBe(2);
    // An option of the time before the token files of the app were generator output.
    expect(generator('--css').status).toBe(2);
  });
});

describe('the comparison with the files on the disk', () => {
  const roots: string[] = [];
  afterAll(() => {
    for (const root of roots) rmSync(root, { recursive: true, force: true });
  });
  /** A new folder with these files. Each test has its own folder. */
  const folderWith = (...files: GeneratedFile[]): string => {
    const root = mkdtempSync(join(tmpdir(), 'design-tokens-'));
    roots.push(root);
    for (const { path, text } of files) {
      mkdirSync(dirname(join(root, path)), { recursive: true });
      writeFileSync(join(root, path), text);
    }
    return root;
  };
  const a = { path: `${REFERENCE_FOLDER}/a.md`, text: 'a\n' };
  const b = { path: `${REFERENCE_FOLDER}/b.md`, text: 'b\n' };

  test('equal files pass, also with the line ends of Windows', () => {
    const root = folderWith(a, { ...b, text: 'b\r\n' });
    expect(oldFiles([a, b], root)).toEqual([]);
  });

  test('a file with another text is old', () => {
    const root = folderWith(a, b);
    expect(oldFiles([a, { ...b, text: 'new\n' }], root)).toEqual([
      `${b.path}: the file is not equal to the generator output.`,
    ]);
  });

  test('a file that is not there is old', () => {
    const root = folderWith(a, b);
    const c = { path: `${REFERENCE_FOLDER}/c.md`, text: 'c\n' };
    expect(oldFiles([a, b, c], root)).toEqual([`${c.path}: the file is not there.`]);
  });

  test('a file of the reference folder that the generator does not write is old', () => {
    const root = folderWith(a, b);
    expect(oldFiles([a], root)).toEqual([`${b.path}: the generator does not write this file.`]);
  });
});
