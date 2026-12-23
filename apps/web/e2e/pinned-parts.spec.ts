// The helper for pinned parts (src/lib/layout/pinned.ts) in a real browser layout. No screen uses
// the helper yet, so the test page is in this file: 3 bars around a page that scrolls. The sizes
// of the 3 runs are those of the design standard (chapter "Accessibility", "Tests for pinned
// parts"). The screens of that chapter get their own tests with the beads that build them.
import { readFileSync } from 'node:fs';
import { expect, test, type Page } from '@playwright/test';
import ts from 'typescript';

// The browser gets the module as JavaScript. The app build does not have it while no screen
// imports it.
const MODULE = ts.transpileModule(
  readFileSync(new URL('../src/lib/layout/pinned.ts', import.meta.url), 'utf8'),
  { compilerOptions: { module: ts.ModuleKind.ESNext, target: ts.ScriptTarget.ES2022 } },
).outputText;

// At 100% text the bars are 64 px, 80 px and 72 px high: 216 px.
const HTML = `<!doctype html>
<html lang="en">
  <head>
    <meta charset="utf-8" />
    <meta name="viewport" content="width=device-width, initial-scale=1" />
    <title>Pinned parts test</title>
    <style>
      html, body { margin: 0; }
      /* Pinned: the page scrolls in the space between the bars. */
      #shell { display: flex; flex-direction: column; height: 100dvh; }
      #page { flex: 1; min-height: 0; overflow-y: auto; }
      /* Not pinned: each part scrolls with the page, in the DOM order. */
      #shell[data-pinned='false'] { display: block; height: auto; }
      #shell[data-pinned='false'] #page { overflow-y: visible; }
      header, #actions, #places { flex: none; box-sizing: border-box; }
      header { height: 4rem; }
      #row { height: 5rem; }
      #places { height: 4.5rem; }
      #content { position: relative; height: 200vh; }
      #middle { position: absolute; top: 50%; }
    </style>
  </head>
  <body>
    <div id="shell">
      <header>Step</header>
      <main id="page"><div id="content"><span id="middle"></span></div></main>
      <div id="actions">
        <div id="result"></div>
        <div id="row"><button type="button">Check</button></div>
      </div>
      <nav id="places" aria-label="Places">Places</nav>
    </div>
    <script type="module">
      import { pinnedParts } from './pinned.js';
      const find = (selector) => document.querySelector(selector);
      const errors = [];
      window.addEventListener('error', (event) => errors.push(event.message));
      const changes = [];
      const writes = [];
      new MutationObserver((records) => {
        for (const record of records) writes.push(record.oldValue);
      }).observe(find('#shell'), { attributeFilter: ['data-pinned'], attributeOldValue: true });
      // The result is inside the action bar. It must count one time.
      const stop = pinnedParts(
        () => [find('header'), find('#actions'), find('#result'), find('#places')],
        { onChange: (pinned) => changes.push(pinned) },
      )(find('#shell'));
      window.pinnedTest = { errors, changes, writes, stop };
    </script>
  </body>
</html>`;

declare global {
  interface Window {
    /** The hook of the test page above. */
    pinnedTest: {
      /** The messages of the `error` events of the window. */
      errors: string[];
      /** Each call of `onChange`. */
      changes: boolean[];
      /** One entry for each write of `data-pinned`: the value before the write. */
      writes: (string | null)[];
      stop(): void;
    };
  }
}

async function open(page: Page, viewport: { width: number; height: number }, textSize = '100%') {
  await page.setViewportSize(viewport);
  await page.route('**/pinned-parts-test/', (route) =>
    route.fulfill({
      contentType: 'text/html',
      body: HTML.replace('<html ', `<html style="font-size: ${textSize}" `),
    }),
  );
  await page.route('**/pinned-parts-test/pinned.js', (route) =>
    route.fulfill({ contentType: 'text/javascript', body: MODULE }),
  );
  const errors: string[] = [];
  page.on('pageerror', (error) => errors.push(error.message));
  await page.goto('/pinned-parts-test/');
  await expect(shell(page)).toHaveAttribute('data-pinned', /^(true|false)$/);
  return {
    /** The errors of the page, for example a ResizeObserver loop. */
    errors: async () => [...errors, ...(await page.evaluate(() => window.pinnedTest.errors))],
  };
}

const shell = (page: Page) => page.locator('#shell');

/** Waits in the page for 20 frames, so that each measurement that waits has run. */
const frames = (page: Page) =>
  page.evaluate(
    () =>
      new Promise<void>((resolve) => {
        let left = 20;
        const next = () => ((left -= 1) > 0 ? requestAnimationFrame(next) : resolve());
        requestAnimationFrame(next);
      }),
  );

const setTextSize = (page: Page, size: string) =>
  page.evaluate((value) => (document.documentElement.style.fontSize = value), size);

/**
 * The height in px that shows the content, with the middle of the content in view: a hit test for
 * each px row of the viewport. A bar that is pinned takes its rows from the content.
 */
const contentRoom = (page: Page) =>
  page.evaluate(() => {
    document.querySelector('#middle')!.scrollIntoView({ block: 'center' });
    const content = document.querySelector('#content')!;
    let rows = 0;
    for (let y = 0; y < window.innerHeight; y += 1) {
      if (content.contains(document.elementFromPoint(180, y))) rows += 1;
    }
    return rows;
  });

for (const [name, textSize, viewport, pinned] of [
  ['run 1', '100%', { width: 360, height: 553 }, true],
  ['run 2', '130%', { width: 360, height: 740 }, true],
  ['run 3', '200%', { width: 360, height: 740 }, false],
] as const) {
  test(`${name}: at ${textSize} text and ${viewport.width} by ${viewport.height} px, the content keeps 50% or more`, async ({
    page,
  }) => {
    const { errors } = await open(page, viewport, textSize);
    await expect(shell(page)).toHaveAttribute('data-pinned', String(pinned));
    expect(await page.evaluate(() => window.pinnedTest.changes)).toEqual([pinned]);
    const room = await contentRoom(page);
    expect(room).toBeGreaterThanOrEqual(viewport.height / 2);
    if (pinned) {
      // The bars stay in view with the page in its middle, and they are not on top of the content.
      await expect(page.getByRole('navigation', { name: 'Places' })).toBeInViewport({ ratio: 1 });
      await expect(page.getByRole('banner')).toBeInViewport({ ratio: 1 });
      expect(room).toBeLessThan(viewport.height);
    } else {
      // Nothing is pinned: the content has each row of the viewport.
      expect(room).toBe(viewport.height);
    }
    expect(await errors()).toEqual([]);
  });
}

test('the state follows the text size, the viewport and the height of one part', async ({
  page,
}) => {
  const { errors } = await open(page, { width: 360, height: 740 });
  await expect(shell(page)).toHaveAttribute('data-pinned', 'true');

  await setTextSize(page, '200%');
  await expect(shell(page)).toHaveAttribute('data-pinned', 'false');
  await setTextSize(page, '100%');
  await expect(shell(page)).toHaveAttribute('data-pinned', 'true');

  // 216 px of 400 px is 54%.
  await page.setViewportSize({ width: 360, height: 400 });
  await expect(shell(page)).toHaveAttribute('data-pinned', 'false');
  await page.setViewportSize({ width: 360, height: 553 });
  await expect(shell(page)).toHaveAttribute('data-pinned', 'true');

  // The result shows in the action bar: the parts are 277 px, and 50% of 553 px is 276.5 px.
  await page.evaluate(
    () => (document.querySelector<HTMLElement>('#result')!.style.height = '61px'),
  );
  await expect(shell(page)).toHaveAttribute('data-pinned', 'false');
  // One px less is 276 px.
  await page.evaluate(
    () => (document.querySelector<HTMLElement>('#result')!.style.height = '60px'),
  );
  await expect(shell(page)).toHaveAttribute('data-pinned', 'true');

  await frames(page);
  expect(await page.evaluate(() => window.pinnedTest.changes)).toEqual([
    true,
    false,
    true,
    false,
    true,
    false,
    true,
  ]);
  expect(await errors()).toEqual([]);
});

test('bars that are lower when they are not pinned do not make a loop', async ({ page }) => {
  const { errors } = await open(page, { width: 360, height: 553 });
  await expect(shell(page)).toHaveAttribute('data-pinned', 'true');
  // This layout breaks the rule of the helper. Pinned, the bars are 216 px. Not pinned, 160 px.
  await page.addStyleTag({ content: `#shell[data-pinned='false'] #places { height: 1rem; }` });
  await frames(page);
  const writes = () => page.evaluate(() => window.pinnedTest.writes);
  await page.evaluate(() => (window.pinnedTest.writes.length = 0));

  // 216 px of 400 px is 54%, and 160 px is 40%. The state must stay "not pinned".
  await page.setViewportSize({ width: 360, height: 400 });
  await expect(shell(page)).toHaveAttribute('data-pinned', 'false');
  await frames(page);
  // One write, from "true" to "false".
  expect(await writes()).toEqual(['true']);

  // A new viewport height: one try of the pinned layout (216 px of 410 px is 53%), then no more.
  // The try is 2 writes: to "true" and back to "false".
  await page.setViewportSize({ width: 360, height: 410 });
  await expect.poll(writes).toEqual(['true', 'false', 'true']);
  await frames(page);
  expect(await writes()).toEqual(['true', 'false', 'true']);
  await expect(shell(page)).toHaveAttribute('data-pinned', 'false');

  // 216 px of 553 px fits in the pinned layout.
  await page.setViewportSize({ width: 360, height: 553 });
  await expect(shell(page)).toHaveAttribute('data-pinned', 'true');
  await frames(page);
  expect(await writes()).toEqual(['true', 'false', 'true', 'false']);
  expect(await page.evaluate(() => window.pinnedTest.changes)).toEqual([true, false, true]);
  expect(await errors()).toEqual([]);
});

test('after the stop, the attribute is away and nothing measures', async ({ page }) => {
  const { errors } = await open(page, { width: 360, height: 553 });
  await expect(shell(page)).toHaveAttribute('data-pinned', 'true');
  await page.evaluate(() => window.pinnedTest.stop());
  await expect(shell(page)).not.toHaveAttribute('data-pinned');
  await page.evaluate(() => (window.pinnedTest.writes.length = 0));

  await setTextSize(page, '200%');
  await page.setViewportSize({ width: 360, height: 300 });
  await frames(page);
  await expect(shell(page)).not.toHaveAttribute('data-pinned');
  expect(await page.evaluate(() => [window.pinnedTest.writes, window.pinnedTest.changes])).toEqual([
    [],
    [true],
  ]);
  expect(await errors()).toEqual([]);
});
