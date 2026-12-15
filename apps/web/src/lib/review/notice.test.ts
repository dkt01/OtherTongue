// @vitest-environment node
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import {
  AGREE_BUTTON,
  AGREE_LABEL,
  NEW_TERMS,
  NOTICE,
  NOTICE_TITLE,
  PRIVACY_LINK,
  PRIVACY_REST,
  PRIVACY_WHO,
  SAVE_FAILED,
  TERMS_VERSION,
  TICK_FIRST,
  type Block,
} from './notice';

const doc = readFileSync(
  fileURLToPath(new URL('../../../../../docs/legal/reviewer-notice.md', import.meta.url)),
  'utf8',
).replaceAll('\r\n', '\n');

/** The text between two headings of the document. */
function between(from: string, to: string): string {
  const start = doc.indexOf(`\n${from}\n`);
  const end = doc.indexOf(`\n${to}\n`, start);
  expect(start, from).toBeGreaterThan(-1);
  expect(end, to).toBeGreaterThan(start);
  return doc.slice(start + from.length + 2, end);
}

/** The screen shows no ADR link. The document writes them in brackets, or after a comma. */
const screenText = (source: string) =>
  source
    .replace(/ \(\[ADR-\d+\]\([^)]*\)(?: D\d+)?\)/g, '')
    .replace(/, \[ADR-\d+\]\([^)]*\)(?: D\d+)?/g, '');

const cells = (line: string) =>
  line
    .slice(1, -1)
    .split('|')
    .map((cell) => cell.trim());

/** The markdown of the two parts: headings, paragraphs, lists and tables. */
function blocks(markdown: string): Block[] {
  return screenText(markdown)
    .split('\n\n')
    .map((part) => part.trim())
    .filter(Boolean)
    .map((part): Block => {
      const lines = part.split('\n');
      const bold = /^\*\*(.+)\*\*$/.exec(part);
      if (bold) return { kind: 'heading', text: bold[1]! };
      if (part.startsWith('### ')) return { kind: 'heading', text: part.slice(4) };
      if (part.startsWith('- ')) return { kind: 'list', items: lines.map((l) => l.slice(2)) };
      if (part.startsWith('|')) {
        const [head, , ...rows] = lines.map(cells);
        return { kind: 'table', columns: head!, rows };
      }
      return { kind: 'text', text: part };
    });
}

describe('the reviewer notice', () => {
  it('has the terms version of the document', () => {
    expect(doc).toContain(`**Terms version:** \`${TERMS_VERSION}\``);
  });

  it('has the title and the body of Part 1', () => {
    expect(between('### Title', '### Body').trim()).toBe(NOTICE_TITLE);
    const body = between('### Body', '### Messages').trim();
    const controls = `\n\n[${PRIVACY_LINK}]\n\n[ ] ${AGREE_LABEL}\n\n[${AGREE_BUTTON}]`;
    expect(body.endsWith(controls)).toBe(true);
    expect(NOTICE).toEqual(blocks(body.slice(0, -controls.length)));
  });

  it('has the messages of Part 1', () => {
    const [table] = blocks(between('### Messages', '## Part 2: privacy note'));
    expect(table).toEqual({
      kind: 'table',
      columns: ['Where', 'Text'],
      rows: [
        ['Button, before the box is ticked', TICK_FIRST],
        ['Save of the agreement fails', SAVE_FAILED],
        ['New terms version', NEW_TERMS],
      ],
    });
  });

  it('has the text of Part 2, from "Who is responsible" to "Changes"', () => {
    const part = between('## Part 2: privacy note', '## Lawyer check before G6');
    const from = part.indexOf('### Who is responsible');
    expect([...PRIVACY_WHO, ...PRIVACY_REST]).toEqual(blocks(part.slice(from)));
  });

  it('has the credit text of content/NOTICE.md', () => {
    const credits = NOTICE.flatMap((block) => (block.kind === 'list' ? block.items : []))
      .map((item) =>
        /^You agree that we give credit without your name\. The credit reads "(.+)"$/.exec(item),
      )
      .filter((match) => match !== null);
    expect(credits).toHaveLength(1);
    const notice = readFileSync(
      fileURLToPath(new URL('../../../../../content/NOTICE.md', import.meta.url)),
      'utf8',
    ).replaceAll('\r\n', '\n');
    expect(notice).toContain(
      `(https://creativecommons.org/licenses/by-sa/4.0/). ${credits[0]![1]}\n`,
    );
  });

  it('shows no link and no bead id', () => {
    expect(JSON.stringify([NOTICE, PRIVACY_WHO, PRIVACY_REST])).not.toMatch(
      /ADR|OtherTongue-|\]\(/,
    );
  });
});
