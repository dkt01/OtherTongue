import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const args = process.argv.slice(2);
if (
  args.length !== 0 &&
  !(args.length === 2 && args[0] === '--mode' && ['strict', 'alpha'].includes(args[1]))
) {
  console.error('Usage: npm run build -w apps/web -- [--mode strict|alpha]');
  process.exit(2);
}
for (const [script, scriptArgs] of [
  ['../../packages/content-tools/src/pack/cli.ts', args],
  ['../../node_modules/vite/bin/vite.js', ['build']],
]) {
  const result = spawnSync(
    process.execPath,
    [fileURLToPath(new URL(script, import.meta.url)), ...scriptArgs],
    { stdio: 'inherit' },
  );
  if (result.status !== 0) process.exit(result.status ?? 1);
}
