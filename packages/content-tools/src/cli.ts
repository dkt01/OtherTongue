import { existsSync } from 'node:fs';
import { resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { escapeControl, formatError } from './errors.ts';
import { formatSummary } from './summary.ts';
import { formatLessonStates } from './lesson-states.ts';
import { validateContent } from './validate.ts';

const repoRoot = resolve(fileURLToPath(import.meta.url), '../../../..');

function main(argv: string[]): number {
  let root = resolve(repoRoot, 'content');
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    if (a === '--root') {
      const value = argv[++i];
      if (value === undefined) {
        console.error('--root needs a value: the content folder.');
        return 2;
      }
      root = resolve(value);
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
  const { errors, warnings, filesChecked, summary, lessons } = validateContent({
    root,
    schemaDir: resolve(repoRoot, 'content', 'schema', 'v1'),
  });
  for (const w of warnings) console.error(`warning: ${formatError(w)}`);
  for (const e of errors) console.error(formatError(e));
  const line = `Checked ${filesChecked} content file(s): ${errors.length} error(s), ${warnings.length} warning(s).`;
  const notice =
    'Notice: the change rule against a base (ADR-0008 check 9) is not run; there is no --base option yet.';
  const text = `${formatSummary(summary)}
${formatLessonStates(lessons)}
${line}
${notice}`;
  if (errors.length > 0) {
    console.error(text);
    return 1;
  }
  console.log(text);
  return 0;
}

try {
  process.exitCode = main(process.argv.slice(2));
} catch (e) {
  // An unexpected exception is exit code 2, not 1 ("the content has errors").
  console.error(
    `The validator failed: ${escapeControl(e instanceof Error ? e.message : String(e))}`,
  );
  process.exitCode = 2;
}
