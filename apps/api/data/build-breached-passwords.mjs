// Make breached-passwords.txt from the SecLists file named in README.md.
// Usage: node apps/api/data/build-breached-passwords.mjs <Pwdb_top-100000.txt>
// Keeps entries of 12 code points or more, as lowercase NFKC, sorted, no duplicates.
// Decodes `$HEX[..]` entries first. Drops an email-like entry, a hash fragment
// (`*` and hex digits) and an entry that is not valid UTF-8 after decoding.
import { readFileSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const input = process.argv[2];
if (!input) {
  console.error('usage: node build-breached-passwords.mjs <source file>');
  process.exit(2);
}

// A `$HEX[..]` entry holds the bytes of the password in hex. Returns the text,
// or null when the bytes are not valid UTF-8.
function decodeHex(line) {
  const match = /^\$hex\[([0-9a-f]*)\]$/i.exec(line);
  if (!match) return line;
  if (match[1].length % 2 !== 0) return null;
  try {
    return new TextDecoder('utf-8', { fatal: true }).decode(Buffer.from(match[1], 'hex'));
  } catch {
    return null;
  }
}

const emailLike = /^[^@\s]+@[^@\s]+\.[a-z]{2,}$/i;
const hashFragment = /^\*[0-9a-f]{8,}$/i;
const entries = new Set();
for (const line of readFileSync(input, 'utf8').split(/\r?\n/)) {
  const text = decodeHex(line);
  if (text === null) continue;
  const form = text.normalize('NFKC').toLowerCase().normalize('NFKC');
  if (emailLike.test(form) || hashFragment.test(form)) continue;
  if ([...form].length >= 12 && !/[\r\n]/.test(form)) entries.add(form);
}
const sorted = [...entries].sort();
const out = join(dirname(fileURLToPath(import.meta.url)), 'breached-passwords.txt');
writeFileSync(out, sorted.join('\n') + '\n');
console.log(`${sorted.length} entries`);
