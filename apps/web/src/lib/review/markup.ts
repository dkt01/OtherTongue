/**
 * The text of a review set (docs/specs/review-portal.md section 8, rules 10 and 11): a `**` pair
 * is bold, a `*` pair is italic, and each run of Telugu script has its own language mark. The
 * result is plain text in pieces, so the page never reads a server text as HTML.
 */
export interface Run {
  text: string;
  bold: boolean;
  italic: boolean;
  /** Telugu script. */
  te: boolean;
}

const BOLD = /\*\*([\s\S]+?)\*\*/;
const ITALIC = /\*([^*]+)\*/;
// A run can hold spaces between Telugu words, and ZWNJ and ZWJ inside a word.
const TELUGU = /([\u0c00-\u0c7f](?:[\u0c00-\u0c7f\u200c\u200d]|\s+(?=[\u0c00-\u0c7f]))*)/;

/** With one capture group, the odd pieces of a split are the matches. */
const pieces = (text: string, pattern: RegExp) =>
  text
    .split(new RegExp(pattern, 'g'))
    .map((piece, at) => ({ piece, marked: at % 2 === 1 }))
    .filter(({ piece }) => piece);

/** `plain`: a text of the reviewer, where a star is only a star. */
export function runs(text: string, plain = false): Run[] {
  const marked = (source: string, pattern: RegExp) =>
    plain ? [{ piece: source, marked: false }] : pieces(source, pattern);
  return marked(text, BOLD).flatMap(({ piece, marked: bold }) =>
    marked(piece, ITALIC).flatMap(({ piece: inner, marked: italic }) =>
      pieces(inner, TELUGU).map(({ piece: run, marked: te }) => ({
        text: run,
        bold,
        italic,
        te,
      })),
    ),
  );
}
