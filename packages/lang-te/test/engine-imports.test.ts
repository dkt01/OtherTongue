/** The lint rule in eslint.config.js that keeps `src/engine/` free of language code. */

import { fileURLToPath } from 'node:url';
import { ESLint } from 'eslint';
import { beforeAll, describe, expect, it } from 'vitest';

const root = fileURLToPath(new URL('../../../', import.meta.url));
const eslint = new ESLint({ cwd: root });

async function restricted(code: string, file = 'packages/lang-te/src/engine/probe.ts') {
  const [result] = await eslint.lintText(code, { filePath: `${root}${file}` });
  return (result?.messages ?? []).filter((m) => m.ruleId?.startsWith('no-restricted-'));
}

describe('imports of the engine module', { timeout: 30_000 }, () => {
  // The first lint loads eslint.config.js with all its plugins. That took 35 s on a loaded computer
  // (2027-01-01), so it has its own limit and no test pays for it.
  beforeAll(() => restricted(''), 120_000);

  it.each([
    "import { ZWJ } from '../text.ts';",
    "import type { ScriptKind } from '../text.ts';",
    "export * from '../text.ts';",
    "export { ZWJ } from './../text.ts';",
    "import { ZWJ } from '@othertongue/lang-te/text';",
    "export const m = import('../text.ts');",
    "export type K = import('../text.ts').ScriptKind;",
  ])('rejects %s', async (code) => {
    expect(await restricted(code)).toHaveLength(1);
  });

  it('allows an import inside the engine folder', async () => {
    expect(await restricted("export * from './edit.ts';")).toEqual([]);
  });

  it('does not apply outside the engine folder', async () => {
    expect(
      await restricted("export * from '../text.ts';", 'packages/lang-te/src/keyboard/probe.ts'),
    ).toEqual([]);
  });
});
