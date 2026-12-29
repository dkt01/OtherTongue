import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';

describe('card-list.css', () => {
  // The file stays loaded, and Settings and Help also have `.path .cards`.
  it('changes only the review pages', () => {
    // The path is from apps/web, where Vitest runs.
    const css = readFileSync('src/lib/review/card-list.css', 'utf8').replace(
      /\/\*[\s\S]*?\*\//g,
      '',
    );
    const selectors = [...css.matchAll(/([^{}@]+)\{/g)].map((found) => found[1]!.trim());
    // Each selector of a list. A comma inside `:is()` does not split.
    const rules = selectors
      .filter((selector) => !selector.startsWith('media '))
      .flatMap((list) => list.split(/,(?![^()]*\))/).map((selector) => selector.trim()));
    expect(rules.length).toBeGreaterThan(10);
    for (const selector of rules) expect(selector).toMatch(/^\.path:where\(\.review\) /);
  });
});
