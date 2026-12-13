/** The batch guide (.claude/skills/content-batch) and its example batch file stay valid. */
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, test } from 'node:test';
import { parseBatch } from '../src/batches.ts';
import { CATEGORY_ASPECTS, REFUSED_CATEGORIES } from '../src/portal-tables.ts';
import { parseBatch as parseReviewBatch, unsupportedReason } from '../src/review/batch.ts';
import { renderEmails } from '../src/review/render.ts';

const ROOT = resolve(import.meta.dirname, '../../..');
const read = (path: string) => readFileSync(resolve(ROOT, path), 'utf8');
const example = read('content/fixtures/review-portal/example-batch.md');
const guide = read('.claude/skills/content-batch/SKILL.md');
const agent = read('.claude/agents/linguist.md');
const categories = [...CATEGORY_ASPECTS.keys()].filter((c) => !REFUSED_CATEGORIES.includes(c));

// Two parsers read a batch file: `parseBatch` is the validator's (row categories and problems).
// `parseReviewBatch` is the email and portal tools' (row order, cells and choices).
describe('batch guide', () => {
  const { file, problems } = parseBatch(
    'example-batch',
    'content/fixtures/review-portal/example-batch.md',
    example,
  );

  test('the example batch passes the validator', () => {
    assert.deepEqual(problems, []);
  });

  test('the example batch has a row of each category that a text batch can use', () => {
    const used = new Set([...file.rows.values()].map((r) => r.category));
    assert.deepEqual([...used].sort(), [...categories].sort());
  });

  test('the email path takes the example batch', () => {
    const batch = parseReviewBatch(example);
    assert.equal(unsupportedReason(batch), undefined);
    assert.equal(batch.rows.length, file.rows.size);
    const emails = renderEmails(batch, 30);
    assert.equal(emails.length, 1);
    assert.match(emails[0]?.text ?? '', /\(1\) tatayya/);
    assert.doesNotMatch(emails[0]?.text ?? '', /For the team|Row map/);
  });

  test('doubtful groups come first in the example batch', () => {
    const { rows } = parseReviewBatch(example);
    const group = (id: string) => id.replace(/[a-z]$/, '');
    const doubtful = new Set(
      rows.filter((r) => r.cells.some((c) => c.header === 'Why we ask')).map((r) => group(r.id)),
    );
    const order = [...new Set(rows.map((r) => group(r.id)))];
    assert.ok(doubtful.size > 0);
    assert.deepEqual(new Set(order.slice(0, doubtful.size)), doubtful);
  });

  test('the example rows of the guide agree with the example batch', () => {
    const rows = parseReviewBatch(guide).rows;
    const ids = rows.map((r) => r.id);
    assert.equal(new Set(ids).size, ids.length, 'a row ID appears twice in the guide');
    const inExample = new Map(parseReviewBatch(example).rows.map((r) => [r.id, r.choices]));
    for (const row of rows) assert.deepEqual(row.choices, inExample.get(row.id), row.id);
    const shown = parseBatch('guide', 'guide', guide).file.rows;
    for (const [id, row] of shown) assert.equal(row.category, file.rows.get(id)?.category, id);
    assert.deepEqual(
      [...new Set([...shown.values()].map((r) => r.category))].sort(),
      [...categories].sort(),
    );
  });

  test('the example rows of the agent file agree with the example batch', () => {
    const rows = parseReviewBatch(agent).rows;
    assert.equal(rows.length, 2);
    const inExample = new Map(parseReviewBatch(example).rows.map((r) => [r.id, r.choices]));
    for (const row of rows) assert.deepEqual(row.choices, inExample.get(row.id), row.id);
  });
});
