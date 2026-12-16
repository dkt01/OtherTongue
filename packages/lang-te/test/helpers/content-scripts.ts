/** Every `script` value in the Telugu lexemes and examples, each once. Test helper. */

import { readdirSync, readFileSync } from 'node:fs';

const content = new URL('../../../../content/te/', import.meta.url);

function scripts(value: unknown, out: string[]): string[] {
  if (Array.isArray(value)) for (const v of value) scripts(v, out);
  else if (value !== null && typeof value === 'object') {
    for (const [k, v] of Object.entries(value)) {
      if (k === 'script' && typeof v === 'string') out.push(v);
      else scripts(v, out);
    }
  }
  return out;
}

/** The `script` values of a lexeme, a form or an example: what a script facet can show. */
export function contentScripts(): string[] {
  return [
    ...new Set(
      ['lexemes', 'examples'].flatMap((dir) =>
        readdirSync(new URL(`${dir}/`, content))
          .filter((f) => f.endsWith('.json'))
          .flatMap((f) =>
            scripts(JSON.parse(readFileSync(new URL(`${dir}/${f}`, content), 'utf8')), []),
          ),
      ),
    ),
  ];
}
