// The audio card of /review (ADR-0019; design/OtherTongue-kd8s.1 option B), with a pretend API and
// synthetic clips. The page has the CSP of the app where a test plays a clip through it.
import { expect, test, type Locator, type Page, type Route } from '@playwright/test';
import { expectNoViolations } from './lib/account';
import { audioApi, audioItems, audioSet } from './lib/audio-set';

test.use({ serviceWorkers: 'block', viewport: { width: 360, height: 800 } });

const button = (page: Page, name: string) => page.getByRole('button', { name, exact: true });
const radio = (page: Page, name: string) => page.getByRole('radio', { name, exact: true });
/** The line of a card in the list. */
const head = (page: Page, name: string | RegExp) =>
  page.locator('button.row-head', { hasText: name });
const verdictGroup = (page: Page, clip: number) =>
  page.getByRole('group', { name: `Your verdict, clip ${clip}` });
const scale = (page: Page, name: string, clip: number) =>
  page.getByRole('group', { name: `${name}, clip ${clip}, 1 to 5` });

async function open(page: Page, options: Parameters<typeof audioApi>[1] = {}) {
  const stub = await audioApi(page, options);
  await page.goto('/review');
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Review queue');
  return stub;
}

/** Plays a clip to its end. */
async function play(page: Page, clip: number) {
  const control = button(page, `Play clip ${clip}`);
  await expect(control).not.toHaveAttribute('aria-disabled', 'true');
  await control.click();
  await expect(control.locator('..')).toContainText('Played');
}

async function score(page: Page, clip: number, correct: number, natural: number) {
  const number = (name: string, value: number) =>
    scale(page, name, clip)
      .getByRole('radio', { name: new RegExp(`^${value}`) })
      .check();
  await number('Correct sounds', correct);
  await number('Natural', natural);
  await page
    .getByRole('group', { name: `Wrong sound?, clip ${clip}` })
    .getByRole('radio', { name: 'No' })
    .check();
}

test('plays a clip from a blob URL under the app CSP, and then saves the approve', async ({
  page,
}) => {
  const blocked: string[] = [];
  page.on('console', (message) => {
    if (message.text().includes('Content Security Policy')) blocked.push(message.text());
  });
  const stub = await open(page, { csp: true });

  // Only the open clip is read: no prefetch.
  await expect(button(page, 'Play clip 1')).not.toHaveAttribute('aria-disabled', 'true');
  expect(stub.read).toEqual([1]);
  await expect(page.locator('audio')).toHaveCount(0);
  await expect(page.locator('.word')).toHaveAttribute('lang', 'te');
  // The queue shows numbers only.
  await expect(head(page, 'Clip 5')).not.toContainText('అమ్మ');

  // No answer before the clip played.
  const approve = verdictGroup(page, 1).getByRole('radio', { name: 'Approve', exact: true });
  await expect(approve).toHaveAttribute('aria-disabled', 'true');
  await approve.click({ force: true });
  await expect(approve).not.toBeChecked();
  await expect(page.getByRole('radio', { checked: true })).toHaveCount(0);

  await play(page, 1);
  await expect(page.getByRole('status').filter({ hasText: 'You can answer now.' })).toHaveCount(1);
  // The name stays, so a screen reader says nothing over the clip.
  await expect(button(page, 'Play clip 1')).toBeVisible();
  await approve.check();
  await expect(button(page, 'Save and open next')).toHaveAttribute('aria-disabled', 'true');
  await button(page, 'Save and open next').click({ force: true });
  await expect(page.getByText('Not saved. To approve, answer:')).toBeVisible();
  expect(stub.sent).toEqual([]);

  await score(page, 1, 3, 4);
  await expect(page.getByText('This counts as Not approve')).toBeVisible();
  await score(page, 1, 5, 4);
  await expect(page.getByText('This counts as Not approve')).toHaveCount(0);
  await button(page, 'Save and open next').click();

  await expect(head(page, 'Clips 2 to 4')).toBeFocused();
  await expect(head(page, 'Clips 2 to 4')).toHaveAttribute('aria-expanded', 'true');
  await expect(head(page, 'Clip 1')).toContainText('Answered');
  await expect(head(page, 'Clip 1')).not.toContainText('Approve');
  await expect.poll(() => stub.sent.length).toBe(1);
  expect(stub.sent[0]).toMatchObject({
    kind: 'audio',
    verdict: 'approve',
    correct_sounds: 5,
    natural: 4,
    wrong_sound: false,
    replaces: null,
  });
  expect(blocked).toEqual([]);

  // Undo opens the clip again, and the next save replaces the answer.
  await button(page, 'Undo clip 1').click();
  await expect(head(page, 'Clip 1')).toBeFocused();
  await expect(page.getByRole('radio', { checked: true })).toHaveCount(0);
  await play(page, 1);
  await verdictGroup(page, 1).getByRole('radio', { name: 'Not approve' }).check();
  await button(page, 'Save and open next').click();
  await expect.poll(() => stub.sent.length).toBe(2);
  expect(stub.sent[1]).toMatchObject({ verdict: 'not_approve', correct_sounds: null });
  expect(stub.sent[1]!.replaces).not.toBeNull();
});

test('approves one clip of a group and rejects no other clip', async ({ page }) => {
  const stub = await open(page);
  await head(page, 'Clips 2 to 4').click();
  const choice = page.getByRole('group', { name: '2. Which clip do you approve?' });
  await expect(choice).toHaveAccessibleDescription(
    /3 clips of the same text\. Approve at most one/,
  );

  await play(page, 2);
  await play(page, 3);
  await button(page, 'Skip clip 4').click();
  await expect(button(page, 'Undo skip of clip 4')).toBeFocused();
  const skipped = choice.getByRole('radio', { name: 'Approve clip 4 (skipped)' });
  await expect(skipped).toHaveAttribute('aria-disabled', 'true');

  await choice.getByRole('radio', { name: 'Approve clip 2' }).check();
  await expect(page.getByText('Clips 3 and 4 are not rejected.')).toBeVisible();
  const save = button(page, 'Save all 3 and open next');
  await expect(save).toHaveAccessibleDescription(/Add the scores for clip 2/);

  // The approval moves, and moves back.
  await choice.getByRole('radio', { name: 'Approve clip 3' }).check();
  await button(page, 'Move back').click();
  await expect(choice.getByRole('radio', { name: 'Approve clip 2' })).toBeFocused();
  await score(page, 2, 5, 5);
  await save.click();

  await expect.poll(() => stub.sent.length).toBeGreaterThanOrEqual(3);
  await expect(head(page, 'Clip 5')).toBeFocused();
  // The approve goes last, after the answers that remove one.
  const answers = stub.sent.map((body) => [
    String(body.item_id).slice(-1),
    body.kind,
    body.verdict,
  ]);
  expect(answers.at(-1)).toEqual(['2', 'audio', 'approve']);
  expect(answers.slice(0, -1).map(([, kind]) => kind)).not.toContain('audio');
});

test('"Approve none" needs each clip played, and rejects each one', async ({ page }) => {
  const stub = await open(page);
  await head(page, 'Clips 2 to 4').click();
  await play(page, 2);
  await play(page, 3);
  await button(page, 'Skip clip 4').click();
  await radio(page, 'Approve none').check();
  const save = button(page, 'Save all 3 and open next');
  await expect(save).toHaveAccessibleDescription(/Play clip 4 to the end/);
  await expect(page.getByText('All 3 clips are saved as Not approve.')).toBeVisible();

  await play(page, 4);
  await save.click();
  await expect
    .poll(() => stub.sent.filter((body) => body.verdict === 'not_approve').length)
    .toBe(3);
});

test('"Skip" and "Not sure" have one Undo, and the keyboard can do a whole clip', async ({
  page,
}) => {
  const stub = await open(page);
  const tab = async (target: Locator) => {
    for (let presses = 0; presses < 30; presses += 1) {
      if (await target.evaluate((node) => node === document.activeElement)) return;
      await page.keyboard.press('Tab');
    }
    await expect(target).toBeFocused();
  };

  await tab(button(page, 'Play clip 1'));
  await page.keyboard.press('Enter');
  await expect(button(page, 'Play clip 1').locator('..')).toContainText('Played');
  await tab(verdictGroup(page, 1).getByRole('radio').first());
  await page.keyboard.press('Space');
  // An arrow key moves to the other verdict.
  await page.keyboard.press('ArrowRight');
  await page.keyboard.press('ArrowLeft');
  const approve = verdictGroup(page, 1).getByRole('radio', { name: 'Approve', exact: true });
  if (!(await approve.isChecked())) await page.keyboard.press('ArrowRight');
  await expect(approve).toBeChecked();
  for (const name of ['Correct sounds', 'Natural']) {
    await tab(scale(page, name, 1).getByRole('radio').first());
    await page.keyboard.press('Space');
    for (let step = 0; step < 4; step += 1) await page.keyboard.press('ArrowRight');
  }
  await tab(page.getByRole('group', { name: 'Wrong sound?, clip 1' }).getByRole('radio').first());
  await page.keyboard.press('Space');
  await tab(button(page, 'Save and open next'));
  await page.keyboard.press('Enter');
  await expect(head(page, 'Clips 2 to 4')).toBeFocused();
  await expect.poll(() => stub.sent.length).toBe(1);
  expect(stub.sent[0]).toMatchObject({ correct_sounds: 5, natural: 5 });

  await button(page, 'Skip all 3').click();
  await expect(head(page, 'Clip 5')).toBeFocused();
  await expect(head(page, 'Clips 2 to 4')).toContainText('Skipped');
  await button(page, 'Undo clips 2 to 4').click();
  await expect(head(page, 'Clips 2 to 4')).toBeFocused();
  // Nothing of the skip went to the server.
  expect(stub.sent).toHaveLength(1);
});

test('"My answers" shows the number and "Answered" only', async ({ page }) => {
  const items = audioItems();
  items[0] = {
    ...items[0]!,
    state: 'sent',
    client_answer_id: '20000000-0000-4000-8000-000000000001',
  };
  const stub = await open(page, { set: audioSet(items) });
  await button(page, 'My answers').click();
  const card = head(page, 'Clip 1');
  await expect(card).toContainText('Answered');
  await expect(card).not.toContainText('తమ్ముడు');
  await expect(page.locator('button.row-head')).toHaveCount(1);
  await expectNoViolations(page);

  await card.click();
  await expect(button(page, 'Not sure')).toHaveCount(0);
  await play(page, 1);
  await verdictGroup(page, 1).getByRole('radio', { name: 'Not approve' }).check();
  await button(page, 'Save').click();
  await expect.poll(() => stub.sent.length).toBe(1);
  expect(stub.sent[0]!.replaces).toBe('20000000-0000-4000-8000-000000000001');
});

test('a clip that does not load has "Retry", and a 429 waits', async ({ page }) => {
  const stub = await audioApi(page);
  stub.clipRefusals.push({ status: 429, error: 'rate_limited', retryAfter: 1 });
  stub.clipRefusals.push({ status: 404, error: 'clip_unavailable' });
  await page.goto('/review');
  await expect(button(page, 'Retry clip 1')).toBeVisible();
  expect(stub.read).toEqual([1, 1]);
  await expect(
    page.getByRole('alert').filter({ hasText: 'We could not get clip 1' }),
  ).toBeVisible();
  await expectNoViolations(page);

  await button(page, 'Retry clip 1').focus();
  await page.keyboard.press('Enter');
  await expect(button(page, 'Play clip 1')).toBeFocused();
  await play(page, 1);
});

test('offline, a clip is not loaded, and it loads when the connection returns', async ({
  page,
  context,
}) => {
  await open(page);
  await play(page, 1);
  await context.setOffline(true);
  // A route of the test answers also with no network, so this one fails as the network does.
  const clips = '**/api/v1/review/assignments/*/items/*/audio';
  const lost = (route: Route) => route.abort('internetdisconnected');
  await page.route(clips, lost);
  // A loaded clip still plays.
  await button(page, 'Play clip 1').click();
  await head(page, 'Clip 5').click();
  await expect(page.getByText('Not loaded. You are offline')).toBeVisible();
  await expect(button(page, 'Play clip 5')).toHaveAttribute('aria-disabled', 'true');
  await expectNoViolations(page);

  await page.unroute(clips, lost);
  await context.setOffline(false);
  await play(page, 5);
});

test('keeps no clip and no answer on the device', async ({ page }) => {
  await open(page);
  await play(page, 1);
  const kept = await page.evaluate(async () => ({
    caches: (await caches.keys()).filter((name) => /review|audio/i.test(name)),
    storage: Object.keys(localStorage).filter((name) => /review/i.test(name)),
  }));
  expect(kept).toEqual({ caches: [], storage: [] });
});

test('a closed set plays nothing', async ({ page }) => {
  const stub = await open(page, { set: audioSet(audioItems(), true) });
  await expect(page.getByText('The clips of a closed question set do not play.')).toBeVisible();
  expect(stub.read).toEqual([]);
});

for (const colorScheme of ['light', 'dark'] as const) {
  test(`has no axe violations in the ${colorScheme} theme, also for a group`, async ({ page }) => {
    await page.emulateMedia({ colorScheme });
    await open(page);
    await play(page, 1);
    await radio(page, 'Not approve').check();
    await expectNoViolations(page);

    await head(page, 'Clips 2 to 4').click();
    for (const clip of [2, 3, 4]) await play(page, clip);
    await radio(page, 'Approve clip 3').check();
    await expectNoViolations(page);
  });
}

test('reflows at 320 px with 200% text, and the sticky row covers no focused control', async ({
  page,
}) => {
  await page.setViewportSize({ width: 320, height: 640 });
  await open(page);
  await page.addStyleTag({ content: ':root { font-size: 200% !important; }' });
  await head(page, 'Clips 2 to 4').click();
  for (const clip of [2, 3, 4]) await play(page, clip);
  await radio(page, 'Approve clip 2').check();
  const wide = await page.evaluate(() => document.documentElement.scrollWidth);
  expect(wide).toBeLessThanOrEqual(320);
  // One Telugu word stays on one line.
  const lines = await page
    .locator('.word')
    .evaluate((word) =>
      Math.round(word.clientHeight / parseFloat(getComputedStyle(word).lineHeight)),
    );
  expect(lines).toBe(1);

  const targets = page.locator('li.open input, li.open .body button:not(.card-actions button)');
  for (const target of [targets.first(), targets.nth(8), targets.last()]) {
    await page.evaluate(() => window.scrollTo(0, document.body.scrollHeight));
    await target.focus();
    const covered = await target.evaluate((node) => {
      const row = document.querySelector('.card-actions.sticky');
      if (!row) return false;
      const box = node.getBoundingClientRect();
      return box.top < row.getBoundingClientRect().bottom;
    });
    expect(covered).toBe(false);
  }
});
