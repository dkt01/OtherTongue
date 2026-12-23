// The helper for pinned parts (src/lib/layout/pinned.ts) in a real browser layout. No screen uses
// the helper yet, so the test page is in this file: 3 bars around a page that scrolls. The sizes
// of the 3 runs are those of the design standard of bead OtherTongue-cdta.3 (docs/design-standard/,
// chapter "Accessibility", "Tests for pinned parts"). The screens of that chapter get their own
// tests with the beads that build them.
import { readFileSync } from 'node:fs';
import { expect, test, type Page } from '@playwright/test';
import ts from 'typescript';

// The browser gets the module as JavaScript. The app build does not have it while no screen
// imports it. TypeScript changes this one file only, and no bundler runs. So the test page must
// give the browser each module that pinned.ts imports: see SVELTE_STUB.
const MODULE = ts.transpileModule(
  readFileSync(new URL('../src/lib/layout/pinned.ts', import.meta.url), 'utf8'),
  { compilerOptions: { module: ts.ModuleKind.ESNext, target: ts.ScriptTarget.ES2022 } },
).outputText;

// pinned.ts imports `untrack` from `svelte`. The test page has no Svelte and no effect, so the
// import map of the page gives this stub for `svelte`: it calls the function. If pinned.ts gets
// another import, the page fails to load ("Failed to resolve module specifier"). Then add that
// import here.
const SVELTE_STUB = 'export const untrack = (fn) => fn();';

// At 100% text the bars are 64 px, 80 px and 72 px high: 216 px. The mark and the choice are 600 px
// and 640 px below the top of the content, at each text size. The list is 700 px below it, and it
// scrolls by itself.
const HTML = `<!doctype html>
<html lang="en">
  <head>
    <meta charset="utf-8" />
    <meta name="viewport" content="width=device-width, initial-scale=1" />
    <title>Pinned parts test</title>
    <script type="importmap">{ "imports": { "svelte": "./svelte.js" } }</script>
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
      #result { height: 0; overflow: hidden; }
      #heading { margin: 0; font: inherit; height: 20px; }
      #row { height: 5rem; }
      #places { height: 4.5rem; }
      #content { position: relative; height: 200vh; }
      #middle { position: absolute; top: 50%; }
      #mark, #choice { position: absolute; left: 0; height: 20px; margin: 0; }
      #mark { top: 600px; right: 0; }
      #choice { top: 640px; }
      #list { position: absolute; left: 0; top: 700px; width: 200px; height: 60px; overflow-y: auto; }
      #option { display: block; height: 20px; margin: 0 0 180px; }
    </style>
  </head>
  <body>
    <div id="shell">
      <header><button id="back" type="button">Back</button></header>
      <main id="page">
        <div id="content">
          <span id="middle"></span>
          <p id="mark">Mark</p>
          <button id="choice" type="button">Choice</button>
          <div id="list"><button id="option" type="button">Option</button></div>
        </div>
      </main>
      <div id="actions">
        <div id="result"><h2 id="heading" tabindex="-1">Not quite</h2></div>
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
      const values = [];
      const shell = find('#shell');
      new MutationObserver((records) => {
        for (const record of records) writes.push(record.oldValue);
      }).observe(shell, { attributeFilter: ['data-pinned'], attributeOldValue: true });
      const write = shell.setAttribute.bind(shell);
      shell.setAttribute = (name, value) => {
        if (name === 'data-pinned') values.push(value);
        write(name, value);
      };
      // The result is inside the action bar. It must count one time.
      const start = () =>
        pinnedParts(() => [find('header'), find('#actions'), find('#result'), find('#places')], {
          onChange: (pinned) => changes.push(pinned),
        })(shell);
      let stop = start();
      window.pinnedTest = {
        errors,
        changes,
        writes,
        values,
        stop: () => stop(),
        // As Svelte does when a state that the attachment reads changes: stop, then start at once.
        restart() {
          stop();
          stop = start();
        },
      };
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
      /** Each value that the helper wrote to `data-pinned`. */
      values: string[];
      stop(): void;
      /** Stops the helper and starts it again in the same task. */
      restart(): void;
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
  await page.route('**/pinned-parts-test/svelte.js', (route) =>
    route.fulfill({ contentType: 'text/javascript', body: SVELTE_STUB }),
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

/** The top of the box of the element in the viewport, in px. */
const topOf = (page: Page, selector: string) =>
  page.evaluate((query) => document.querySelector(query)!.getBoundingClientRect().top, selector);

/** The scroll positions: of the document, and of the part that scrolls while the bars are pinned. */
const scrolls = (page: Page) =>
  page.evaluate(() => ({
    document: window.scrollY,
    page: document.querySelector('#page')!.scrollTop,
  }));

/** True if a hit test at the center of the element gives the element: no bar is on top of it. */
const hits = (page: Page, selector: string) =>
  page.evaluate((query) => {
    const element = document.querySelector(query)!;
    const box = element.getBoundingClientRect();
    return (
      document.elementFromPoint(box.left + box.width / 2, box.top + box.height / 2) === element
    );
  }, selector);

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
  await page.evaluate(() => window.scrollTo(0, 300));

  // A new viewport height: one try of the pinned layout (216 px of 410 px is 53%), then no more.
  // The try is 2 writes: to "true" and back to "false".
  await page.setViewportSize({ width: 360, height: 410 });
  await expect.poll(writes).toEqual(['true', 'false', 'true']);
  await frames(page);
  expect(await writes()).toEqual(['true', 'false', 'true']);
  await expect(shell(page)).toHaveAttribute('data-pinned', 'false');
  // In the try, the document did not scroll, so the browser put it at its top. The reader is back
  // at the same place.
  expect(await scrolls(page)).toEqual({ document: 300, page: 0 });

  // 216 px of 553 px fits in the pinned layout.
  await page.setViewportSize({ width: 360, height: 553 });
  await expect(shell(page)).toHaveAttribute('data-pinned', 'true');
  await frames(page);
  expect(await writes()).toEqual(['true', 'false', 'true', 'false']);
  expect(await page.evaluate(() => window.pinnedTest.changes)).toEqual([true, false, true]);
  expect(await errors()).toEqual([]);
});

test('when the text is set to 200%, the content in view stays in view', async ({ page }) => {
  const { errors } = await open(page, { width: 360, height: 740 });
  await expect(shell(page)).toHaveAttribute('data-pinned', 'true');
  await page.evaluate(() => (document.querySelector('#page')!.scrollTop = 400));
  // The header is 64 px high: the mark is at 64 + 600 - 400 px.
  expect(await topOf(page, '#mark')).toBeCloseTo(264, 0);

  await setTextSize(page, '200%');
  await expect(shell(page)).toHaveAttribute('data-pinned', 'false');
  // At 200% the header is 128 px high, so the mark went down by 64 px while the bars were still
  // pinned. It did not move when the bars let go. Now the document has the scroll position.
  expect(await topOf(page, '#mark')).toBeCloseTo(328, 0);
  expect(await scrolls(page)).toEqual({ document: 400, page: 0 });
  await expect(page.locator('#mark')).toBeInViewport({ ratio: 1 });

  // Back to 100%, with the focus on a control of the content. The header above the control gets
  // smaller, and each browser moves the content for that in its own way. So this part checks only
  // that the control is in view, with no bar on it.
  await page.locator('#choice').focus();
  await setTextSize(page, '100%');
  await expect(shell(page)).toHaveAttribute('data-pinned', 'true');
  await expect(page.locator('#choice')).toBeFocused();
  await expect(page.locator('#choice')).toBeInViewport({ ratio: 1 });
  expect(await hits(page, '#choice')).toBe(true);
  const after = await scrolls(page);
  expect(after.document).toBe(0);
  expect(after.page).toBeGreaterThan(300);
  expect(await errors()).toEqual([]);
});

test('when the viewport changes the state, the content in view stays where it was', async ({
  page,
}) => {
  // 216 px of 400 px is 54%: not pinned. The document scrolls.
  const { errors } = await open(page, { width: 360, height: 400 });
  await expect(shell(page)).toHaveAttribute('data-pinned', 'false');
  await page.evaluate(() => window.scrollTo(0, 300));
  // The mark is at 64 + 600 - 300 px.
  expect(await topOf(page, '#mark')).toBeCloseTo(364, 0);

  // From not pinned to pinned: the part between the bars has the scroll position.
  await page.setViewportSize({ width: 360, height: 553 });
  await expect(shell(page)).toHaveAttribute('data-pinned', 'true');
  expect(await topOf(page, '#mark')).toBeCloseTo(364, 0);
  expect(await scrolls(page)).toEqual({ document: 0, page: 300 });
  await expect(page.locator('#mark')).toBeInViewport({ ratio: 1 });

  // From pinned to not pinned: the document has it again.
  await page.setViewportSize({ width: 360, height: 400 });
  await expect(shell(page)).toHaveAttribute('data-pinned', 'false');
  expect(await topOf(page, '#mark')).toBeCloseTo(364, 0);
  expect(await scrolls(page)).toEqual({ document: 300, page: 0 });
  expect(await errors()).toEqual([]);
});

test('on a scrolled page, the result heading that has the focus stays in view', async ({
  page,
}) => {
  const { errors } = await open(page, { width: 360, height: 553 });
  await expect(shell(page)).toHaveAttribute('data-pinned', 'true');
  await page.evaluate(() => (document.querySelector('#page')!.scrollTop = 400));

  // The result shows in the action bar and gets the focus. The parts are then 277 px (50.1%), so
  // the action bar goes to the end of the page.
  await page.evaluate(() => {
    document.querySelector<HTMLElement>('#result')!.style.height = '61px';
    document.querySelector<HTMLElement>('#heading')!.focus();
  });
  await expect(shell(page)).toHaveAttribute('data-pinned', 'false');
  await expect(page.locator('#heading')).toBeFocused();
  await expect(page.locator('#heading')).toBeInViewport({ ratio: 1 });
  // Where it was while the bars were pinned: above the place bar (72 px) and the action bar
  // (141 px), at 553 - 72 - 141 px.
  expect(await topOf(page, '#heading')).toBeCloseTo(340, 0);
  expect(await scrolls(page)).toEqual({ document: 830, page: 0 });

  // The learner goes up the page to a control of the content. Then the result goes away, and the
  // bars are pinned again. The control stays where it was: at 64 + 640 - 500 px.
  await page.evaluate(() => {
    window.scrollTo(0, 500);
    document.querySelector<HTMLElement>('#choice')!.focus({ preventScroll: true });
    document.querySelector<HTMLElement>('#result')!.style.height = '';
  });
  await expect(shell(page)).toHaveAttribute('data-pinned', 'true');
  await expect(page.locator('#choice')).toBeFocused();
  await expect(page.locator('#choice')).toBeInViewport({ ratio: 1 });
  expect(await hits(page, '#choice')).toBe(true);
  expect(await topOf(page, '#choice')).toBeCloseTo(204, 0);
  expect(await scrolls(page)).toEqual({ document: 0, page: 500 });
  expect(await errors()).toEqual([]);
});

test('a control in the top bar that has the focus stays in view', async ({ page }) => {
  const { errors } = await open(page, { width: 360, height: 553 });
  await expect(shell(page)).toHaveAttribute('data-pinned', 'true');
  await page.evaluate(() => {
    document.querySelector('#page')!.scrollTop = 400;
    document.querySelector<HTMLElement>('#back')!.focus();
    document.querySelector<HTMLElement>('#result')!.style.height = '61px';
  });
  await expect(shell(page)).toHaveAttribute('data-pinned', 'false');
  // The top bar is the first part of the page. The control in use is more important than the
  // place in the content: the document stays at its top.
  await expect(page.locator('#back')).toBeFocused();
  await expect(page.locator('#back')).toBeInViewport({ ratio: 1 });
  expect(await scrolls(page)).toEqual({ document: 0, page: 0 });
  expect(await errors()).toEqual([]);
});

test('a box that scrolls in the content keeps its own scroll position', async ({ page }) => {
  const { errors } = await open(page, { width: 360, height: 553 });
  await expect(shell(page)).toHaveAttribute('data-pinned', 'true');
  await page.evaluate(() => {
    document.querySelector('#page')!.scrollTop = 500;
    document.querySelector<HTMLElement>('#option')!.focus({ preventScroll: true });
  });
  // The list is at 64 + 700 - 500 px, and its first control has the focus.
  expect(await topOf(page, '#option')).toBeCloseTo(264, 0);
  const listScroll = () => page.evaluate(() => document.querySelector('#list')!.scrollTop);

  await page.evaluate(
    () => (document.querySelector<HTMLElement>('#result')!.style.height = '61px'),
  );
  await expect(shell(page)).toHaveAttribute('data-pinned', 'false');
  // The document scrolls, not the list.
  expect(await topOf(page, '#option')).toBeCloseTo(264, 0);
  expect(await scrolls(page)).toEqual({ document: 500, page: 0 });
  expect(await listScroll()).toBe(0);

  await page.evaluate(() => (document.querySelector<HTMLElement>('#result')!.style.height = ''));
  await expect(shell(page)).toHaveAttribute('data-pinned', 'true');
  expect(await topOf(page, '#option')).toBeCloseTo(264, 0);
  expect(await scrolls(page)).toEqual({ document: 0, page: 500 });
  expect(await listScroll()).toBe(0);
  await expect(page.locator('#option')).toBeFocused();
  expect(await errors()).toEqual([]);
});

test('a new start of the helper keeps the state and the scroll position', async ({ page }) => {
  const { errors } = await open(page, { width: 360, height: 400 });
  await expect(shell(page)).toHaveAttribute('data-pinned', 'false');
  await page.evaluate(() => {
    window.scrollTo(0, 300);
    window.pinnedTest.values.length = 0;
    window.pinnedTest.restart();
  });
  await frames(page);
  await expect(shell(page)).toHaveAttribute('data-pinned', 'false');
  // No write of "true": the pinned layout would put the document at its top.
  expect(await page.evaluate(() => window.pinnedTest.values)).toEqual(['false']);
  expect(await scrolls(page)).toEqual({ document: 300, page: 0 });
  // Each start reports its first state.
  expect(await page.evaluate(() => window.pinnedTest.changes)).toEqual([false, false]);

  // The same for the pinned state.
  await page.setViewportSize({ width: 360, height: 553 });
  await expect(shell(page)).toHaveAttribute('data-pinned', 'true');
  await page.evaluate(() => {
    window.pinnedTest.values.length = 0;
    window.pinnedTest.restart();
  });
  await frames(page);
  expect(await page.evaluate(() => window.pinnedTest.values)).toEqual(['true']);
  expect(await scrolls(page)).toEqual({ document: 0, page: 300 });
  expect(await errors()).toEqual([]);
});

test('after the stop, the attribute is away and nothing measures', async ({ page }) => {
  const { errors } = await open(page, { width: 360, height: 553 });
  await expect(shell(page)).toHaveAttribute('data-pinned', 'true');
  // The layout, and the element that the helper adds to read the small viewport.
  await expect(page.locator('body > div')).toHaveCount(2);
  await page.evaluate(() => window.pinnedTest.stop());
  await expect(shell(page)).not.toHaveAttribute('data-pinned');
  await expect(page.locator('body > div')).toHaveCount(1);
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
