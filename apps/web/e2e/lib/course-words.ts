// The Telugu words of the course, from the content records (content/te/lexemes). A test that
// checks the width of a word reads them here, so that it has no list of its own that gets old.
//
// Not covered: the example sentences (content/te/examples). An example can have a word that no
// lexeme has, for example a verb with an ending. Thus no test finds such a word if it is too
// wide. A dictionary entry shows an example in the size of running text. If a screen shows a
// word of an example in a large size, add the examples to `courseWords`.
//
// A culture note shows the greetings of a festival in a large size. They are examples, and
// `greetingWords` has their words.
import { readdirSync, readFileSync } from 'node:fs';
import type { Page } from '@playwright/test';

const LEXEMES = new URL('../../../../content/te/lexemes/', import.meta.url);
const EXAMPLES = new URL('../../../../content/te/examples/', import.meta.url);
const FESTIVALS = new URL('../../../../content/te/festivals/', import.meta.url);
const APP_CSS = new URL('../../src/app.css', import.meta.url);
const TELUGU = /[\u0C00-\u0C7F]/;

interface Lexeme {
  script: string;
  forms?: { script: string }[];
}

/**
 * Each Telugu word of the lexemes and of their forms, one time. A word is text with no space in
 * it, with its punctuation. A kin rule (content/te/kin) has no text of its own: its terms are
 * lexemes. The words of the example sentences are not in the list (see the top of this file).
 */
export function courseWords(): string[] {
  const words = new Set<string>();
  for (const file of readdirSync(LEXEMES)) {
    const { script, forms = [] } = JSON.parse(
      readFileSync(new URL(file, LEXEMES), 'utf8'),
    ) as Lexeme;
    for (const text of [script, ...forms.map((form) => form.script)]) {
      for (const word of text.split(/\s+/)) if (TELUGU.test(word)) words.add(word);
    }
  }
  return [...words];
}

/**
 * Each Telugu word of the greetings of the festivals (content/te/festivals), one time. A greeting
 * is an example sentence.
 */
export function greetingWords(): string[] {
  const words = new Set<string>();
  for (const file of readdirSync(FESTIVALS)) {
    const { greetings = [] } = JSON.parse(readFileSync(new URL(file, FESTIVALS), 'utf8')) as {
      greetings?: string[];
    };
    for (const id of greetings) {
      const { script } = JSON.parse(readFileSync(new URL(`${id}.json`, EXAMPLES), 'utf8')) as {
        script: string;
      };
      for (const word of script.split(/\s+/)) if (TELUGU.test(word)) words.add(word);
    }
  }
  return [...words];
}

/**
 * The words in the order of their width in the font of the app, the widest first. The browser of
 * the test measures each word at weight 700, on an empty page that has only the font rule of
 * app.css. Call it before the test opens the app.
 */
export async function widestFirst(page: Page, words: string[]): Promise<string[]> {
  const fontRule = /@font-face \{[^}]+\}/.exec(readFileSync(APP_CSS, 'utf8'))?.[0];
  const family = fontRule && /font-family: ('[^']+')/.exec(fontRule)?.[1];
  if (!fontRule || !family) throw new Error('app.css has no font rule for Telugu');
  const font = `700 100px ${family}`;
  await page.route('**/measure-words', (route) =>
    route.fulfill({
      contentType: 'text/html',
      body: `<!doctype html><style>${fontRule} span { font: ${font}; white-space: nowrap }</style>`,
    }),
  );
  await page.goto('/measure-words');
  const widths = await page.evaluate(
    async ({ font, words }) => {
      const loaded = await document.fonts.load(font, words.join(''));
      if (loaded.length === 0) throw new Error(`The font did not load: ${font}`);
      const span = document.body.appendChild(document.createElement('span'));
      return words.map((word) => {
        span.textContent = word;
        return span.getBoundingClientRect().width;
      });
    },
    { font, words },
  );
  await page.unroute('**/measure-words');
  return words
    .map((word, at) => ({ word, width: widths[at]! }))
    .sort((a, b) => b.width - a.width)
    .map(({ word }) => word);
}
