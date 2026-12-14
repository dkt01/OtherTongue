// @vitest-environment node
import { readFileSync } from 'node:fs';
import note from 'virtual:privacy-note';
import { describe, expect, it } from 'vitest';
import { NO_CONTACT_ADDRESS } from './contact';
import { parsePrivacyNote } from './parse';

const wrap = (text: string) =>
  `# File\n\nInternal [link](x).\n\n<!-- screen-text:start -->\n\n${text}\n\n<!-- screen-text:end -->\n\nBead OtherTongue-1.\n`;
const parse = (body: string) => parsePrivacyNote(wrap(`## Title\n\n${body}`));

describe('parsePrivacyNote', () => {
  it('reads the title, headings, paragraphs, nested lists and bold', () => {
    const body = [
      'Intro **very** short.',
      '',
      '### One',
      '',
      '- **Account:**',
      '  - your name',
      '  - your address',
      '- **Invite:** when.',
    ].join('\n');
    expect(parse(body)).toEqual({
      title: 'Title',
      blocks: [
        { type: 'paragraph', content: ['Intro ', { strong: 'very' }, ' short.'] },
        { type: 'heading', text: 'One' },
        {
          type: 'list',
          items: [
            {
              content: [{ strong: 'Account:' }],
              items: [['your name'], ['your address']],
            },
            { content: [{ strong: 'Invite:' }, ' when.'], items: [] },
          ],
        },
      ],
    });
  });

  it('reads a file with Windows line ends', () => {
    expect(parsePrivacyNote(wrap('## Title\n\nText.').replaceAll('\n', '\r\n')).title).toBe(
      'Title',
    );
  });

  it('marks the place of the contact address', () => {
    expect(parse('Contact address: [contact address]. Thanks.').blocks).toEqual([
      { type: 'paragraph', content: ['Contact address: ', { contact: true }, '. Thanks.'] },
    ]);
  });

  it.each([
    ['a link', 'See [here](https://example.org).'],
    ['an unknown placeholder', 'Kept for [some time].'],
    ['the address in bold', '**[contact address]**'],
    ['code', 'The `cookie`.'],
    ['italics', 'A *small* test.'],
    ['an underscore', 'A _small_ test.'],
    ['bold with no end', 'A **small test.'],
    ['HTML', 'A<br>test.'],
    ['an entity', 'A &amp; B.'],
    ['a bare address', 'See www.example.org.'],
    ['an email address', 'Write to a@example.org.'],
    ['Telugu text', 'The word అమ్మ.'],
    ['a deeper heading', '#### Four'],
    ['a second title', '## Again'],
    ['a numbered list', '1. One'],
    ['a list with stars', '* One'],
    ['a list three levels deep', '- a\n  - b\n    - c'],
    ['a nested item with no parent', '  - b'],
    ['a table', '| a |\n| - |'],
    ['a quote', '> Said.'],
    ['a line break in a paragraph', 'One\ntwo.'],
    ['a line break in an item', '- One\ntwo.'],
    ['a blank line in a list', '- a\n\n- b'],
    ['a list with no blank line before it', 'Text.\n- a'],
    ['a rule', 'Text.\n\n---'],
  ])('stops at %s', (_name, body) => {
    expect(() => parse(body)).toThrow('has Markdown that the app cannot show');
  });

  it.each([
    ['no marks', '## Title', 'The note needs one'],
    ['two start marks', `<!-- screen-text:start -->\n${wrap('## Title')}`, 'The note needs one'],
    ['text before the title', wrap('Text.'), 'has Markdown that the app cannot show'],
    ['no title', wrap(''), 'has no "## " title'],
  ])('stops at a file with %s', (_name, markdown, message) => {
    expect(() => parsePrivacyNote(markdown)).toThrow(message);
  });
});

describe('the Alpha 1 note', () => {
  const file = readFileSync(
    new URL('../../../../../docs/legal/alpha-1-privacy-note.md', import.meta.url),
    'utf8',
  );
  const screen = file.split(/^<!-- screen-text:(?:start|end) -->\r?$/m)[1]!;

  it('gives the words that show when there is no contact address', () => {
    expect(file).toContain(`"${NO_CONTACT_ADDRESS}"`);
  });

  it('has one place for the contact address', () => {
    expect(JSON.stringify(note).match(/\{"contact":true\}/g)).toHaveLength(1);
  });

  it('has the title and the sections in order', () => {
    expect(note.title).toBe('Your data in Alpha 1');
    expect(note.blocks.flatMap((b) => (b.type === 'heading' ? [b.text] : []))).toEqual(
      [...screen.matchAll(/^### (.+?)\r?$/gm)].map((m) => m[1]),
    );
  });

  it('keeps every list item of the screen text', () => {
    const count = note.blocks.reduce(
      (sum, block) =>
        sum +
        (block.type === 'list' ? block.items.reduce((n, item) => n + 1 + item.items.length, 0) : 0),
      0,
    );
    expect(count).toBe(screen.match(/^ *- /gm)!.length);
  });

  it('has nothing from the internal parts of the file', () => {
    expect(JSON.stringify(note)).not.toMatch(/OtherTongue|ADR-|\bbead\b|docs\/|\.md|lawyer/i);
  });
});
