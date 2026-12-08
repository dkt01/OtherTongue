import { expect, test, type Browser } from '@playwright/test';
import {
  median,
  PROFILE,
  QUIET_MS,
  RUNS,
  timeToInteractive,
  TTI_BUDGET_MS,
  type Marks,
} from './lib/tti';

declare global {
  interface Window {
    /** Set by the init script of this test only. */
    otMarks: { appRendered?: number; lastLongTaskEnd: number };
  }
}

/** One first visit: new profile, empty cache, slow network, slow CPU. */
async function firstVisit(browser: Browser, baseURL: string) {
  // Without a service worker, so that the precache download does not change the result.
  const context = await browser.newContext({ baseURL, serviceWorkers: 'block' });
  try {
    const page = await context.newPage();
    // Chromium only: Playwright has no network or CPU throttle of its own.
    const cdp = await context.newCDPSession(page);
    await cdp.send('Network.enable');
    await cdp.send('Network.emulateNetworkConditions', {
      offline: false,
      latency: PROFILE.latencyMs,
      downloadThroughput: PROFILE.downloadBitsPerSecond / 8,
      uploadThroughput: PROFILE.uploadBitsPerSecond / 8,
    });
    await cdp.send('Emulation.setCPUThrottlingRate', { rate: PROFILE.cpuSlowdown });

    await page.addInitScript(() => {
      window.otMarks = { lastLongTaskEnd: 0 };
      new PerformanceObserver((list) => {
        for (const task of list.getEntries()) {
          window.otMarks.lastLongTaskEnd = task.startTime + task.duration;
        }
      }).observe({ type: 'longtask', buffered: true });
      new MutationObserver((_, observer) => {
        if (!document.querySelector('main h1')) return;
        window.otMarks.appRendered = performance.now();
        observer.disconnect();
      }).observe(document, { childList: true, subtree: true });
    });
    await page.goto('/');

    const result = await page.waitForFunction(
      (quietMs) => {
        const paint = performance.getEntriesByName('first-contentful-paint')[0];
        const { appRendered, lastLongTaskEnd } = window.otMarks;
        if (!paint || appRendered === undefined) return null;
        const busyUntil = Math.max(paint.startTime, appRendered, lastLongTaskEnd);
        if (performance.now() - busyUntil < quietMs) return null;
        const [navigation] = performance.getEntriesByType('navigation');
        return {
          marks: { firstContentfulPaint: paint.startTime, appRendered, lastLongTaskEnd },
          responseStart: (navigation as PerformanceNavigationTiming).responseStart,
        };
      },
      QUIET_MS,
      { polling: 250 },
    );
    return (await result.jsonValue()) as { marks: Marks; responseStart: number };
  } finally {
    await context.close();
  }
}

test(`time to interactive on slow 4G is at most ${TTI_BUDGET_MS} ms`, async ({
  browser,
  baseURL,
}) => {
  test.setTimeout(RUNS * 20_000);
  const times: number[] = [];
  for (let run = 1; run <= RUNS; run++) {
    const { marks, responseStart } = await firstVisit(browser, baseURL!);
    // If the throttle stops working, the budget would pass for the wrong reason.
    expect(responseStart, 'the network throttle is not active').toBeGreaterThanOrEqual(
      PROFILE.latencyMs,
    );
    times.push(timeToInteractive(marks));
    console.log(
      `TTI run ${run}: ${Math.round(timeToInteractive(marks))} ms ` +
        `(paint ${Math.round(marks.firstContentfulPaint)}, app ${Math.round(marks.appRendered)}, ` +
        `last long task ${Math.round(marks.lastLongTaskEnd)})`,
    );
  }
  const result = Math.round(median(times));
  console.log(`TTI median: ${result} ms, budget ${TTI_BUDGET_MS} ms`);
  expect(result, 'median time to interactive (ms)').toBeLessThanOrEqual(TTI_BUDGET_MS);
});
