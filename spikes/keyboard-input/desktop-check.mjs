// Desktop KB-0 check (bead OtherTongue-6l7.3). Runs the spike page with real mouse input.
import { chromium, firefox } from 'playwright-core';

const which = process.argv[2] ?? 'chrome';
const exe = {
  chrome: 'C:/Program Files/Google/Chrome/Application/chrome.exe',
  firefox: 'C:/Program Files/Mozilla Firefox/firefox.exe',
}[which];
const browser = await (which === 'firefox' ? firefox : chromium).launch({ executablePath: exe, headless: false });
const page = await browser.newPage({ viewport: { width: 700, height: 900 } });
await page.goto('http://localhost:8099/');

const st = () =>
  page.evaluate(() => {
    const f = document.getElementById('f');
    return { value: f.value, start: f.selectionStart, end: f.selectionEnd, focus: document.activeElement === f };
  });
const rect = (sel) =>
  page.evaluate((s) => {
    const r = document.querySelector(s).getBoundingClientRect();
    return { x: r.x, y: r.y, w: r.width, h: r.height };
  }, sel);
const out = { browser: which, version: browser.version(), ua: await page.evaluate(() => navigator.userAgent) };

// 1 click the field
await page.mouse.click(...(await (async () => { const r = await rect('#f'); return [r.x + 50, r.y + r.h / 2]; })()));
out.afterFieldClick = await st();

// 2 press keys with the mouse
const k1 = await rect('[data-v="అ"]');
const k2 = await rect('[data-v="క"]');
await page.mouse.click(k1.x + k1.w / 2, k1.y + k1.h / 2);
await page.mouse.click(k2.x + k2.w / 2, k2.y + k2.h / 2);
out.afterKeys = await st();

// 3 press in the gap between key 1 and key 2 (centre of the gap), the panel padding and the dead area
const gapX = (k1.x + k1.w + k2.x) / 2;
const gapY = k1.y + k1.h / 2;
await page.mouse.click(gapX, gapY);
out.afterGapClick = await st();
const panel = await rect('#panel');
await page.mouse.click(panel.x + 6, panel.y + 6);
out.afterPaddingClick = await st();
const dead = await rect('#dead');
await page.mouse.click(dead.x + dead.w / 2, dead.y + dead.h / 2);
out.afterDeadClick = await st();

// 3b a press without release (mousedown only) on the panel must not blur the field
await page.mouse.move(gapX, gapY);
await page.mouse.down();
out.duringGapMousedown = await st();
await page.mouse.up();

// 4 control: press on the heading
const h1 = await rect('h1');
await page.mouse.click(h1.x + 20, h1.y + 10);
out.afterHeadingClick = await st();

// 5 toggle (click handler: change inputmode, blur, refocus)
const tog = await rect('#toggle');
await page.mouse.click(tog.x + tog.w / 2, tog.y + tog.h / 2);
out.afterToggle = { ...(await st()), inputmode: await page.getAttribute('#f', 'inputmode') };
await page.mouse.click(tog.x + tog.w / 2, tog.y + tog.h / 2);
out.afterToggleBack = { ...(await st()), inputmode: await page.getAttribute('#f', 'inputmode') };

// 6 touch-style check: the gap touch needs hasTouch, so use a second page below
// 7 automatic checks in the page
await page.click('#run');
await page.waitForTimeout(800);
const auto = await page.evaluate(() => {
  const rows = window.__auto;
  return rows ?? null;
});
out.autoReported = auto;

console.log(JSON.stringify(out, null, 1));
await browser.close();
