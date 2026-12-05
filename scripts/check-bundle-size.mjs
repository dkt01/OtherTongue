// Fail if the PWA's initial JavaScript (gzip) exceeds the budget.
// Budget is a guard for low-end phones; architect-frontend owns the number.
// Run after `npm run build`.
import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { gzipSync } from 'node:zlib';

const BUDGET_KB = 60;
const dir = join('apps', 'web', 'dist', 'assets');

let files;
try {
  files = readdirSync(dir).filter((f) => f.endsWith('.js'));
} catch {
  console.error(`No build output in ${dir}. Run "npm run build" first.`);
  process.exit(1);
}

const total = files.reduce((sum, f) => sum + gzipSync(readFileSync(join(dir, f))).length, 0) / 1024;
console.log(
  `App JS (gzip): ${total.toFixed(1)} kB of ${BUDGET_KB} kB budget (${files.length} files)`,
);
if (total > BUDGET_KB) {
  console.error(
    'Bundle size budget exceeded. Reduce the bundle or ask architect-frontend to change the budget.',
  );
  process.exit(1);
}
