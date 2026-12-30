import { createHash } from 'node:crypto';
import { readdirSync, readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import record from '../../../../scripts/fonts/noto-sans-telugu.source.json';

const repo = join(dirname(fileURLToPath(import.meta.url)), '..', '..', '..', '..');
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

  it('has one subset, with the content hash in its name', () => {
    const files = readdirSync(join(repo, fontDir)).filter((file) => file.endsWith('.woff2'));
    expect(files).toEqual([`NotoSansTelugu-wght-subset.${record.output.sha256.slice(0, 8)}.woff2`]);
    expect(record.output.path).toBe(`${fontDir}/${files[0]}`);
  });

  it('uses one source commit in the record, the URLs and the notice', () => {
    expect(record.font.url).toContain(`/${record.commit}/`);
    expect(record.licence.url).toContain(`/${record.commit}/`);
    expect(text(`${fontDir}/NOTICE.txt`)).toContain(record.commit);
    expect(text(`${fontDir}/NOTICE.txt`)).toContain(record.output.path.split('/').at(-1));
  });

  it('ships the upstream licence next to the font', () => {
    expect(sha256(`${fontDir}/OFL.txt`)).toBe(record.licence.sha256);
  });

  it('declares the font from the app origin with font-display: swap', () => {
    const face = /@font-face\s*{([^}]*)}/.exec(css)?.[1] ?? '';
    const url = /url\('([^']+)'\)/.exec(face)?.[1] ?? '';
    expect(`apps/web/public${url}`).toBe(record.output.path);
    expect(face).toContain('font-display: swap');
    expect(face).toContain('font-weight: 400 700');
  });

  it('uses the font stack for Telugu text, and the system font for romanized Telugu', () => {
    expect(text('apps/web/src/tokens/skin-te.css')).toContain(
      "--s-script-font: 'Noto Sans Telugu', 'Nirmala UI', 'Gautami', sans-serif;",
    );
    const telugu = css.search(/:lang\(te\)\s*{\s*font-family: var\(--s-script-font\);/);
    const latin = css.search(/:lang\(te-Latn\)\s*{\s*font-family: var\(--c-type-font\);/);
    expect(telugu).toBeGreaterThan(-1);
    // Equal specificity: the later rule wins.
    expect(latin).toBeGreaterThan(telugu);
  });

  it('puts no real-world lesson font in the app shell', () => {
    // Only the primary font has a CSS rule, and only it is in the public folder (ADR-0003 rule 1).
    const files = readdirSync(join(repo, 'apps/web/src'), {
      recursive: true,
      encoding: 'utf8',
    }).map((file) => file.replaceAll('\\', '/'));
    const rules = files
      .filter((file) => /\.(css|svelte)$/.test(file))
      .flatMap((file) => (text(`apps/web/src/${file}`).match(/@font-face/g) ?? []).map(() => file));
    expect(rules).toEqual(['app.css']);
    expect(files.filter((file) => file.endsWith('.woff2'))).toEqual([]);
    expect(readdirSync(join(repo, 'apps/web/public/fonts'))).toEqual(['noto-sans-telugu']);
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
