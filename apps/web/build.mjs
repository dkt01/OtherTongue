// The web build: first the content packs, then Vite. It exists because `npm run build -- --mode
// alpha` appends the arguments to the last command only, and the mode belongs to the pack build.
import { spawnSync } from 'node:child_process';
import { createRequire } from 'node:module';
import { dirname, isAbsolute, join } from 'node:path';
import { fileURLToPath } from 'node:url';

// It forwards these options to the pack build. Each takes a value, which its function checks.
const OPTIONS = {
  '--mode': (value) => value === 'strict' || value === 'alpha',
  '--previous-manifest': isAbsolute,
  '--new-pack': () => true,
};
const args = process.argv.slice(2);
const valid = args.every((arg, i) =>
  i % 2 === 0 ? Object.hasOwn(OPTIONS, arg) && i + 1 < args.length : OPTIONS[args[i - 1]](arg),
);
if (!valid) {
  console.error(
    'Usage: npm run build -w apps/web -- [--mode strict|alpha] ' +
      '[--previous-manifest <absolute path>] [--new-pack <pack id>]',
  );
  process.exit(2);
}
// Resolve vite like an import does, so that it works hoisted or not.
const vitePackage = createRequire(import.meta.url).resolve('vite/package.json');
for (const command of [
  [
    fileURLToPath(new URL('../../packages/content-tools/src/pack/cli.ts', import.meta.url)),
    ...args,
  ],
  [join(dirname(vitePackage), 'bin', 'vite.js'), 'build'],
]) {
  const result = spawnSync(process.execPath, command, { stdio: 'inherit' });
  if (result.status !== 0) process.exit(result.status ?? 1);
}
