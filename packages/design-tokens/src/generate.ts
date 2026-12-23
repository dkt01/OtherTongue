// The generator of the design tokens (ADR-0021, section 2.3; docs/building.md, "Design token
// data"). It reads the token data, the pair list and the inputs of the Telugu skin, and it runs
// the palette recipe.
//
//   node packages/design-tokens/src/generate.ts [--check] [--css]
//
// With no option, it writes the tables of docs/design-standard/reference/.
//   --css    Also the 2 token files of the web app (apps/web/src/tokens/).
//   --check  Write nothing. Exit 1 if a file is not equal to the generator output.
// It writes nothing, and exits 1, if the skin breaks a rule for the recipe inputs or if a pair is
// below its least ratio.
import { mkdirSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';

import { DataError, loadSources, ROOT } from './data.ts';
import { cssFiles, oldFiles, referenceFiles, skinReport } from './files.ts';
import { RecipeError } from './recipe.ts';

async function main(args: string[]): Promise<number> {
  const unknown = args.filter((arg) => arg !== '--check' && arg !== '--css');
  if (unknown.length > 0) {
    console.error(`Unknown option: ${unknown.join(' ')}. The options are --check and --css.`);
    return 2;
  }
  const sources = loadSources();
  const report = skinReport(sources);
  if (report.problems.length > 0) {
    for (const problem of report.problems) console.error(problem);
    console.error(
      'The skin is not usable. Change its recipe inputs. Do not correct a color by hand (docs/design-standard/color/recipe.md).',
    );
    return 1;
  }
  const files = referenceFiles(sources, report);
  if (args.includes('--css')) files.push(...(await cssFiles(sources, report)));

  if (args.includes('--check')) {
    const old = oldFiles(files);
    for (const line of old) console.error(line);
    if (old.length > 0) {
      console.error('Run `npm run tokens:generate` and commit the files that it changes.');
      return 1;
    }
    console.log(`The ${files.length} generated files are current.`);
    return 0;
  }
  for (const { path, text } of files) {
    const full = join(ROOT, path);
    mkdirSync(dirname(full), { recursive: true });
    writeFileSync(full, text);
    console.log(`Wrote ${path}`);
  }
  return 0;
}

try {
  process.exitCode = await main(process.argv.slice(2));
} catch (error) {
  if (!(error instanceof DataError) && !(error instanceof RecipeError)) throw error;
  console.error(error.message);
  process.exitCode = 1;
}
