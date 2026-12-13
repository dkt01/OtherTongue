import js from '@eslint/js';
import tseslint from 'typescript-eslint';
import svelte from 'eslint-plugin-svelte';
import astro from 'eslint-plugin-astro';
import globals from 'globals';

export default tseslint.config(
  {
    ignores: [
      '**/node_modules/',
      '**/dist/',
      '**/dist-e2e/',
      '**/test-results/',
      '**/playwright-report/',
      'packages/api-client/src/generated/',
      '**/.astro/',
      'target/',
      'spikes/',
      'design/keyboard/',
      '.beads/',
      // Temporary files and other checkouts of this repository. Both can hold many files.
      'scratchpad/',
      '.claude/worktrees/',
    ],
  },
  js.configs.recommended,
  ...tseslint.configs.recommended,
  ...svelte.configs.recommended,
  ...astro.configs.recommended,
  {
    languageOptions: {
      globals: { ...globals.browser, ...globals.node },
    },
  },
  {
    files: ['**/*.svelte', '**/*.svelte.ts'],
    languageOptions: {
      parserOptions: { parser: tseslint.parser, extraFileExtensions: ['.svelte'] },
    },
  },
  {
    // Only one file sets up the API client, so that every request goes through guardedFetch
    // (docs/building.md, "API client").
    files: ['apps/web/**/*.{ts,js,mjs,svelte}'],
    ignores: ['apps/web/src/lib/api/client.ts'],
    rules: {
      'no-restricted-imports': [
        'error',
        {
          patterns: [
            {
              regex: '^@othertongue/api-client(/|$)|api-client/src/',
              message: 'Import the API client from apps/web/src/lib/api/client.ts.',
            },
          ],
        },
      ],
    },
  },
  {
    // The keyboard engine must not import Telugu code (keyboard spec section 3.1, rule 2).
    // It can import only files in its own folder, so it can move to its own package later.
    files: ['packages/lang-te/src/engine/**/*.ts'],
    rules: {
      'no-restricted-imports': [
        'error',
        {
          patterns: [
            {
              regex: '^(?!\\./)|/\\.\\.(/|$)',
              message: 'src/engine/ imports only files in its own folder.',
            },
          ],
        },
      ],
      'no-restricted-syntax': [
        'error',
        {
          selector: 'ImportExpression, TSImportType',
          message: 'src/engine/ uses static import declarations only.',
        },
      ],
    },
  },
);
