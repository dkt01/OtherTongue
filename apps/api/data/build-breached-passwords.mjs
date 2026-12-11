// Make breached-passwords.txt from the SecLists file named in README.md.
// Usage: node apps/api/data/build-breached-passwords.mjs <Pwdb_top-100000.txt>
// Keeps entries of 12 code points or more, as lowercase NFKC, sorted, no duplicates.
import { readFileSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const input = process.argv[2];
if (!input) {
  console.error('usage: node build-breached-passwords.mjs <source file>');
  process.exit(2);
}
const entries = new Set();
for (const line of readFileSync(input, 'utf8').split(/\r?\n/)) {
  const form = line.normalize('NFKC').toLowerCase().normalize('NFKC');
  if ([...form].length >= 12 && !/[\r\n]/.test(form)) entries.add(form);
}
const sorted = [...entries].sort();
const out = join(dirname(fileURLToPath(import.meta.url)), 'breached-passwords.txt');
writeFileSync(out, sorted.join('\n') + '\n');
console.log(`${sorted.length} entries`);
