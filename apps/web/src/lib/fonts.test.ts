import { createHash } from 'node:crypto';
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import record from '../../../../scripts/fonts/noto-sans-telugu.source.json';

// Vitest runs in apps/web.
const repo = join(process.cwd(), '..', '..');
const read = (path: string) => readFileSync(join(repo, path));
const text = (path: string) => read(path).toString('utf8');
const sha256 = (path: string) => createHash('sha256').update(read(path)).digest('hex');

const css = text('apps/web/src/app.css');
const fontDir = 'apps/web/public/fonts/noto-sans-telugu';

describe('self-hosted Telugu font', () => {
  it('commits the subset that the source record describes', () => {
    expect(read(record.output.path).length).toBe(record.output.bytes);
    expect(sha256(record.output.path)).toBe(record.output.sha256);
    expect(read(record.output.path).subarray(0, 4).toString('latin1')).toBe('wOF2');
  });

  it('ships the upstream licence and a notice next to the font', () => {
    expect(sha256(`${fontDir}/OFL.txt`)).toBe(record.licence.sha256);
    expect(text(`${fontDir}/NOTICE.txt`)).toContain(record.commit);
  });

  it('declares the font from the app origin with font-display: swap', () => {
    const face = /@font-face\s*{([^}]*)}/.exec(css)?.[1] ?? '';
    const url = /url\('([^']+)'\)/.exec(face)?.[1] ?? '';
    expect(url.startsWith('/')).toBe(true);
    expect(url.startsWith('//')).toBe(false);
    expect(existsSync(join(repo, 'apps/web/public', url))).toBe(true);
    expect(face).toContain('font-display: swap');
    expect(face).toContain('font-weight: 100 900');
  });

  it('uses the font stack for Telugu script only', () => {
    expect(css).toMatch(
      /:lang\(te\):not\(:where\(:lang\(te-Latn\)\)\)\s*{\s*font-family: 'Noto Sans Telugu', 'Nirmala UI', 'Gautami', sans-serif;/,
    );
  });

  it('puts the font and its licence in the precache patterns', () => {
    const config = text('apps/web/vite.config.ts');
    expect(config).toMatch(/globPatterns: \[.*woff2.*'fonts\/\*\*\/\*\.txt'\]/);
  });

  it('has no reference to Google Fonts in the app', () => {
    const sources = readdirSync(join(repo, 'apps/web/src'), { recursive: true, encoding: 'utf8' })
      .filter((file) => /\.(css|svelte|ts)$/.test(file) && !file.endsWith('.test.ts'))
      .map((file) => `apps/web/src/${file}`);
    for (const path of [...sources, 'apps/web/index.html', 'apps/web/vite.config.ts']) {
      expect(text(path), path).not.toMatch(/fonts\.(googleapis|gstatic)\.com/);
    }
  });
});
