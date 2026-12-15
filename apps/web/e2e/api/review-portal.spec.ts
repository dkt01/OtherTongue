// The review portal from end to end, against the real API (docs/specs/review-portal.md, bead
// OtherTongue-fx8t.28). One reviewer on a phone (360x800) answers a synthetic batch, loses the
// network in the middle, changes an answer and comes back. Then the operator exports the answers
// and the apply tool fills a copy of the batch file. All data is made up.
//
// The batch file fixes the role ID and the batch number, and each can exist once in a database. So
// the test runs once for each run of the suite (each run makes a new database): no --repeat-each.
import AxeBuilder from '@axe-core/playwright';
import { expect, type Page } from '@playwright/test';
import { randomBytes } from 'node:crypto';
import { fileURLToPath } from 'node:url';
import { readFileSync } from 'node:fs';
import { buildNumber } from '../../build-number';
import { adminCommand, makeUser, signInDevice, test } from '../lib/real-api';
import {
  BATCH,
  exportFolder,
  makeBatchRepository,
  ROLE_ID,
  tool,
  writeExport,
} from '../lib/review-portal';

test.use({ viewport: { width: 360, height: 800 } });

// WCAG 2.0 to 2.2, levels A and AA, as in e2e/axe.spec.ts.
const TAGS = ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa'];

async function expectNoViolations(page: Page) {
  const results = await new AxeBuilder({ page }).withTags(TAGS).analyze();
  const found = results.violations.flatMap((v) =>
    v.nodes.map((node) => `${v.id}: ${node.target.join(' ')} (${v.helpUrl})`),
  );
  expect(found).toEqual([]);
}

const h1 = (page: Page) => page.getByRole('heading', { level: 1 });
const card = (page: Page, at: number) =>
  page.getByRole('button', { name: new RegExp(`Card ${at} of 10`) });
const button = (page: Page, name: string) => page.getByRole('button', { name, exact: true });
const tab = (page: Page, name: 'Queue' | 'My answers') =>
  page.getByRole('navigation', { name: 'Views' }).getByRole('button', { name, exact: true });
const unsent = (page: Page) => page.evaluate(() => window.otReviewOutbox!.unsent.answers);
const part = (page: Page, question: RegExp) => page.getByRole('group', { name: question });

/** Tap one choice of a part. */
const choose = (page: Page, question: RegExp, choice: string) =>
  part(page, question).getByText(choice, { exact: true }).click();

/** Write a text in the field of a part with no choices, and send it. */
async function write(page: Page, text: string) {
  await page.getByLabel('Your answer').fill(text);
  await button(page, 'Send this answer').click();
}

/** The cell of the last column ("Your answer") in the row of a batch file. */
function answerCell(file: string, rowId: string) {
  const line = readFileSync(file, 'utf8')
    .split(/\r?\n/)
    .find((each) => each.startsWith(`| ${rowId} |`));
  if (!line) throw new Error(`no row ${rowId}`);
  return line.split('|').at(-2)!.trim();
}

interface Export {
  export_id: string;
  sets: {
    answers: { row_id: string; reviewer: string; kind: string; cell: string; fork: boolean }[];
    comments: { row_id: string; reviewer: string; text: string }[];
  }[];
}

/** A key for an answer: the API takes a UUIDv7 (docs/specs/review-portal.md section 2.1). */
function uuidV7() {
  const bytes = randomBytes(16);
  bytes.writeUIntBE(Date.now(), 0, 6);
  bytes[6] = (bytes[6]! & 0x0f) | 0x70;
  bytes[8] = (bytes[8]! & 0x3f) | 0x80;
  const hex = bytes.toString('hex');
  return [
    hex.slice(0, 8),
    hex.slice(8, 12),
    hex.slice(12, 16),
    hex.slice(16, 20),
    hex.slice(20),
  ].join('-');
}

const answersOf = (data: Export) => data.sets.flatMap((set) => set.answers);
const commentsOf = (data: Export) => data.sets.flatMap((set) => set.comments);

/** Call a review route from the page, as the app does. */
function review(page: Page, method: 'GET' | 'PUT', path: string, body?: unknown) {
  const build = buildNumber(fileURLToPath(new URL('.', import.meta.url)));
  return page.evaluate(
    async ({ method, path, body, build }) => {
      const headers: Record<string, string> = { 'OT-App-Build': build };
      if (body !== undefined) headers['Content-Type'] = 'application/json';
      const response = await fetch(path, {
        method,
        headers,
        body: body === undefined ? undefined : JSON.stringify(body),
      });
      const text = await response.text();
      return { status: response.status, body: text ? (JSON.parse(text) as unknown) : null };
    },
    { method, path, body, build },
  );
}

test('a reviewer answers on a phone, loses the network, and the answers reach the batch file', async ({
  page,
  context,
}) => {
  test.setTimeout(5 * 60_000);

  // ---- The operator sets up: the role, the batch file and its set ------------------------------
  const user = await makeUser();
  await adminCommand(['reviewer', 'grant', user.username, ROLE_ID]);
  const batch = makeBatchRepository();
  const loaded = await adminCommand(['review', 'load'], batch.set);
  expect(loaded.stdout + loaded.stderr).toContain('Loaded batch 901: 16 items');
  await signInDevice(context, user);

  // ---- The notice, then the queue --------------------------------------------------------------
  await page.goto('/review');
  await expect(h1(page)).toHaveText('Before you start');
  await expectNoViolations(page);
  await page.getByRole('checkbox', { name: /I am 18 or older/ }).check();
  await page.getByRole('button', { name: 'Agree and start' }).click();
  await expect(h1(page)).toHaveText('Review queue');
  await expect(page.getByText('0 of 10 cards answered.')).toBeVisible();
  await expect(card(page, 1)).toHaveAttribute('aria-expanded', 'true');
  await expectNoViolations(page);

  // ---- Cards 1 to 5, with a good connection ----------------------------------------------------
  // Card 1: five parts, the categories romanization and main-spelling.
  await choose(page, /as thathayya\?/, 'yes');
  await choose(page, /as tatayya\?/, 'yes');
  await choose(page, /as thaathayya\?/, 'no');
  await part(page, /as taatayya\?/)
    .getByText('Other. I will write it.')
    .click();
  await page.getByLabel('Other: write it here').fill('I type it with one a');
  await button(page, 'Send this answer').click();
  await choose(page, /do you type most often/, 'thathayya');
  await expect(card(page, 2)).toHaveAttribute('aria-expanded', 'true');
  // Card 2: register. Card 3: script. Card 4: meaning.
  await choose(page, /How formal or casual/, 'normal');
  await choose(page, /Telugu word for "son"/, 'కొడుకు');
  await choose(page, /younger brother/, 'yes');
  // Card 5: a part with no choices.
  await expect(card(page, 5)).toHaveAttribute('aria-expanded', 'true');
  await write(page, 'బడి');
  await expect(card(page, 6)).toHaveAttribute('aria-expanded', 'true');
  await expect(page.getByText('Not sent')).toHaveCount(0);
  await expect.poll(() => unsent(page)).toBe(0);

  // ---- Resume: the page loads again, and the server has each answer ----------------------------
  await page.reload();
  await expect(h1(page)).toHaveText('Review queue');
  await expect(page.getByText('5 of 10 cards answered.')).toBeVisible();
  await expect(card(page, 1)).toContainText('Done');
  await card(page, 4).click();
  await expect(part(page, /younger brother/).getByRole('radio', { name: 'yes' })).toBeChecked();
  await card(page, 6).click();

  // ---- The network is lost in the middle -------------------------------------------------------
  await context.setOffline(true);
  await expect(page.getByText('You are offline. Review needs a connection.')).toBeVisible();
  await choose(page, /natural and common way/, 'yes');
  await choose(page, /అమ్మ/, 'yes');
  await choose(page, /నాన్న/, 'yes');
  await choose(page, /ఇల్లు/, 'yes');
  await expect.poll(() => unsent(page)).toBe(4);
  await expect(page.getByRole('alert').filter({ hasText: 'Not sent' }).first()).toBeVisible();
  await expect(card(page, 6)).toContainText('Not sent');
  await expectNoViolations(page);

  // ---- The network is back: the page sends each answer, with no tap ----------------------------
  await context.setOffline(false);
  await expect.poll(() => unsent(page)).toBe(0);
  await expect(page.getByText('Not sent')).toHaveCount(0);
  await expect(card(page, 8)).toHaveAttribute('aria-expanded', 'true');

  // Card 8: the kin question.
  await choose(page, /Does she call him/, 'she uses it only when she talks about him');
  await expect(card(page, 9)).toHaveAttribute('aria-expanded', 'true');
  await expect(page.getByText('8 of 10 cards answered.')).toBeVisible();

  // ---- Change one answer in "My answers" -------------------------------------------------------
  await tab(page, 'My answers').click();
  await expect(h1(page)).toHaveText('My answers');
  await expect(card(page, 4)).toContainText('Your answer: yes');
  await expectNoViolations(page);
  await card(page, 4).click();
  await choose(page, /younger brother/, 'no');
  await expect(card(page, 4)).toContainText('Your answer: no');
  await expect.poll(() => unsent(page)).toBe(0);
  await expect(page.getByText('Not sent')).toHaveCount(0);

  // ---- The first export ------------------------------------------------------------------------
  const folder = exportFolder();
  const first = JSON.parse((await adminCommand(['review', 'export', 'create'])).stdout) as Export;
  // The answers of cards 1 to 8: 5 + 5 + 3 + 1 rows. The change of card 4 is the latest answer.
  const expected: Record<string, [string, string]> = {
    'B901-01a': ['choice', 'yes'],
    'B901-01b': ['choice', 'yes'],
    'B901-01c': ['choice', 'no'],
    'B901-01d': ['other', 'other: I type it with one a'],
    'B901-01e': ['choice', 'thathayya'],
    'B901-02': ['choice', 'normal'],
    'B901-03': ['choice', 'కొడుకు'],
    'B901-04': ['choice', 'no'],
    'B901-05': ['text', 'బడి'],
    'B901-06': ['choice', 'yes'],
    'B901-07a': ['choice', 'yes'],
    'B901-07b': ['choice', 'yes'],
    'B901-07c': ['choice', 'yes'],
    'B901-08': ['choice', 'she uses it only when she talks about him'],
  };
  expect(Object.fromEntries(answersOf(first).map((a) => [a.row_id, [a.kind, a.cell]]))).toEqual(
    expected,
  );
  expect(answersOf(first).every((a) => a.reviewer === ROLE_ID && !a.fork)).toBe(true);
  expect(commentsOf(first)).toEqual([]);
  // The export names a role ID and no account.
  expect(JSON.stringify(first)).not.toContain(user.username);
  expect(JSON.stringify(first)).not.toContain(user.userId);

  // ---- The apply tool fills a copy of the batch file -------------------------------------------
  const firstFile = writeExport(folder, 'export-1.json', JSON.stringify(first, null, 2));
  const dry = tool(batch.root, 'review/apply-cli.ts', firstFile);
  expect(dry.code, dry.stderr).toBe(0);
  expect(dry.stdout).toContain('Cells to fill: 14');
  expect(answerCell(batch.batchFile, 'B901-01a')).toBe('');
  const written = tool(batch.root, 'review/apply-cli.ts', firstFile, '--write');
  expect(written.code, written.stderr).toBe(0);
  for (const [row, [, cell]] of Object.entries(expected)) {
    expect(answerCell(batch.batchFile, row), row).toBe(cell);
  }
  batch.commit('Add the answers of export 1');

  // ---- After the export, the answers are final, and a comment is the only change ---------------
  await page.reload();
  await expect(page.getByText('8 of 10 cards answered.')).toBeVisible();
  await tab(page, 'My answers').click();
  await expect(card(page, 4)).toContainText('Final');
  await card(page, 4).click();
  await expect(page.getByText('This answer is final. You cannot change it.')).toBeVisible();
  await expect(part(page, /younger brother/).getByRole('radio', { name: 'yes' })).toBeDisabled();
  await page
    .getByLabel('Comment for the team (optional)')
    .fill('Please ask me about this word again');
  await button(page, 'Save comment').click();
  await expect(page.getByRole('list', { name: 'Your comments' })).toContainText('Please ask me');
  await expect.poll(() => unsent(page)).toBe(0);
  await expectNoViolations(page);
  // The server refuses a new answer for an exported pair.
  const items = (await review(
    page,
    'GET',
    `/api/v1/review/assignments/${await assignmentId(page)}/items`,
  )) as { body: { items: { item_id: string; row_id: string }[] } };
  const item = (row: string) => items.body.items.find((each) => each.row_id === row)!.item_id;
  const refused = await review(page, 'PUT', `/api/v1/review/answers/${uuidV7()}`, {
    assignment_id: await assignmentId(page),
    item_id: item('B901-02'),
    kind: 'choice',
    choice: 'casual',
    replaces: null,
  });
  expect(refused).toEqual({ status: 409, body: { error: 'item_exported' } });

  // ---- Card 9 in the UI, then a second export while the last answer arrives --------------------
  await tab(page, 'Queue').click();
  await expect(card(page, 9)).toHaveAttribute('aria-expanded', 'true');
  await choose(page, /more than one కన్ను/, 'yes');
  await expect(card(page, 10)).toHaveAttribute('aria-expanded', 'true');
  await expect.poll(() => unsent(page)).toBe(0);
  const lastAnswer = review(page, 'PUT', `/api/v1/review/answers/${uuidV7()}`, {
    assignment_id: await assignmentId(page),
    item_id: item('B901-10'),
    kind: 'text',
    text: 'మామ',
    replaces: null,
  });
  const second = adminCommand(['review', 'export', 'create']);
  expect((await lastAnswer).status).toBe(201);
  const rest: Export[] = [];
  for (let next = await second; ; next = await adminCommand(['review', 'export', 'create'])) {
    if (next.stdout.trim() === '') break;
    rest.push(JSON.parse(next.stdout) as Export);
  }
  // Each answer and the comment are in one export, and no earlier answer comes again.
  const later = rest.flatMap(answersOf);
  expect(later.map((a) => [a.row_id, a.cell]).sort()).toEqual([
    ['B901-09', 'yes'],
    ['B901-10', 'మామ'],
  ]);
  expect(rest.flatMap(commentsOf)).toEqual([
    { row_id: 'B901-04', reviewer: ROLE_ID, text: 'Please ask me about this word again' },
  ]);
  for (const [at, data] of rest.entries()) {
    const file = writeExport(folder, `export-${at + 2}.json`, JSON.stringify(data, null, 2));
    const applied = tool(batch.root, 'review/apply-cli.ts', file, '--write');
    expect(applied.code, applied.stderr).toBe(0);
    if (commentsOf(data).length > 0) expect(applied.stdout).toContain('Please ask me');
  }
  expect(answerCell(batch.batchFile, 'B901-09')).toBe('yes');
  expect(answerCell(batch.batchFile, 'B901-10')).toBe('మామ');

  // ---- The filled batch file is a valid batch file ---------------------------------------------
  const valid = tool(batch.root, 'cli.ts', '--root', `${batch.root}/content`);
  expect(valid.code, `${valid.stdout}${valid.stderr}`).toBe(0);
  expect(BATCH).toBe('2026-12-12-e2e-portal-batch');

  // ---- The reviewer sees the end of the set ----------------------------------------------------
  await page.reload();
  await expect(page.getByText('10 of 10 cards answered.')).toBeVisible();
  await expectNoViolations(page);
});

/** The assignment of the reviewer, from the queue route. */
async function assignmentId(page: Page) {
  const queue = (await review(page, 'GET', '/api/v1/review/queue')) as {
    body: { assignments: { assignment_id: string }[] };
  };
  return queue.body.assignments[0]!.assignment_id;
}
