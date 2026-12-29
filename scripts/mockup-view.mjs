// Prints a design mockup in short lines, so that an agent can read it by line range.
// Some mockups are built by a script and hold one line of more than 100,000 characters.
// The mockup file does not change.
// Run: node scripts/mockup-view.mjs <mockup.html> > <copy.txt>
import { readFileSync } from 'node:fs';
import { pathToFileURL } from 'node:url';

export const WIDTH = 200;

/** Cuts one line into parts of at most WIDTH characters, at the best break that each part has. */
function cut(line) {
  const parts = [];
  let rest = line;
  while (rest.length > WIDTH) {
    // Between two tags or after a CSS rule, else at a space, else in the middle of a word.
    // Each search starts where the part can still end at WIDTH characters.
    let at = Math.max(rest.lastIndexOf('><', WIDTH - 1) + 1, rest.lastIndexOf('}', WIDTH - 1) + 1);
    if (at <= 0) at = rest.lastIndexOf(' ', WIDTH);
    if (at <= 0) at = WIDTH;
    // Do not split a surrogate pair.
    const code = rest.charCodeAt(at - 1);
    if (code >= 0xd800 && code <= 0xdbff) at -= 1;
    parts.push(rest.slice(0, at));
    rest = rest.slice(at);
  }
  parts.push(rest);
  return parts;
}

/** The readable form of a mockup: no base64 data, and no long line. */
export function view(html) {
  return html
    .replace(/(;base64,)([A-Za-z0-9+/=]{100,})/g, (_, mark, data) => {
      return `${mark}[${data.length} characters]`;
    })
    .split(/\r?\n/)
    .flatMap(cut)
    .join('\n');
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const file = process.argv[2];
  if (!file) {
    console.error('Usage: node scripts/mockup-view.mjs <mockup.html>');
    process.exit(2);
  }
  process.stdout.write(view(readFileSync(file, 'utf8')));
}
