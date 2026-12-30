// The helper for pinned parts (src/lib/layout/pinned.ts) in a real browser layout. No screen uses
// the helper yet, so the test page is in this file: 3 bars around a page that scrolls. The sizes
// of the 3 runs are those of design/OtherTongue-cdta.1/README.md, section "For the build", "The
// test for pinned parts". The design test also opens home, a quiz step, a result and a typed
// answer. The beads that build those screens add tests for them.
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
// scrolls by itself. The dialog is in the top bar, as a component of that bar would have it.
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
      <header>
        <button id="back" type="button">Back</button>
        <dialog id="dialog"><button id="close" type="button">Close</button></dialog>
      </header>
      <main id="page">
        <div id="content" tabindex="-1">
          <span id="middle"></span>
          <p id="mark">Mark</p>
          <button id="choice" type="button">Choice</button>
          <div id="list"><button id="option" type="button">Option</button></div>
        </div>
      </main>
      <div id="actions">
        <div id="result"><h2 id="heading" tabindex="-1">Not quite</h2></div>
        <div id="row"><button id="check" type="button">Check</button></div>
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
          scrollBox: () => find('#page'),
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
 * The height in px that shows the content, with the middle of the content in view. It is a hit
 * test for each px row of the viewport. A bar that is pinned takes its rows from the content.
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

// Each case of the place that the helper keeps. There are 2 directions of the change. The page
// is at its top, in its middle or at its end. The focus is on no control, in the content, in the
// top bar or in the action bar. The viewport is 360 by 553 px. The result in the action bar is
// 61 px high when it shows. Then the parts are 277 px (50.1%), and nothing is pinned.
// - Pinned, the page part is between 64 px and 401 px. It scrolls 1106 - 337 px: 769 px.
// - Not pinned, the document is 1383 px high. It scrolls 830 px, and 769 px with no result.
// - In each state, the top of the content is at 64 px less the scroll position.
const POSITIONS = [
  ['top', 0],
  ['middle', 400],
  // The end of the page part. Before a change to "pinned", the document is at its end: 830 px.
  // When the result goes away, the browser puts the document at its new end.
  ['end', 769],
] as const;

// The control that gets the focus, for each direction: [to "not pinned", to "pinned"].
const FOCUS = [
  ['no focus', null],
  // "Choice" is 640 px below the top of the content. It shows only with the page in its middle.
  ['the focus in the content', ['#choice', '#choice']],
  // The content can get the focus, as a region does after a "Skip to content" link. It is higher
  // than the view.
  ['the focus on the content', ['#content', '#content']],
  ['the focus in the top bar', ['#back', '#back']],
  // The heading of the result shows only when the result shows.
  ['the focus in the action bar', ['#heading', '#check']],
] as const;

/** Shows the result in the action bar (61 px), or hides it. Call it in the page. */
const showResult = (show: boolean) => {
  document.querySelector<HTMLElement>('#result')!.style.height = show ? '61px' : '';
};

/**
 * Opens the test page at 360 by 553 px in the state before the change. To change the state, show
 * the result (to "not pinned") or hide it (to "pinned").
 */
async function openBefore(page: Page, to: boolean) {
  const opened = await open(page, { width: 360, height: 553 });
  await expect(shell(page)).toHaveAttribute('data-pinned', 'true');
  if (to) {
    await page.evaluate(showResult, true);
    await expect(shell(page)).toHaveAttribute('data-pinned', 'false');
    await frames(page);
  }
  return opened;
}

/** After the change: the state, and each measurement that waits. */
async function changed(page: Page, to: boolean) {
  await expect(shell(page)).toHaveAttribute('data-pinned', String(to));
  await frames(page);
}

for (const to of [false, true]) {
  for (const [where, position] of POSITIONS) {
    for (const [what, controls] of FOCUS) {
      test(`to ${to ? 'pinned' : 'not pinned'}, page at its ${where}, ${what}`, async ({
        page,
      }) => {
        const { errors } = await openBefore(page, to);
        const focus = controls?.[to ? 1 : 0] ?? null;
        // One task: the scroll position, the result that shows or goes away, and the focus. The
        // helper measures in the next frame.
        await page.evaluate(
          ({ to, end, position, focus }) => {
            const box = to ? document.documentElement : document.querySelector('#page')!;
            box.scrollTop = end ? box.scrollHeight : position;
            document.querySelector<HTMLElement>('#result')!.style.height = to ? '' : '61px';
            if (focus) document.querySelector<HTMLElement>(focus)!.focus({ preventScroll: true });
          },
          { to, end: where === 'end', position, focus },
        );
        await changed(page, to);

        // The content stays where it was. The exception is a control with the focus in a bar that
        // is no longer pinned: that control stays where it was. The top bar is the first part of
        // the document, and the action bar is after the content. So the document is at its top
        // (0 px) or at its end (830 px).
        const scroll = focus === '#back' && !to ? 0 : focus === '#heading' ? 830 : position;
        expect(await scrolls(page)).toEqual(
          to ? { document: 0, page: scroll } : { document: scroll, page: 0 },
        );
        expect(await topOf(page, '#content')).toBeCloseTo(64 - scroll, 0);
        if (!to && focus === '#back') expect(await topOf(page, 'header')).toBeCloseTo(0, 0);
        // Pinned, the heading was above the place bar (72 px) and the action bar (141 px).
        if (focus === '#heading') expect(await topOf(page, focus)).toBeCloseTo(553 - 72 - 141, 0);
        if (focus) {
          await expect(page.locator(focus)).toBeFocused();
          if (focus === '#content') {
            // It cannot be fully in view. The page did not move to its top edge.
            await expect(page.locator(focus)).toBeInViewport();
          } else if (focus !== '#choice' || where === 'middle') {
            await expect(page.locator(focus)).toBeInViewport({ ratio: 1 });
            expect(await hits(page, focus)).toBe(true);
          } else {
            // The reader scrolled away from this control. The helper does not bring it back.
            await expect(page.locator(focus)).not.toBeInViewport();
          }
        }
        expect(await page.evaluate(() => window.pinnedTest.changes)).toEqual(
          to ? [true, false, true] : [true, false],
        );
        expect(await errors()).toEqual([]);
      });
    }
  }
}

// A place that is in view when nothing is pinned can be under a bar when the bars are pinned
// (WCAG 2.4.11). "Choice" is 640 px below the top of the content, and 20 px high.
for (const [bar, from, after, top] of [
  // The control is at 64 + 640 - 204 px: 500 px. Pinned, the page part ends at 401 px. It scrolls
  // 119 px more, so the control ends at 401 px.
  ['the action bar', 204, 323, 381],
  // At 64 + 640 - 684 px: 20 px. Pinned, the page part starts at 64 px.
  ['the top bar', 684, 640, 64],
] as const) {
  test(`to pinned, a control with the focus in the content does not go under ${bar}`, async ({
    page,
  }) => {
    const { errors } = await openBefore(page, true);
    await page.evaluate((from) => {
      window.scrollTo(0, from);
      document.querySelector<HTMLElement>('#result')!.style.height = '';
      document.querySelector<HTMLElement>('#choice')!.focus({ preventScroll: true });
    }, from);
    await changed(page, true);

    await expect(page.locator('#choice')).toBeFocused();
    await expect(page.locator('#choice')).toBeInViewport({ ratio: 1 });
    expect(await hits(page, '#choice')).toBe(true);
    // The page part scrolled only as far as the control needs.
    expect(await topOf(page, '#choice')).toBeCloseTo(top, 0);
    expect(await scrolls(page)).toEqual({ document: 0, page: after });
    expect(await errors()).toEqual([]);
  });
}

// A status line after the page part is not in the scroll box, and it is not a part. Pinned, it is
// in view above the action bar. Not pinned, it is after the content: 1170 px below the top of the
// document. The helper must not follow it.
for (const to of [false, true]) {
  for (const [where, position] of POSITIONS.slice(0, 2)) {
    test(`to ${to ? 'pinned' : 'not pinned'}, page at its ${where}, a status line outside the scroll box does not move the page`, async ({
      page,
    }) => {
      const { errors } = await open(page, { width: 360, height: 553 });
      await page.evaluate(() =>
        document
          .querySelector('#page')!
          .insertAdjacentHTML(
            'afterend',
            '<p id="status" role="status" style="flex: none; height: 20px; margin: 0">Saved</p>',
          ),
      );
      await expect(shell(page)).toHaveAttribute('data-pinned', 'true');
      await expect(page.locator('#status')).toBeInViewport({ ratio: 1 });
      if (to) {
        await page.evaluate(showResult, true);
        await expect(shell(page)).toHaveAttribute('data-pinned', 'false');
        await frames(page);
        await expect(page.locator('#status')).not.toBeInViewport();
      }
      await page.evaluate(
        ({ to, position }) => {
          if (to) window.scrollTo(0, position);
          else document.querySelector('#page')!.scrollTop = position;
          document.querySelector<HTMLElement>('#result')!.style.height = to ? '' : '61px';
        },
        { to, position },
      );
      await changed(page, to);

      expect(await scrolls(page)).toEqual(
        to ? { document: 0, page: position } : { document: position, page: 0 },
      );
      expect(await topOf(page, '#content')).toBeCloseTo(64 - position, 0);
      expect(await errors()).toEqual([]);
    });
  }
}

// The layout that is not pinned has a margin of 2 px above the page part. So the scroll box
// itself moves by 2 px at each change of the state. `mark` is the top of the mark after the
// change, which is 600 px below the top of the content.
for (const [to, where, from, after, mark] of [
  // A page at its top stays at its top: the content goes down by the 2 px.
  [false, 'top', 0, { document: 0, page: 0 }, 666],
  // The mark is at 64 + 600 - 400 px. It stays there: the document scrolls 2 px more.
  [false, 'middle', 400, { document: 402, page: 0 }, 264],
  [true, 'top', 0, { document: 0, page: 0 }, 664],
  // The mark is at 66 + 600 - 402 px. It stays there.
  [true, 'middle', 402, { document: 0, page: 400 }, 264],
] as const) {
  test(`to ${to ? 'pinned' : 'not pinned'}, page at its ${where}, a scroll box that moves by 2 px does not put the content at its top`, async ({
    page,
  }) => {
    const { errors } = await open(page, { width: 360, height: 553 });
    await page.addStyleTag({ content: `#shell[data-pinned='false'] #page { margin-top: 2px; }` });
    await expect(shell(page)).toHaveAttribute('data-pinned', 'true');
    if (to) {
      await page.evaluate(showResult, true);
      await expect(shell(page)).toHaveAttribute('data-pinned', 'false');
      await frames(page);
    }
    await page.evaluate(
      ({ to, from }) => {
        if (to) window.scrollTo(0, from);
        else document.querySelector('#page')!.scrollTop = from;
        document.querySelector<HTMLElement>('#result')!.style.height = to ? '' : '61px';
      },
      { to, from },
    );
    await changed(page, to);

    expect(await scrolls(page)).toEqual(after);
    expect(await topOf(page, '#mark')).toBeCloseTo(mark, 0);
    expect(await errors()).toEqual([]);
  });
}

test('a higher viewport pins the bars: with the focus in the action bar, the content stays', async ({
  page,
}) => {
  // 216 px of 400 px is 54%: not pinned. The content is 800 px high at each viewport height, so
  // the document is 1016 px high.
  const { errors } = await open(page, { width: 360, height: 400 });
  await page.addStyleTag({ content: '#content { height: 800px; }' });
  await expect(shell(page)).toHaveAttribute('data-pinned', 'false');
  await page.evaluate(() => {
    window.scrollTo(0, document.documentElement.scrollHeight);
    document.querySelector<HTMLElement>('#check')!.focus({ preventScroll: true });
  });
  // The document is at its end, and the content at 64 - 616 px.
  expect(await scrolls(page)).toEqual({ document: 616, page: 0 });
  await expect(page.locator('#check')).toBeInViewport({ ratio: 1 });

  // In a viewport of 553 px the document scrolls 463 px, so the browser puts the content at
  // 64 - 463 px. That is the nearest place that the scroll range lets it have. Then the bars are
  // pinned. The page part is 337 px high: it scrolls 463 px too, and the content stays.
  await page.setViewportSize({ width: 360, height: 553 });
  await expect(shell(page)).toHaveAttribute('data-pinned', 'true');
  await frames(page);
  expect(await scrolls(page)).toEqual({ document: 0, page: 463 });
  expect(await topOf(page, '#content')).toBeCloseTo(-399, 0);
  await expect(page.locator('#check')).toBeFocused();
  await expect(page.locator('#check')).toBeInViewport({ ratio: 1 });
  expect(await hits(page, '#check')).toBe(true);
  expect(await errors()).toEqual([]);
});

// The dialog is in the top bar, as a component of that bar would have it, or in the content. It
// shows on top of the page, so it does not move with the bar or with the content.
for (const [where, parent] of [
  ['the top bar', 'header'],
  ['the content', '#content'],
] as const) {
  test(`with a modal dialog of ${where} open, the page behind the dialog keeps its place`, async ({
    page,
  }) => {
    const { errors } = await open(page, { width: 360, height: 553 });
    await expect(shell(page)).toHaveAttribute('data-pinned', 'true');
    await page.evaluate((parent) => {
      const dialog = document.querySelector<HTMLDialogElement>('#dialog')!;
      document.querySelector(parent)!.append(dialog);
      document.querySelector('#page')!.scrollTop = 400;
      dialog.showModal();
    }, parent);
    // The focus is in the dialog.
    await expect(page.locator('#close')).toBeFocused();

    await page.evaluate(
      () => (document.querySelector<HTMLElement>('#result')!.style.height = '61px'),
    );
    await expect(shell(page)).toHaveAttribute('data-pinned', 'false');
    await frames(page);
    expect(await scrolls(page)).toEqual({ document: 400, page: 0 });
    expect(await topOf(page, '#mark')).toBeCloseTo(264, 0);

    await page.evaluate(() => (document.querySelector<HTMLElement>('#result')!.style.height = ''));
    await expect(shell(page)).toHaveAttribute('data-pinned', 'true');
    await frames(page);
    expect(await scrolls(page)).toEqual({ document: 0, page: 400 });
    expect(await topOf(page, '#mark')).toBeCloseTo(264, 0);
    await expect(page.locator('#close')).toBeFocused();
    expect(await errors()).toEqual([]);
  });
}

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

// The content is 800 px high, and 700 px in the new state, as after a new flow of its text. So the
// scroll range of the new state is too short for the old place. The list is 620 px below the top
// of the content.
for (const [name, to, after, top] of [
  // Pinned, the page part is at its end: 800 - 337 px. The document then scrolls 977 - 553 px only.
  ['to not pinned', false, { document: 424, page: 0 }, 260],
  // Not pinned, the document is at its end: 463 px after the result goes away. The page part then
  // scrolls 700 - 337 px only.
  ['to pinned', true, { document: 0, page: 363 }, 321],
] as const) {
  test(`${name}, at the end of the scroll range, a list in the content does not scroll`, async ({
    page,
  }) => {
    const { errors } = await open(page, { width: 360, height: 553 });
    await page.addStyleTag({
      content: `#content { height: 800px; } #list { top: 620px; }
        #shell[data-pinned='${to}'] #content { height: 700px; }`,
    });
    if (to) {
      await page.evaluate(
        () => (document.querySelector<HTMLElement>('#result')!.style.height = '61px'),
      );
    }
    await expect(shell(page)).toHaveAttribute('data-pinned', String(!to));
    await frames(page);
    await page.evaluate((to) => {
      const box = to ? document.documentElement : document.querySelector('#page')!;
      box.scrollTop = box.scrollHeight;
      document.querySelector<HTMLElement>('#result')!.style.height = to ? '' : '61px';
      document.querySelector<HTMLElement>('#option')!.focus({ preventScroll: true });
    }, to);
    await expect(shell(page)).toHaveAttribute('data-pinned', String(to));
    await frames(page);

    // The page or the document is at its end. The control went down by the px that the range does
    // not have, and the list did not scroll to hide that.
    expect(await scrolls(page)).toEqual(after);
    expect(await page.evaluate(() => document.querySelector('#list')!.scrollTop)).toBe(0);
    expect(await topOf(page, '#option')).toBeCloseTo(top, 0);
    await expect(page.locator('#option')).toBeFocused();
    expect(await errors()).toEqual([]);
  });
}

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
