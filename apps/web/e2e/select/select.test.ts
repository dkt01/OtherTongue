// @vitest-environment node
import { existsSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, test, vi } from 'vitest';
import base from '../../playwright.config';
import { parseArgs } from './args';
import { ALL, MAP, SMOKE, WEBKIT_ONLY } from './map';
import { select, TIMING } from './select';

const root = fileURLToPath(new URL('../../../../', import.meta.url));
const specs = readdirSync(join(root, 'apps/web/e2e')).filter((f) => f.endsWith('.spec.ts'));
const lib = readdirSync(join(root, 'apps/web/src/lib'), { withFileTypes: true })
  .filter((entry) => entry.isDirectory())
  .map((entry) => `apps/web/src/lib/${entry.name}/`);
const mapped = Object.values(MAP).flatMap((names) => (names === ALL ? [] : names));

describe('the map', () => {
  test('has every folder of src/lib', () => {
    expect(lib.filter((folder) => !(folder in MAP))).toEqual([]);
  });

  test('has every spec', () => {
    expect(specs.filter((spec) => !SMOKE.includes(spec) && !mapped.includes(spec))).toEqual([]);
  });

  test('names only paths and specs that exist', () => {
    expect(Object.keys(MAP).filter((path) => !existsSync(join(root, path)))).toEqual([]);
    expect([...mapped, ...SMOKE].filter((spec) => !specs.includes(spec))).toEqual([]);
  });
});

describe('the select config', () => {
  test('runs each selected WebKit-only spec in a WebKit project', async () => {
    const changed = WEBKIT_ONLY.map((spec) => `apps/web/e2e/${spec}`);
    vi.stubEnv('OT_E2E_SELECT', JSON.stringify(select(changed, specs)));
    const { default: config } = await import('../../playwright.select.config');
    vi.unstubAllEnvs();
    const webkit = config.projects!.filter((p) => p.use?.defaultBrowserType === 'webkit');
    const run = webkit.flatMap((p) => p.testMatch);
    for (const spec of WEBKIT_ONLY) expect(run).toContain(`**/e2e/${spec}`);
  });
});

describe('the selection', () => {
  const chromium = (...files: string[]) => select(files, specs).chromium;
  const every = specs.filter((s) => !SMOKE.includes(s) && !TIMING.includes(s)).sort();

  test('always has the smoke set, and no timing test by default', () => {
    expect(select([], specs)).toEqual({ smoke: SMOKE, chromium: [], timing: [], reasons: [] });
    expect(select(['apps/web/src/App.svelte'], specs).timing).toEqual([]);
  });

  test('has a changed spec and the specs of a changed folder', () => {
    expect(chromium('apps/web/e2e/theme.spec.ts', 'apps/web/src/lib/dictionary/search.ts')).toEqual(
      ['culture.spec.ts', 'dictionary-entry.spec.ts', 'dictionary.spec.ts', 'theme.spec.ts'],
    );
  });

  // The culture notes are a view of the Dictionary, with a folder of their own.
  test('has the spec of the culture notes for their code and for the day of a festival', () => {
    expect(chromium('apps/web/src/lib/culture/view.ts')).toEqual([
      'culture.spec.ts',
      'festival-pages.spec.ts',
    ]);
    expect(chromium('apps/web/src/lib/festival/day.ts')).toEqual([
      'culture.spec.ts',
      'festival-pages.spec.ts',
      'festival.spec.ts',
    ]);
  });

  // A festival day changes the Home pages, and its switch is in Settings.
  test('has the 2 festival specs for the festival code, for home and for Settings', () => {
    const festival = ['festival-pages.spec.ts', 'festival.spec.ts'];
    for (const file of [
      'apps/web/src/lib/festival/rule.ts',
      'apps/web/src/lib/festival/Notice.svelte',
      'apps/web/src/lib/path/Home.svelte',
      'apps/web/src/lib/path/NextLessonCard.svelte',
      'apps/web/src/lib/settings/FestivalsGroup.svelte',
      'apps/web/e2e/lib/festival-data.ts',
    ])
      expect(chromium(file), file).toEqual(expect.arrayContaining(festival));
    // The spec of the culture notes uses 2 checks of that file.
    expect(chromium('apps/web/e2e/lib/festival-page.ts')).toEqual(['culture.spec.ts', ...festival]);
  });

  test('does not repeat a smoke spec in Chromium', () => {
    expect(chromium('apps/web/e2e/smoke.spec.ts')).toEqual([]);
  });

  test.each([
    'apps/web/src/App.svelte',
    'apps/web/src/lib/telugu.ts',
    'apps/web/src/lib/new-folder/a.ts',
    'apps/web/src/lib/i18n/en.ts',
    'apps/web/src/lib/path/routes.ts',
    'apps/web/src/test/lesson-fixtures.ts',
    'apps/web/e2e/lib/course.ts',
    'apps/web/playwright.config.ts',
    'packages/lang-te/src/index.ts',
    'package-lock.json',
  ])('selects all Chromium specs for %s', (file) => {
    expect(chromium(file)).toEqual(every);
  });

  test.each([
    'docs/no-such-note.md',
    'apps/api/src/main.rs',
    'scripts/gate.mjs',
    'apps/web/src/lib/path/routes.test.ts',
    'apps/web/voice-check/README.md',
    'apps/web/e2e/api/auth.spec.ts',
    'apps/web/screenreader/nvda/a.ts',
    'apps/web/e2e/select/map.ts',
  ])('selects nothing for %s', (file) => {
    expect(chromium(file)).toEqual([]);
  });

  test('has the specs of the screens that open Settings for its screen', () => {
    expect(chromium('apps/web/src/lib/settings/SettingsScreen.svelte')).toEqual(
      expect.arrayContaining([
        'auth.spec.ts',
        'dictionary.spec.ts',
        'draft-banner.spec.ts',
        'email.spec.ts',
        'install.spec.ts',
        'lesson.spec.ts',
        'path.spec.ts',
        'recognition.spec.ts',
        'review.spec.ts',
        'theme.spec.ts',
      ]),
    );
  });

  test('has the privacy spec for the privacy note', () => {
    expect(chromium('docs/legal/alpha-1-privacy-note.md')).toEqual(['privacy.spec.ts']);
  });

  test('runs a timing test when its spec or code changes', () => {
    expect(select(['apps/web/e2e/tti.spec.ts'], specs).timing).toEqual(['tti.spec.ts']);
    expect(select(['apps/web/e2e/lib/tti.ts'], specs).timing).toEqual(TIMING);
    expect(select(['apps/web/src/lib/keyboard/dock.svelte.ts'], specs).timing).toEqual([
      'keyboard-timing.spec.ts',
    ]);
  });

  test('has no deleted spec', () => {
    expect(chromium('apps/web/e2e/gone.spec.ts')).toEqual([]);
  });
});

test.each(['firefox', 'webkit'])('the %s project of the base has every smoke spec', (name) => {
  const match = [base.projects?.find((p) => p.name === name)?.testMatch ?? []].flat();
  const missing = SMOKE.filter(
    (spec) => !match.some((glob) => typeof glob === 'string' && glob.endsWith(`/${spec}`)),
  );
  expect(missing).toEqual([]);
});

describe('the options of the command', () => {
  test('takes its own options and passes the others to Playwright', () => {
    expect(parseArgs(['--base', 'bead/x', '--print', '--workers=2'])).toEqual({
      base: 'bead/x',
      print: true,
      rest: ['--workers=2'],
    });
  });

  test('compares with origin/main by default', () => {
    expect(parseArgs([]).base).toBe('origin/main');
  });

  test('needs a ref after --base', () => {
    expect(() => parseArgs(['--base'])).toThrow('--base needs a ref');
    expect(() => parseArgs(['--base', '--print'])).toThrow('--base needs a ref');
  });
});
