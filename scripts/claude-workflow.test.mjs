// Checks the job condition of .github/workflows/claude.yml with example events
// (docs/specs/problem-report.md section 4). The condition uses only property reads, ==, !=,
// &&, ||, parentheses and contains(), so JavaScript can evaluate it. An absent property is
// null in GitHub and undefined here. GitHub ignores case in contains(), and so does this.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';

const workflow = readFileSync(new URL('../.github/workflows/claude.yml', import.meta.url), 'utf8');
const condition = /^ {4}if: \|\r?\n((?: {6}.*\r?\n)+)/m.exec(workflow)?.[1];
assert.ok(condition, 'claude.yml has no job condition');

// The inserted `?.` gives undefined, not a TypeError, for a property that an event does not have.
const run = new Function(
  'github',
  'contains',
  `return Boolean(${condition.replace(/(?<=\w)\.(?=[a-z])/g, '?.')});`,
);
const contains = (text, part) =>
  String(text ?? '')
    .toLowerCase()
    .includes(part.toLowerCase());
const starts = (event_name, event) => run({ event_name, event }, contains);

const owner = { login: 'owner', type: 'User' };
const report = {
  user: { login: 'report-app[bot]', type: 'Bot' },
  title: 'In-app report',
  body: '@claude',
};
const normal = { user: owner, title: 'A task', body: '@claude' };
const ask = { body: '@claude please look', user: owner };

test('no event of an issue that a bot created starts the job', () => {
  assert.equal(starts('issues', { action: 'opened', issue: report }), false);
  assert.equal(starts('issues', { action: 'assigned', issue: report, sender: owner }), false);
  assert.equal(
    starts('issues', { action: 'opened', issue: { ...report, title: '@claude', body: '' } }),
    false,
  );
  assert.equal(starts('issue_comment', { issue: report, comment: ask }), false);
  const reply = { ...ask, user: report.user };
  assert.equal(starts('issue_comment', { issue: report, comment: reply }), false);
});

test('requests in normal issues and pull requests start the job', () => {
  assert.equal(starts('issues', { action: 'opened', issue: normal }), true);
  assert.equal(starts('issues', { action: 'assigned', issue: normal }), true);
  const titleOnly = { ...normal, title: '@claude', body: '' };
  assert.equal(starts('issues', { action: 'opened', issue: titleOnly }), true);
  assert.equal(starts('issue_comment', { issue: normal, comment: ask }), true);
  for (const user of [owner, { login: 'dependabot[bot]', type: 'Bot' }]) {
    const issue = { user, pull_request: { url: 'https://example.invalid/1' } };
    assert.equal(starts('issue_comment', { issue, comment: ask }), true);
  }
  const pull_request = { user: owner };
  assert.equal(starts('pull_request_review_comment', { pull_request, comment: ask }), true);
  assert.equal(starts('pull_request_review', { pull_request, review: ask }), true);
});

test('text without a mention starts no job', () => {
  const quiet = { body: 'thanks', user: owner };
  assert.equal(starts('issues', { issue: { ...normal, body: 'thanks' } }), false);
  assert.equal(starts('issue_comment', { issue: normal, comment: quiet }), false);
  assert.equal(starts('pull_request_review_comment', { comment: quiet }), false);
  assert.equal(starts('pull_request_review', { review: { body: null } }), false);
});
