/**
 * Reads the screen text of `docs/legal/alpha-1-privacy-note.md` (see "How the app uses this file"
 * there). It knows only the Markdown that the note uses: the title, headings, paragraphs, lists
 * with one level of nested lists, and bold. Everything else stops the build, so that the app
 * never shows a text with a wrong structure. No imports: the Vite config loads this file.
 */

export type Inline = string | { strong: string };
export interface Item {
  content: Inline[];
  items: Inline[][];
}
export type Block =
  | { type: 'heading'; text: string }
  | { type: 'paragraph'; content: Inline[] }
  | { type: 'list'; items: Item[] };
export interface PrivacyNote {
  title: string;
  blocks: Block[];
}

/**
 * The words that the note gives for `[contact address]`, while the page has no way to get the
 * address (bead OtherTongue-5nhv). `parse.test.ts` checks that the note has the same words.
 */
export const NO_CONTACT_ADDRESS =
  'The contact address is not available now. Ask the person who sent you the invite.';

/** A placeholder that the app shows as the note writes it, until the human fills it. */
const AS_WRITTEN = '[off-site backup location and region]';

const START = '<!-- screen-text:start -->';
const END = '<!-- screen-text:end -->';

/** Links, code, italics, HTML, entities, addresses and Telugu (it needs `lang="te"`). */
const UNKNOWN_INLINE = /[*_`<>\\~|[\]\p{Script=Telugu}]|&#?\w+;|:\/\/|www\.|\S@\S/u;

function screenText(markdown: string): string[] {
  const lines = markdown.split(/\r?\n/);
  const marks = (mark: string) => lines.flatMap((line, i) => (line === mark ? [i] : []));
  const [starts, ends] = [marks(START), marks(END)];
  if (starts.length !== 1 || ends.length !== 1 || starts[0]! > ends[0]!) {
    throw new Error(`The note needs one "${START}" line and then one "${END}" line.`);
  }
  return lines.slice(starts[0]! + 1, ends[0]);
}

function unknown(line: string): never {
  throw new Error(`The privacy note has Markdown that the app cannot show: "${line}"`);
}

function inline(text: string): Inline[] {
  const filled = text.replaceAll('[contact address]', NO_CONTACT_ADDRESS);
  // The odd parts are between `**` marks.
  const parts = filled.split('**');
  if (parts.length % 2 === 0) unknown(text);
  return parts.flatMap((part, i): Inline[] => {
    if (UNKNOWN_INLINE.test(part.replaceAll(AS_WRITTEN, ''))) unknown(text);
    if (i % 2 === 0) return part ? [part] : [];
    if (!part || part !== part.trim()) unknown(text);
    return [{ strong: part }];
  });
}

/** A heading has plain text only. */
function plain(text: string): string {
  const [first, ...rest] = inline(text);
  if (typeof first !== 'string' || rest.length) unknown(text);
  return first;
}

export function parsePrivacyNote(markdown: string): PrivacyNote {
  let title = '';
  const blocks: Block[] = [];
  /** True after a line that is not blank: the next one has no blank line before it. */
  let open = false;

  for (const line of screenText(markdown)) {
    if (!line.trim()) {
      open = false;
      continue;
    }
    const match = /^(##|###|-| {2}-) (\S.*?)$/.exec(line);
    const mark = match?.[1];
    const text = match?.[2] ?? line;
    const last = blocks.at(-1);
    if (mark === '##') {
      if (title || blocks.length || open) unknown(line);
      title = plain(text);
    } else if (!title) {
      unknown(line);
    } else if (mark === '###') {
      if (open) unknown(line);
      blocks.push({ type: 'heading', text: plain(text) });
    } else if (mark === '-') {
      const item = { content: inline(text), items: [] };
      if (last?.type === 'list') {
        // A blank line between items makes a different list in Markdown.
        if (!open) unknown(line);
        last.items.push(item);
      } else {
        if (open) unknown(line);
        blocks.push({ type: 'list', items: [item] });
      }
    } else if (mark) {
      const parent = open && last?.type === 'list' ? last.items.at(-1) : undefined;
      if (!parent) unknown(line);
      parent.items.push(inline(text));
    } else {
      // A second line of a paragraph or of an item, or a block that starts with another mark.
      if (open || /^(\s|#|[-+]( |$)|\d+[.)] |[-=]{3})/.test(line)) unknown(line);
      blocks.push({ type: 'paragraph', content: inline(line.trimEnd()) });
    }
    open = true;
  }
  if (!title) throw new Error('The privacy note has no "## " title in its screen text.');
  return { title, blocks };
}
