// The timings of the keyboard spec, section 9, on the playground. Chromium only: Playwright has a
// CPU throttle only there. The project `keyboard-timing` runs this file after the other tests.
import { expect, test, type CDPSession, type Page } from '@playwright/test';
import { waitForServiceWorker } from './lib/service-worker';
import { median } from './lib/tti';

const CPU_SLOWDOWN = 4;
const RUNS = 10;
/** From the focus of the field to the visible panel, median. */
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

/** A fresh document, so the keyboard code is not in memory. The precache has its files. */
async function freshPage(page: Page) {
  await page.reload();
  await expect(page.getByRole('heading', { name: 'Keyboard playground' })).toBeVisible();
  await page.waitForLoadState('networkidle');
}

/** ms from the focus of the field to the frame that shows the keys. */
const openTime = (page: Page) =>
  page.evaluate(
    () =>
      new Promise<number>((done) => {
        const observer = new MutationObserver(() => {
          if (!document.querySelector('#ot-keyboard-panel [data-key-id]')) return;
          observer.disconnect();
          // The task after the next frame starts: the frame with the panel is on screen.
          requestAnimationFrame(() => setTimeout(() => done(performance.now() - start)));
        });
        observer.observe(document.body, { childList: true, subtree: true });
        const start = performance.now();
        document.querySelector<HTMLElement>('#pg-first')!.focus();
      }),
  );

test('12.3 and 9: first panel open and key press at 4x CPU throttle', async ({ page }) => {
  test.setTimeout(3 * 60_000);
  await page.goto('/#/dev/keyboard');
  await waitForServiceWorker(page);
  const cdp = await page.context().newCDPSession(page);

  // The first run warms the loop up, so that both measured runs use the same machine code.
  await work(page);
  const fast = await work(page);
  await throttle(cdp, CPU_SLOWDOWN);
  // If the throttle stops working, the budget would pass for the wrong reason.
  expect(await work(page), 'the CPU throttle is not active').toBeGreaterThan(fast * 2);

  const opens: number[] = [];
  for (let run = 0; run < RUNS; run++) {
    await throttle(cdp, 1);
    await freshPage(page);
    await throttle(cdp, CPU_SLOWDOWN);
    opens.push(await openTime(page));
  }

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
    `first open median ${median(opens).toFixed(1)} ms (budget ${FIRST_OPEN_BUDGET_MS} ms), ` +
    `runs ${opens.map(Math.round).join(' ')}; key press median ${median(presses).toFixed(1)} ms ` +
    '(16 ms, not gated)';
  console.log(`Keyboard timing: ${report}`);
  test.info().annotations.push({ type: 'keyboard timing', description: report });
  expect(median(opens), 'median first panel open (ms)').toBeLessThanOrEqual(FIRST_OPEN_BUDGET_MS);
});
