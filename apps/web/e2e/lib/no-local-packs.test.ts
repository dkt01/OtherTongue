// @vitest-environment node
import { existsSync, mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { build, resolveConfig } from 'vite';
import { afterEach, beforeEach, expect, test } from 'vitest';
import { noLocalPacks } from './no-local-packs';

let root: string;

beforeEach(() => {
  root = mkdtempSync(join(tmpdir(), 'ot-no-local-packs-'));
  mkdirSync(join(root, 'public', 'packs', 'te-core'), { recursive: true });
  writeFileSync(join(root, 'public', 'packs', 'te-core', 'manifest.json'), '{}');
  writeFileSync(join(root, 'public', 'icon.svg'), '<svg/>');
  writeFileSync(join(root, 'index.html'), '<!doctype html><title>t</title>');
});

afterEach(() => rmSync(root, { recursive: true, force: true }));

const buildIn = (mode: string) =>
  build({ root, mode, configFile: false, logLevel: 'error', plugins: [noLocalPacks()] });

test('the e2e build drops the local packs and keeps the other public files', async () => {
  await buildIn('e2e');
  expect(existsSync(join(root, 'dist', 'packs'))).toBe(false);
  expect(existsSync(join(root, 'dist', 'icon.svg'))).toBe(true);
  // The source stays: `npm run dev` and `npm run build` use it.
  expect(existsSync(join(root, 'public', 'packs', 'te-core', 'manifest.json'))).toBe(true);
});

test('a production build keeps the packs', async () => {
  await buildIn('production');
  expect(existsSync(join(root, 'dist', 'packs', 'te-core', 'manifest.json'))).toBe(true);
});

// Vite evaluates `apply` when it resolves the config, so the list has only the plugins that run.
test.each([
  ['e2e', true],
  ['production', false],
])(
  'vite.config.ts in mode %s uses the plugin: %s',
  async (mode, used) => {
    const app = fileURLToPath(new URL('../..', import.meta.url));
    const { plugins } = await resolveConfig(
      { root: app, configFile: join(app, 'vite.config.ts'), mode, logLevel: 'error' },
      'build',
      mode,
    );
    expect(plugins.some((plugin) => plugin.name === 'ot-no-local-packs')).toBe(used);
  },
  60_000, // The first load of the real config takes more than the default 5 s.
);
