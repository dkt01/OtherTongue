// Measures the frame rate of the stroke-dashoffset playback on a throttled CPU,
// runs the font check, and takes the screenshots for the spike report.
// Run from the repository root: node spikes/stroke-order/perf.mjs
// Needs the Playwright Chromium that apps/web uses (npx playwright install chromium).
import { chromium } from 'playwright';
import { serve } from './serve.mjs';

const server = await serve();
const base = `http://127.0.0.1:${server.address().port}/spikes/stroke-order/`;
const browser = await chromium.launch();

async function open(opts) {
  const ctx = await browser.newContext(opts);
  await ctx.route(/^(?!http:\/\/127\.0\.0\.1)/, (r) => r.abort()); // local only
  const page = await ctx.newPage();
  await page.goto(base);
  await page.waitForSelector('body[data-ready]');
  return { ctx, page };
}

// Low-end phone profile: 360x800 CSS px, DPR 2, touch, CPU slowed down by CDP.
const phone = { viewport: { width: 360, height: 800 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true };

const results = [];
for (const rate of [1, 4, 6, 20]) {
  const { ctx, page } = await open(phone);
  const cdp = await ctx.newCDPSession(page);
  await cdp.send('Emulation.setCPUThrottlingRate', { rate });
  const r = await page.evaluate(
    () =>
      new Promise((done) => {
        const total = window.__spike.play();
        const t = [];
        const start = performance.now();
        const tick = (now) => {
          t.push(now);
          if (now - start < total) requestAnimationFrame(tick);
          else {
            const gaps = t.slice(1).map((v, i) => v - t[i]).sort((a, b) => a - b);
            done({
              ms: Math.round(t.at(-1) - t[0]),
              frames: t.length,
              fps: +((t.length - 1) / ((t.at(-1) - t[0]) / 1000)).toFixed(1),
              p95: +gaps[Math.floor(gaps.length * 0.95)].toFixed(1),
              worst: +gaps.at(-1).toFixed(1),
              over34ms: gaps.filter((g) => g > 34).length,
            });
          }
        };
        requestAnimationFrame(tick);
      }),
  );
  results.push({ cpuSlowdown: `${rate}x`, ...r });
  await ctx.close();
}
console.table(results);

// Font check and screenshots (light and dark, desktop width so the 3 letters fit in one row).
const desk = { viewport: { width: 1000, height: 700 }, deviceScaleFactor: 1 };
for (const scheme of ['light', 'dark']) {
  const { ctx, page } = await open({ ...desk, colorScheme: scheme });
  if (scheme === 'light') {
    const fc = await page.evaluate(() => ({ ok: window.__spike.fontOk, lines: window.__spike.fontLines }));
    console.log('font check', fc.ok ? 'OK' : 'MISMATCH');
    fc.lines.forEach((l) => console.log('  ' + l));
    console.log('alignment: offset of the stroke from the middle of the guide, in font units');
    console.table(await page.evaluate(() => window.__spike.alignment()));
  }
  await page.locator('#letters').screenshot({ path: `spikes/stroke-order/screenshot-${scheme}.png` });
  await ctx.close();
}
// Step-through view (the reduced-motion default): first 2 strokes with numbered start points.
{
  const { ctx, page } = await open({ ...desk, reducedMotion: 'reduce' });
  await page.evaluate(() => window.__spike.showStep(1));
  await page.locator('#letters').screenshot({ path: 'spikes/stroke-order/screenshot-steps.png' });
  await ctx.close();
}
await browser.close();
server.close();
