import { existsSync } from 'node:fs';
import { resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { formatError } from './errors.ts';
import { validateContent } from './validate.ts';

const repoRoot = resolve(fileURLToPath(import.meta.url), '../../../..');

function main(argv: string[]): number {
  let root = resolve(repoRoot, 'content');
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    if (a === '--root' && argv[i + 1] !== undefined) {
      root = resolve(argv[++i] as string);
    } else {
      console.error(
        `Unknown argument: ${a}\nUsage: npm run content:validate [-- --root <content folder>]`,
      );
      return 2;
    }
  }
  if (!existsSync(root)) {
    console.error(`Content folder not found: ${root}`);
    return 2;
  }
  const { errors, filesChecked } = validateContent({
    root,
    schemaDir: resolve(repoRoot, 'content', 'schema', 'v1'),
  });
  for (const e of errors) console.error(formatError(e));
  const summary = `Checked ${filesChecked} content file(s): ${errors.length} error(s).`;
  if (errors.length > 0) {
    console.error(summary);
    return 1;
  }
  console.log(summary);
  return 0;
}

process.exitCode = main(process.argv.slice(2));
