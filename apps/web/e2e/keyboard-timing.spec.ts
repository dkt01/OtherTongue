// The timings of the keyboard spec, section 9, on the playground. Chromium only: Playwright has a
// CPU throttle only there. The project `keyboard-timing` runs this file after the other tests.
//
// Two times of the first panel open are measured. The budget applies to the cold open: the precache
// has the panel chunk, but the page did not load it. The warm open comes after the idle preload of
// the app. It is only reported.
import { expect, test, type CDPSession, type Page } from '@playwright/test';
import { waitForServiceWorker } from './lib/service-worker';
import { median } from './lib/tti';

const CPU_SLOWDOWN = 4;
const RUNS = 10;
/** From the focus of the field to the frame with the keys, median of the cold opens. */
const FIRST_OPEN_BUDGET_MS = 150;

const throttle = (cdp: CDPSession, rate: number) =>
  cdp.send('Emulation.setCPUThrottlingRate', { rate });

/** A fixed piece of work, in ms. It is long, so that the throttle cannot miss it. */
const work = (page: Page) =>
  page.evaluate(() => {
    const start = performance.now();
    let sum = 0;
    for (let i = 0; i < 50_000_000; i++) sum += Math.sqrt(i);
    // Use the sum, so that the engine cannot drop the loop.
    return sum > 0 ? performance.now() - start : 0;
  });

/**
 * Holds each `requestIdleCallback` task of the page until `runIdleTasks`. So the app does not
 * preload the keyboard until the test lets it.
 */
const holdIdleTasks = (page: Page) =>
  page.addInitScript(() => {
    const held: IdleRequestCallback[] = [];
    window.requestIdleCallback = (task) => held.push(task);
    (window as unknown as { otRunIdle: () => void }).otRunIdle = () => {
      for (const task of held.splice(0)) task({ didTimeout: false, timeRemaining: () => 50 });
    };
  });

const runIdleTasks = (page: Page) =>
  page.evaluate(() => (window as unknown as { otRunIdle: () => void }).otRunIdle());

/** For the panel chunk and the engine chunk (the layout): did this document load it? */
const loadedChunks = (page: Page) =>
  page.evaluate(() => {
    const names = performance.getEntriesByType('resource').map((entry) => entry.name);
    return [/\/KeyboardPanel-[^/]*\.js$/, /\/keyboard-[^/]*\.js$/].map((chunk) =>
      names.some((name) => chunk.test(name)),
    );
  });

const panelChunkCached = (page: Page) =>
  page.evaluate(async () => {
    for (const name of await caches.keys()) {
      const requests = await (await caches.open(name)).keys();
      if (requests.some(({ url }) => /\/KeyboardPanel[^/]*\.js/.test(url))) return true;
    }
    return false;
  });

/** A new document, so the keyboard code is not in memory. */
async function freshPage(page: Page) {
  await page.reload();
  await expect(page.getByRole('heading', { name: 'Keyboard playground' })).toBeVisible();
  await page.waitForLoadState('networkidle');
}

/** ms from the focus of the field to the first task after the next frame that follows the keys. */
const openTime = (page: Page) =>
  page.evaluate(
    () =>
      new Promise<number>((done) => {
        const observer = new MutationObserver(() => {
          if (!document.querySelector('#ot-keyboard-panel [data-key-id]')) return;
          observer.disconnect();
          // This is close to the time of the paint. It does not prove that the paint is done.
          requestAnimationFrame(() => setTimeout(() => done(performance.now() - start)));
        });
        observer.observe(document.body, { childList: true, subtree: true });
        const start = performance.now();
        document.querySelector<HTMLElement>('#pg-first')!.focus();
      }),
  );

const summary = (times: number[]) =>
  `median ${median(times).toFixed(1)} ms, runs ${times.map(Math.round).join(' ')}`;

test('12.3 and 9: first panel open and key press at 4x CPU throttle', async ({ page }) => {
  test.setTimeout(4 * 60_000);
  await holdIdleTasks(page);
  await page.goto('/#/dev/keyboard');
  await waitForServiceWorker(page);
  expect(await panelChunkCached(page), 'the precache has the panel chunk').toBe(true);
  const cdp = await page.context().newCDPSession(page);

  // The first run warms the loop up, so that both measured runs use the same machine code.
  await work(page);
  const fast = await work(page);
  const expectThrottle = async () =>
    // If the throttle stops working, the budget would pass for the wrong reason.
    expect(await work(page), 'the CPU throttle is not active').toBeGreaterThan(fast * 2);
  await throttle(cdp, CPU_SLOWDOWN);
  await expectThrottle();

  const cold: number[] = [];
  const warm: number[] = [];
  for (let run = 0; run < RUNS; run++) {
    await throttle(cdp, 1);
    await freshPage(page);
    await throttle(cdp, CPU_SLOWDOWN);
    expect(await loadedChunks(page), 'cold open: no keyboard chunk is loaded').toEqual([
      false,
      false,
    ]);
    cold.push(await openTime(page));
    // The check above can find the chunks: their names did not change.
    expect(await loadedChunks(page)).toEqual([true, true]);

    await throttle(cdp, 1);
    await freshPage(page);
    await runIdleTasks(page);
    await expect
      .poll(() => loadedChunks(page), 'warm open: the idle preload')
      .toEqual([true, true]);
    // The fetches are done. Give the modules two frames to run.
    await page.evaluate(
      () => new Promise((done) => requestAnimationFrame(() => requestAnimationFrame(done))),
    );
    await throttle(cdp, CPU_SLOWDOWN);
    warm.push(await openTime(page));
  }
  // The reloads did not stop the throttle.
  await expectThrottle();

  // Key press: from `pointerdown` to after `setRangeText`, measured in the page.
  await page.evaluate(() => {
    const times: number[] = [];
    (window as unknown as { otKeyTimes: number[] }).otKeyTimes = times;
    let down = 0;
    window.addEventListener('pointerdown', () => (down = performance.now()), true);
    const insert = HTMLInputElement.prototype.setRangeText as (...args: unknown[]) => void;
    HTMLInputElement.prototype.setRangeText = function (
      this: HTMLInputElement,
      ...args: unknown[]
    ) {
      insert.apply(this, args);
      times.push(performance.now() - down);
    };
  });
  for (let press = 0; press < RUNS; press++) await page.locator('[data-key-id="te-ka"]').click();
  const presses = await page.evaluate(
    () => (window as unknown as { otKeyTimes: number[] }).otKeyTimes,
  );
  expect(presses).toHaveLength(RUNS);

  const report =
    `cold first open ${summary(cold)} (budget ${FIRST_OPEN_BUDGET_MS} ms); ` +
    `warm first open ${summary(warm)} (not gated); ` +
    `key press median ${median(presses).toFixed(1)} ms (16 ms, not gated)`;
  console.log(`Keyboard timing: ${report}`);
  test.info().annotations.push({ type: 'keyboard timing', description: report });
  expect(median(cold), 'median cold first panel open (ms)').toBeLessThanOrEqual(
    FIRST_OPEN_BUDGET_MS,
  );
});
