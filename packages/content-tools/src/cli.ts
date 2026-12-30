import { existsSync } from 'node:fs';
import { resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { escapeControl, formatError } from './errors.ts';
import { formatSummary } from './summary.ts';
import { formatLessonStates } from './lesson-states.ts';
import { validateContent } from './validate.ts';
import { formatReady } from './ready.ts';
import { formatReport } from './verification-report.ts';
import { formatFestivalReport } from './festival-report.ts';

const repoRoot = resolve(fileURLToPath(import.meta.url), '../../../..');

const USAGE = 'Usage: npm run content:validate [-- [--root <content folder>] [--base <git ref>]]';

function main(argv: string[]): number {
  let root = resolve(repoRoot, 'content');
  let base: string | undefined;
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    if (a === '--root') {
      const value = argv[++i];
      if (value === undefined) {
        console.error('--root needs a value: the content folder.');
        return 2;
      }
      root = resolve(value);
    } else if (a === '--base') {
      const value = argv[++i];
      if (!value || value.startsWith('-')) {
        console.error(`--base needs a value: a git ref that does not start with "-".\n${USAGE}`);
        return 2;
      }
      base = value;
    } else {
      console.error(`Unknown argument: ${a}\n${USAGE}`);
      return 2;
    }
  }
  if (!existsSync(root)) {
    console.error(`Content folder not found: ${root}`);
    return 2;
  }
  const result = validateContent({
    root,
    schemaDir: resolve(repoRoot, 'content', 'schema', 'v1'),
    base,
    repoDir: root === resolve(repoRoot, 'content') ? repoRoot : root,
  });
  const { errors, warnings, filesChecked, summary, lessons, baseCommit } = result;
  for (const w of warnings) console.error(`warning: ${formatError(w)}`);
  for (const e of errors) console.error(formatError(e));
  const line = `Checked ${filesChecked} content file(s): ${errors.length} error(s), ${warnings.length} warning(s).`;
  const notice =
    baseCommit === undefined
      ? 'Notice: the rules that compare with a base commit are skipped, and the verification report is not printed. To run them, add --base <git ref>.'
      : `Base rules compared with commit ${baseCommit}.`;
  const text = `${formatSummary(summary)}
${formatLessonStates(lessons)}
${formatReady(result.ready)}
${result.verification ? `${formatReport(result.verification)}\n` : ''}${result.festivalReport ? `${formatFestivalReport(result.festivalReport)}\n` : ''}${line}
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
