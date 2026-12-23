// The drift check of the generated tables (ADR-0021, section 2.3): a file of
// docs/design-standard/reference/ that is not equal to a new run of the generator fails CI.
import { spawnSync } from 'node:child_process';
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

  test('the generator runs with Node.js and finds no old file', () => {
    const script = join(ROOT, 'packages', 'design-tokens', 'src', 'generate.ts');
    const check = spawnSync(process.execPath, [script, '--check'], { encoding: 'utf8' });
    expect(check.status, check.stderr).toBe(0);
    expect(check.stdout).toContain('The 4 generated files are current.');
    const unknown = spawnSync(process.execPath, [script, '--write'], { encoding: 'utf8' });
    expect(unknown.status).toBe(2);
  });
});

describe('the comparison with the files on the disk', () => {
  const root = mkdtempSync(join(tmpdir(), 'design-tokens-'));
  afterAll(() => rmSync(root, { recursive: true, force: true }));
  const write = ({ path, text }: GeneratedFile): void => {
    mkdirSync(dirname(join(root, path)), { recursive: true });
    writeFileSync(join(root, path), text);
  };
  const a = { path: `${REFERENCE_FOLDER}/a.md`, text: 'a\n' };
  const b = { path: `${REFERENCE_FOLDER}/b.md`, text: 'b\n' };

  test('equal files pass, also with the line ends of Windows', () => {
    write(a);
    write({ ...b, text: 'b\r\n' });
    expect(oldFiles([a, b], root)).toEqual([]);
  });

  test('a file with another text is old', () => {
    expect(oldFiles([a, { ...b, text: 'new\n' }], root)).toEqual([
      `${b.path}: the file is not equal to the generator output.`,
    ]);
  });

  test('a file that is not there is old', () => {
    const c = { path: `${REFERENCE_FOLDER}/c.md`, text: 'c\n' };
    expect(oldFiles([a, b, c], root)).toEqual([`${c.path}: the file is not there.`]);
  });

  test('a file of the reference folder that the generator does not write is old', () => {
    expect(oldFiles([a], root)).toEqual([`${b.path}: the generator does not write this file.`]);
  });
});
