import { existsSync } from 'node:fs';
import { resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { formatError } from './errors.ts';
import { formatSummary } from './summary.ts';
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
  const { errors, warnings, filesChecked, summary } = validateContent({
    root,
    schemaDir: resolve(repoRoot, 'content', 'schema', 'v1'),
  });
  for (const w of warnings) console.error(`warning: ${formatError(w)}`);
  for (const e of errors) console.error(formatError(e));
  const line = `Checked ${filesChecked} content file(s): ${errors.length} error(s), ${warnings.length} warning(s).`;
  const text = `${formatSummary(summary)}
${line}`;
  if (errors.length > 0) {
    console.error(text);
    return 1;
  }
  console.log(text);
  return 0;
}

process.exitCode = main(process.argv.slice(2));
