import assert from 'node:assert/strict';
import { gzipSync } from 'node:zlib';
import { fileURLToPath } from 'node:url';
import { rolldown } from 'rolldown';
import { it } from 'vitest';

/** Keyboard spec 12.2: the `./text` export is 3 KiB gzip or less, minified. */
const BUDGET_BYTES = 3 * 1024;

it('the ./text export is 3 KiB gzip or less when bundled and minified', async () => {
  const bundle = await rolldown({
    input: fileURLToPath(new URL('../src/text.ts', import.meta.url)),
    logLevel: 'silent',
  });
  const { output } = await bundle.generate({ format: 'esm', minify: true });
  const code = output.map((chunk) => ('code' in chunk ? chunk.code : '')).join('');
  const size = gzipSync(code).length;
  console.log(`./text: ${size} bytes gzip (budget ${BUDGET_BYTES})`);
  assert.ok(size > 0 && size <= BUDGET_BYTES, `./text is ${size} bytes gzip, over ${BUDGET_BYTES}`);
});
