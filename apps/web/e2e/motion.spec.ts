// The named motions of the app (docs/design-standard/motion.md): what moves, with which token of
// time and easing, and the form of each motion with reduced motion. A motion never holds back a
// press or the focus. The lesson end has its own spec (lesson-end.spec.ts), and so have the
// loading blocks (path.spec.ts, review.spec.ts).
import { expect, test, type Page } from '@playwright/test';
import { tokenColor } from './lib/computed';
import {
  DESKTOP,
  finishCourseLesson,
  h1,
  link,
  openHome,
  PHONE,
  place,
  settleHome,
} from './lib/course';
import {
  button,
  expectStep,
  finishLesson,
  goToStep,
  heading,
  matchPairs,
  openLesson,
  PAUSE_MS,
  press,
  radio,
  resultHeading,
  resultWords,
  scan,
} from './lib/lesson';
import { motionEnd, release, takeMotions, watchMotion, type Motion } from './lib/motion';

// The values of the motion tokens (apps/web/src/tokens/core.css).
const MS = { press: 110, quick: 140, tab: 260, open: 340, leaveStep: 160, step: 280 };
const MORE_MS = { result: 300, grow: 450, sheet: 320, pop: 420, end: 560, fade: 120, stagger: 45 };
/**
 * A motion takes this time or less, with its delay (motion.md, "Rules", rule 3). The loading
 * blocks are an exception of that rule: 3 beats and 2 delays.
 */
const LONGEST_MS = 1500;
const LOADING_MS = 3 * 480 + 2 * MORE_MS.stagger;
const EASE = {
  enter: 'cubic-bezier(0.2, 0.8, 0.2, 1)',
  exit: 'cubic-bezier(0.4, 0, 1, 1)',
  pop: 'cubic-bezier(0.34, 1.56, 0.64, 1)',
  fade: 'linear',
};
const PRESSED = 'matrix(0.94, 0, 0, 0.94, 0, 0)';
/** The transform of a part at the end of a motion that moved it. */
const AT_REST = 'matrix(1, 0, 0, 1, 0, 0)';
/** The start of the result bar: below the bottom edge, but for its padding and 0.5rem. */
const BAR_START = 'translateY(calc(100% - 24px))';

/** A motion on a part with no box shows nothing: each motion is on a part that has a box. */
function expectBoxes(list: Motion[]) {
  expect(list.filter((motion) => !motion.box)).toEqual([]);
}

/** Collects the motions of the page until `done` says that the list is complete. */
async function collect(page: Page, done: (list: Motion[]) => boolean): Promise<Motion[]> {
  const all: Motion[] = [];
  await expect
    .poll(async () => {
      all.push(...(await takeMotions(page)));
      return done(all);
    })
    .toBe(true);
  expectBoxes(all);
  return all;
}

/** The motions of the parts whose tag and classes start with `part`, for example `div.stim`. */
const of = (list: Motion[], part: string) => list.filter((motion) => motion.on.startsWith(part));
const has = (part: string) => (list: Motion[]) => of(list, part).length > 0;

/**
 * The rules for each motion (motion.md, "Rules"): only `opacity` and `transform` change, a motion
 * plays a fixed number of times, and it takes 1.5 s or less with its delay. A loading block of
 * a page that comes takes 1.53 s.
 */
function expectRules(list: Motion[]) {
  expect(
    list.filter((motion) => !/^(opacity|transform|opacity transform)$/.test(motion.props)),
  ).toEqual([]);
  expect(list.filter((motion) => !Number.isFinite(motion.iterations))).toEqual([]);
  expect(
    list.filter((motion) => motion.end > (motion.name === 'breathe' ? LOADING_MS : LONGEST_MS)),
  ).toEqual([]);
}

/** The small flower of the skin, in the heading of a result "Right". */
const FLOWER = 'svg.fb-flower';
const flower = (page: Page) => resultHeading(page).locator(FLOWER);
/** The motion of the small flower: half a turn from 20%, after the check mark starts. */
const FLOWER_IN = {
  name: 'from',
  props: 'opacity transform',
  from: 'rotate(-180deg) scale(0.2)',
  fromOpacity: '0',
  duration: MORE_MS.end,
  end: MS.quick * 1.5 + MORE_MS.end,
  easing: EASE.pop,
  iterations: 1,
};

/** The width that the flower takes in a line: `--c-icon-size-large` and `--c-space-2`. */
const FLOWER_ROOM = 24 + 8;

/**
 * Checks that the flower is in the line of the last word of the heading, at the right of that
 * word. Returns the box of each line of the words.
 */
async function expectFlowerAfterWords(page: Page) {
  const box = (await flower(page).boundingBox())!;
  // `--c-icon-size-large`.
  expect([box.width, box.height]).toEqual([24, 24]);
  const lines = await resultWords(page);
  const last = lines.at(-1)!;
  expect(box.x).toBeGreaterThanOrEqual(last.x + last.width);
  const middle = box.y + box.height / 2;
  expect(middle).toBeGreaterThan(last.y);
  expect(middle).toBeLessThan(last.y + last.height);
  return lines;
}

const entry = (page: Page) => page.getByRole('button', { name: 'Report a problem' });
const sheet = (page: Page) => page.getByRole('dialog', { name: 'Report a problem' });

test('with reduced motion, the first lesson and each kind of step move no part', async ({
  page,
}) => {
  await watchMotion(page);
  // The first lesson of the course, from the path and back to it. Then each place.
  await openHome(page);
  await link(page, 'Open lesson 1').click();
  await finishCourseLesson(page);
  await expect(h1(page)).toHaveText('Learn');
  await place(page, 'Script').click();
  await expect(h1(page)).toHaveText('Script');
  await place(page, 'You').click();
  await expect(h1(page)).toHaveText('You');
  await entry(page).click();
  await expect(sheet(page)).toBeVisible();
  await motionEnd(page);
  const first = await takeMotions(page);

  // A lesson with each kind of step, and each result.
  await openLesson(page);
  await finishLesson(page);
  await motionEnd(page);
  const all = [...first, ...(await takeMotions(page))];

  // No animation and no transition changes `transform`. A part only fades, one time.
  expectBoxes(all);
  expect(all.filter((motion) => motion.props !== 'opacity')).toEqual([]);
  expect([...new Set(all.map((motion) => motion.name))]).toEqual(['fade']);
  expect(all.every((motion) => motion.duration === MORE_MS.fade)).toBe(true);
  expect(all.every((motion) => motion.easing === EASE.fade && motion.iterations === 1)).toBe(true);
  // A new page, a new step, a new word card and a sheet that opens have the fade.
  for (const part of ['div.home', 'div.page', 'div.stim', 'div.resp', 'div.word', 'dialog']) {
    expect(of(all, part), part).not.toEqual([]);
  }
  // The copy of the old step has no fade, so it is never in the page.
  expect(all.some((motion) => motion.inert)).toBe(false);
});

for (const colorScheme of ['light', 'dark'] as const) {
  test(`with reduced motion, the small flower of "Right" shows at once, ${colorScheme} theme`, async ({
    page,
  }) => {
    await page.emulateMedia({ colorScheme, reducedMotion: 'reduce' });
    await watchMotion(page);
    await openLesson(page);
    await goToStep(page, 3);
    await motionEnd(page);
    await takeMotions(page);

    /** The flower is a decoration in the decoration color of the skin, after the words. */
    const expectFlower = async (title: string) => {
      await expect(resultHeading(page)).toHaveText(title);
      await expect(resultHeading(page)).toBeFocused();
      // A screen reader gets the words only.
      await expect(resultHeading(page)).toHaveAccessibleName(title);
      await expect(flower(page)).toHaveCount(1);
      await expect(flower(page)).toHaveAttribute('aria-hidden', 'true');
      await expect(flower(page)).toBeInViewport({ ratio: 1 });
      await expect(flower(page)).toHaveCSS('animation-name', 'none');
      await expect(flower(page)).toHaveCSS('opacity', '1');
      await expect(flower(page)).toHaveCSS('transform', 'none');
      await expect(flower(page)).toHaveCSS('pointer-events', 'none');
      await expectFlowerAfterWords(page);
      // The flower has the decoration color, and that color is not the fill of the bar.
      const deco = await tokenColor(page, '--s-color-deco');
      await expect(flower(page).locator('circle')).toHaveCount(9);
      await expect(flower(page).locator('circle').first()).toHaveCSS('fill', deco);
      await expect(flower(page).locator('circle').last()).toHaveCSS('fill', deco);
      await expect(page.locator('.abar')).not.toHaveCSS('background-color', deco);
      await expect(page.locator('.abar')).toHaveCSS(
        'background-color',
        await tokenColor(page, '--c-color-ok-fill'),
      );
    };

    await radio(page, 'mother').check();
    await press(page, 'Check');
    await expectFlower('Right');

    // The matching step: each pair right on the first try.
    await press(page, 'Continue');
    await press(page, 'Skip this step');
    await expectStep(page, 5, 'Match the pairs');
    await matchPairs(page);
    await press(page, 'Check');
    await expectFlower('3 of 3 pairs right on the first try');

    // From step 3 to this result, the flower had no motion, and no motion changed `transform`.
    // The only motions were fades of `opacity`, for example of a new step.
    await motionEnd(page);
    const moved = await takeMotions(page);
    expect(of(moved, FLOWER)).toEqual([]);
    expect(moved.filter((motion) => motion.props !== 'opacity')).toEqual([]);
  });
}

/**
 * The width that the words of the result heading need in one line, and the width that a line of
 * the heading has. Both come from the layout of the page, so they are correct with each font.
 */
async function wordRoom(page: Page) {
  const lines = await resultWords(page);
  const { space, room } = await resultHeading(page).evaluate((title) => {
    const words = title.querySelector(':scope > span')!;
    const texts = document.createTreeWalker(words, NodeFilter.SHOW_TEXT);
    const range = document.createRange();
    // The widest space: a space at the end of a line has no width.
    let space = 0;
    for (let text = texts.nextNode(); text; text = texts.nextNode()) {
      const data = text.textContent ?? '';
      for (let at = data.indexOf(' '); at >= 0; at = data.indexOf(' ', at + 1)) {
        range.setStart(text, at);
        range.setEnd(text, at + 1);
        space = Math.max(space, range.getBoundingClientRect().width);
      }
    }
    const end =
      title.getBoundingClientRect().right - parseFloat(getComputedStyle(title).paddingRight);
    return { space, room: end - words.getBoundingClientRect().left };
  });
  const need = lines.reduce((sum, line) => sum + line.width, 0) + (lines.length - 1) * space;
  return { need, room };
}

/** Makes the page so wide that a line of the result heading has `more` px after the words. */
async function setWordRoom(page: Page, more: number) {
  for (let tries = 0; tries < 4; tries += 1) {
    const { need, room } = await wordRoom(page);
    const add = Math.round(need + more - room);
    if (add === 0) break;
    const { width, height } = page.viewportSize()!;
    await page.setViewportSize({ width: width + add, height });
  }
  const { need, room } = await wordRoom(page);
  expect(Math.abs(room - need - more)).toBeLessThan(1);
}

test('on a phone, the small flower is in the line of the last word, also when only the words fit in one line', async ({
  page,
}) => {
  await page.setViewportSize(PHONE);
  await openLesson(page);
  await goToStep(page, 5);
  await matchPairs(page);
  await press(page, 'Check');
  await expect(resultHeading(page)).toHaveText('3 of 3 pairs right on the first try');
  await motionEnd(page);

  /** The last word and the flower are in line 2, below the first words. */
  const expectLastWordWithFlower = async () => {
    const lines = await expectFlowerAfterWords(page);
    expect(lines).toHaveLength(2);
    expect(lines[1]!.width).toBeLessThan(lines[0]!.width);
    const box = (await flower(page).boundingBox())!;
    expect(box.x).toBeLessThan(lines[0]!.x + lines[0]!.width);
    expect(box.y).toBeGreaterThan(lines[0]!.y);
    await expect(flower(page)).toBeInViewport({ ratio: 1 });
  };
  // 360 px: the words need 2 lines. The flower takes no width from them.
  await expectLastWordWithFlower();

  // A line has room for the words, but not for the words and the flower. The flower does not go
  // to a new line alone: the last word goes with it.
  await setWordRoom(page, FLOWER_ROOM / 2);
  await expectLastWordWithFlower();

  // A line has room for the words and the flower.
  await setWordRoom(page, FLOWER_ROOM * 1.5);
  expect(await expectFlowerAfterWords(page)).toHaveLength(1);
  await expect(flower(page)).toBeInViewport({ ratio: 1 });
});

test('a result that is not "Right" has no small flower', async ({ page }) => {
  await openLesson(page);
  await goToStep(page, 3);
  await radio(page, 'older brother').check();
  await press(page, 'Check');
  await expect(resultHeading(page)).toHaveText('Not quite');
  await expect(page.locator(FLOWER)).toHaveCount(0);

  // "Show answer" on the next steps: no flower in "Counted as a hint".
  await press(page, 'Continue');
  await press(page, 'Skip this step');
  await expectStep(page, 5, 'Match the pairs');
  await press(page, 'Show answer');
  await expect(resultHeading(page)).toHaveText('Counted as a hint');
  await expect(page.locator(FLOWER)).toHaveCount(0);
});

test('with reduced motion, a pressed control keeps its size', async ({ page }) => {
  await openLesson(page);
  const start = button(page, 'Start lesson');
  const box = (await start.boundingBox())!;
  await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
  await page.mouse.down();
  await expect(start).toHaveCSS('transform', 'none');
  await expect(start).toHaveCSS('transition-duration', '0s');
  await page.mouse.up();
  await expectStep(page, 1, 'New words');
});

test('with reduced motion, the page cuts no part: only a page with motion cuts a part that comes in', async ({
  page,
}) => {
  // A part that is too wide must scroll, not go out of view (WCAG 1.4.10).
  await openHome(page);
  await expect(page.locator('main')).toHaveCSS('overflow-x', 'auto');
  await page.emulateMedia({ reducedMotion: 'no-preference' });
  await expect(page.locator('main')).toHaveCSS('overflow-x', 'clip');

  await page.emulateMedia({ reducedMotion: 'reduce' });
  await openLesson(page);
  await expect(page.locator('main.lesson')).toHaveCSS('overflow-x', 'visible');
  await page.emulateMedia({ reducedMotion: 'no-preference' });
  await expect(page.locator('main.lesson')).toHaveCSS('overflow-x', 'clip');
});

test.describe('with motion', () => {
  test.use({ reducedMotion: 'no-preference' });

  test('a change of place: the page comes in from the side of its place, and the mark grows', async ({
    page,
  }) => {
    await watchMotion(page);
    await openHome(page);
    await motionEnd(page);
    await takeMotions(page);

    // "You" is in the right half of the bar: its page comes in from the right.
    await place(page, 'You').click();
    await expect(h1(page)).toHaveText('You');
    let moved = await collect(page, has('div.page'));
    const [you] = of(moved, 'div.page');
    expect(you).toMatchObject({
      name: 'from',
      props: 'opacity transform',
      from: 'translateX(24px)',
      fromOpacity: '0',
      duration: MS.tab,
      easing: EASE.enter,
      // The title of the new page had the focus when the motion started.
      focus: 'h1: You',
    });
    expect(of(moved, 'a.place').at(-1)).toMatchObject({
      from: 'scale(0.88)',
      fromOpacity: '1',
      duration: MS.tab,
      easing: EASE.pop,
    });
    expectRules(moved);

    // "Learn" is in the left half: its page comes in from the left.
    await place(page, 'Learn').click();
    await settleHome(page);
    moved = await collect(page, has('div.home'));
    expect(of(moved, 'div.home')).toHaveLength(1);
    expect(of(moved, 'div.home')[0]).toMatchObject({ from: 'translateX(-24px)' });
    // The page that shows only the loading blocks has no motion: the page after it has.
    expect(of(moved, 'div.page')).toEqual([]);
    await motionEnd(page);
    await takeMotions(page);

    // Learn and Script are one page. A change between them starts the motion each time.
    await place(page, 'Script').click();
    await expect(h1(page)).toHaveText('Script');
    moved = await collect(page, has('main'));
    expect(of(moved, 'main')[0]).toMatchObject({
      from: 'translateX(-24px)',
      duration: MS.tab,
      focus: 'h1: Script',
    });
    expect(of(moved, 'a.place')).toHaveLength(1);
    await motionEnd(page);
    await takeMotions(page);

    await place(page, 'Learn').click();
    await expect(h1(page)).toHaveText('Learn');
    moved = await collect(page, has('div.home'));
    expect(of(moved, 'div.home')[0]).toMatchObject({
      from: 'translateX(-24px)',
      focus: 'h1: Learn',
    });
    expect(of(moved, 'a.place')).toHaveLength(1);
    expectRules(moved);
  });

  test('the page of each place shows its motion: it starts at the side of its place, with no opacity', async ({
    page,
  }) => {
    // Each motion stops at its start. A part with no box would show its end state there.
    await watchMotion(page, { hold: true });
    await openHome(page);
    const inContents = page.locator('main > .contents > :first-child');
    for (const [name, part, x] of [
      ['Learn', inContents, -24],
      ['Dictionary', inContents, 24],
      ['Script', page.locator('main'), -24],
      ['You', page.locator('main > .page'), 24],
    ] as const) {
      if (name !== 'Learn') await place(page, name).click();
      await expect(h1(page)).toHaveText(name);
      await expect(part, name).toHaveCSS('opacity', '0');
      await expect(part, name).toHaveCSS('transform', `matrix(1, 0, 0, 1, ${x}, 0)`);
      const box = (await part.boundingBox())!;
      expect(box.width * box.height, name).toBeGreaterThan(0);
      await release(page);
      await expect(part, name).toHaveCSS('opacity', '1');
      await expect(part, name).toHaveCSS('transform', AT_REST);
    }
  });

  test('a control works while the page comes in', async ({ page }) => {
    // Each motion stops at its start: the new page is not in view yet.
    await watchMotion(page, { hold: true });
    await openHome(page);
    await place(page, 'You').click();
    await expect(h1(page)).toHaveText('You');
    await expect(h1(page)).toBeFocused();
    await collect(page, has('div.page'));
    await expect(page.locator('main > .page')).toHaveCSS('opacity', '0');

    // A link of the page that comes in, and then a place of the bar.
    await link(page, 'Settings').click();
    await expect(h1(page)).toHaveText('Settings');
    await expect(h1(page)).toBeFocused();
    await place(page, 'Script').click();
    await expect(h1(page)).toHaveText('Script');
    await expect(h1(page)).toBeFocused();
    // The title shows while the lessons load, and that page has no motion. The page that follows
    // has: wait for its motion, or `release` ends nothing and the motion then stops at its start.
    await expect(page.locator('main')).toHaveCSS('opacity', '0');
    await release(page);
    await expect(page.locator('main')).toHaveCSS('opacity', '1');
  });

  test('the lesson grows in, and a step comes in from the side of its direction', async ({
    page,
  }) => {
    await watchMotion(page);
    await openLesson(page);
    await expect(button(page, 'Start lesson')).toBeVisible();
    let moved = await collect(page, has('div.panes'));
    expect(of(moved, 'div.panes')[0]).toMatchObject({
      from: 'scale(0.92)',
      fromOpacity: '0',
      duration: MS.open,
      easing: EASE.pop,
    });
    // The action bar and the page are the parts that the layout measures: they do not move.
    expect([...of(moved, 'div.abar'), ...of(moved, 'main')]).toEqual([]);
    await motionEnd(page);
    await takeMotions(page);

    // Forward: from the right. The word grows from 90%.
    await press(page, 'Start lesson');
    await expectStep(page, 1, 'New words');
    moved = await collect(page, (list) => has('div.resp')(list) && has('p.huge')(list));
    for (const part of ['div.stim', 'div.resp']) {
      expect(of(moved, part), part).toHaveLength(1);
      expect(of(moved, part)[0], part).toMatchObject({
        name: 'from',
        from: 'translateX(48px)',
        fromOpacity: '0',
        duration: MS.step,
        easing: EASE.enter,
        focus: 'h1: New words',
        inert: false,
      });
    }
    expect(of(moved, 'p.huge')[0]).toMatchObject({
      from: 'scale(0.9)',
      duration: MS.step,
      easing: EASE.pop,
    });
    await motionEnd(page);
    await takeMotions(page);

    // From word to word, only the word card moves.
    await press(page, 'Next word');
    await expect(page.locator('.wpager')).toHaveText('Word 2 of 3');
    moved = await collect(page, has('div.word'));
    expect(of(moved, 'div.word')[0]).toMatchObject({
      from: 'translateX(48px)',
      duration: MS.step,
      easing: EASE.enter,
    });
    expect([...of(moved, 'div.stim'), ...of(moved, 'div.resp'), ...of(moved, 'div.abar')]).toEqual(
      [],
    );
    await motionEnd(page);
    await takeMotions(page);

    await press(page, 'Back');
    await expect(page.locator('.wpager')).toHaveText('Word 1 of 3');
    moved = await collect(page, has('div.word'));
    expect(of(moved, 'div.word')[0]).toMatchObject({ from: 'translateX(-48px)' });
    await motionEnd(page);

    // To the next step: the old step goes out to the left, as a copy that takes no input.
    for (const name of ['Next word', 'Next word']) await press(page, name);
    await motionEnd(page);
    await takeMotions(page);
    await press(page, 'Continue');
    await expectStep(page, 2, 'Note');
    moved = await collect(page, (list) => of(list, 'div.resp').length === 2);
    const out = moved.filter((motion) => motion.inert);
    expect(out.map((motion) => motion.on).sort()).toEqual(['div.resp', 'div.stim']);
    for (const motion of out) {
      expect(motion).toMatchObject({
        name: 'to',
        props: 'opacity transform',
        to: 'translateX(-48px)',
        duration: MS.leaveStep,
        easing: EASE.exit,
      });
    }
    const coming = moved.filter((motion) => !motion.inert && /^div\.(stim|resp)$/.test(motion.on));
    expect(coming).toHaveLength(2);
    for (const motion of coming) {
      expect(motion).toMatchObject({ from: 'translateX(48px)', focus: 'h1: Note' });
    }
    expect(of(moved, 'div.abar')).toEqual([]);
    expectRules(moved);
    // The copy leaves the page when its motion ends. The title is then the only `h1`.
    await expect(page.locator('.leaving')).toHaveCount(0);
    await expect(page.locator('h1')).toHaveCount(1);
    await motionEnd(page);
    await takeMotions(page);

    // After "Back", the directions are the reverse.
    await press(page, 'Back');
    await expectStep(page, 1, /New words/);
    moved = await collect(page, (list) => of(list, 'div.resp').length === 2);
    expect(moved.filter((motion) => motion.inert).map((motion) => motion.to)).toEqual([
      'translateX(48px)',
      'translateX(48px)',
    ]);
    expect(
      moved
        .filter((motion) => !motion.inert && /^div\.(stim|resp)$/.test(motion.on))
        .map((motion) => motion.from),
    ).toEqual(['translateX(-48px)', 'translateX(-48px)']);
    await expect(page.locator('.leaving')).toHaveCount(0);
  });

  test('a control works while a step comes in, and the copy of the old step takes no input', async ({
    page,
  }) => {
    await watchMotion(page, { hold: true });
    await openLesson(page);
    await press(page, 'Start lesson');
    await expectStep(page, 1, 'New words');
    for (const name of ['Next word', 'Next word', 'Continue']) await press(page, name);
    await expectStep(page, 2, 'Note');
    // The new step is at the start of its motion, and the copy of the old step is on top of it.
    await collect(page, (list) => list.some((motion) => motion.inert));
    await expect(page.locator('.leaving')).toHaveCount(1);
    await expect(page.locator('.lesson > .panes > .stim')).toHaveCSS('opacity', '0');
    // A screen reader and the keyboard find only the new step.
    await expect(heading(page)).toHaveCount(1);
    await expect(heading(page)).toBeFocused();
    await expect(page.locator('.leaving')).toHaveAttribute('aria-hidden', 'true');
    expect(await page.locator('.leaving [id], .leaving [name]').count()).toBe(0);

    // A press on a control of the new step, under the copy, counts.
    await page.getByRole('button', { name: 'English' }).click();
    await expect(page.getByRole('button', { name: 'English' })).toHaveAttribute(
      'aria-pressed',
      'false',
    );
    await press(page, 'Continue');
    await expectStep(page, 3, 'Choose the meaning');
    // A new change of step removes the copy of the step before.
    await expect(page.locator('.leaving')).toHaveCount(1);
    await release(page);
    await expect(page.locator('.leaving')).toHaveCount(0);
  });

  test('a choice gets larger one time, and the result bar comes up for "Right"', async ({
    page,
  }) => {
    await watchMotion(page);
    await openLesson(page);
    await goToStep(page, 3);
    await motionEnd(page);
    await takeMotions(page);

    await radio(page, 'mother').check();
    let moved = await collect(page, has('label.opt'));
    expect(of(moved, 'label.opt')).toHaveLength(1);
    expect(of(moved, 'label.opt')[0]).toMatchObject({
      name: 'pulse',
      props: 'transform',
      mid: 'scale(1.03)',
      duration: MS.quick,
      easing: EASE.pop,
      iterations: 1,
    });
    await motionEnd(page);
    await takeMotions(page);

    await press(page, 'Check');
    await expect(resultHeading(page)).toHaveText('Right');
    await expect(resultHeading(page)).toBeFocused();
    moved = await collect(
      page,
      (list) => has('svg.icon')(list) && has('li.opt.ok')(list) && has(FLOWER)(list),
    );
    expect(of(moved, 'div.abar')[0]).toMatchObject({
      name: 'from',
      from: BAR_START,
      // The bar does not fade: it only comes up.
      fromOpacity: '1',
      duration: MORE_MS.result,
      easing: EASE.enter,
      // The heading of the result had the focus when the bar started.
      focus: 'h2: Right',
    });
    // The check mark grows from 30%, with the spring.
    expect(of(moved, 'svg.icon')).toHaveLength(1);
    expect(of(moved, 'svg.icon')[0]).toMatchObject({
      name: 'from',
      from: 'scale(0.3)',
      duration: MORE_MS.pop,
      end: MS.quick + MORE_MS.pop,
      easing: EASE.pop,
    });
    expect(of(moved, 'li.opt.ok')[0]).toMatchObject({
      name: 'pulse',
      mid: 'scale(1.03)',
      duration: MS.tab,
      iterations: 1,
    });
    // The small flower turns in one time, with the spring.
    expect(of(moved, FLOWER)).toEqual([expect.objectContaining(FLOWER_IN)]);
    // "Right" takes 0.8 s or less for all its parts.
    expect(Math.max(...moved.map((motion) => motion.end))).toBeLessThanOrEqual(800);
    expectRules(moved);

    // The bar is in its place at the end, and "Continue" works. The flower is at rest.
    await motionEnd(page);
    await expect(page.locator('.abar')).toBeInViewport({ ratio: 1 });
    await expect(flower(page)).toBeInViewport({ ratio: 1 });
    await expect(flower(page)).toHaveCSS('opacity', '1');
    await expect(flower(page)).toHaveCSS('transform', AT_REST);
    await press(page, 'Continue');
    await expectStep(page, 4, 'Listen, then choose the word');

    // A result that the learner comes back to shows at once: the bar and the choice do not move.
    await motionEnd(page);
    await takeMotions(page);
    await press(page, 'Back');
    await expectStep(page, 3, /Choose the meaning/);
    await expect(resultHeading(page)).toHaveText('Right');
    moved = await collect(page, (list) => of(list, 'div.resp').length === 2);
    await motionEnd(page);
    moved.push(...(await takeMotions(page)));
    expect([...of(moved, 'div.abar'), ...of(moved, 'li.opt'), ...of(moved, FLOWER)]).toEqual([]);
    await expect(flower(page)).toBeVisible();
  });

  test('the small flower of a right matching result turns in', async ({ page }) => {
    await watchMotion(page);
    await openLesson(page);
    await goToStep(page, 5);
    await matchPairs(page);
    await motionEnd(page);
    await takeMotions(page);

    await press(page, 'Check');
    await expect(resultHeading(page)).toHaveText('3 of 3 pairs right on the first try');
    await expect(resultHeading(page)).toBeFocused();
    const moved = await collect(page, (list) => has('svg.icon')(list) && has(FLOWER)(list));
    // The same 2 motions as for "Right": the check mark grows, and the flower turns in.
    expect(of(moved, 'svg.icon')).toEqual([
      expect.objectContaining({ name: 'from', from: 'scale(0.3)', easing: EASE.pop }),
    ]);
    expect(of(moved, FLOWER)).toEqual([expect.objectContaining(FLOWER_IN)]);
    expect(Math.max(...moved.map((motion) => motion.end))).toBeLessThanOrEqual(800);
    expectRules(moved);

    await motionEnd(page);
    await expect(flower(page)).toBeInViewport({ ratio: 1 });
    await press(page, 'Continue');
    await expectStep(page, 6, /Type the word/);
  });

  test('on a short screen, the result bar does not come up, and the result is in view', async ({
    page,
  }) => {
    // The result bar is too high for this screen, so the bars stop to stay in view
    // (layout/pinned.ts). The bar is then the last part of the page, in its place at once.
    await page.setViewportSize({ width: 360, height: 520 });
    await openLesson(page);
    await goToStep(page, 3);
    await radio(page, 'mother').check();
    await expect(page.locator('main.lesson')).toHaveAttribute('data-pinned', 'true');
    await press(page, 'Check');
    await expect(resultHeading(page)).toBeFocused();
    await expect(page.locator('main.lesson')).toHaveAttribute('data-pinned', 'false');
    await expect(page.locator('.abar')).toHaveCSS('animation-name', 'none');
    await motionEnd(page);
    await expect(resultHeading(page)).toBeInViewport({ ratio: 1 });
    await expect(button(page, 'Continue')).toBeInViewport({ ratio: 1 });
  });

  test('"Not quite" comes up in the same way, and nothing shakes or springs', async ({ page }) => {
    await watchMotion(page);
    await openLesson(page);
    await goToStep(page, 3);
    await radio(page, 'older brother').check();
    await motionEnd(page);
    await takeMotions(page);

    await press(page, 'Check');
    await expect(resultHeading(page)).toHaveText('Not quite');
    await expect(resultHeading(page)).toBeFocused();
    const moved = await collect(page, (list) => has('svg.icon')(list) && has('li.opt.ok')(list));
    expect(of(moved, 'div.abar')[0]).toMatchObject({
      from: BAR_START,
      fromOpacity: '1',
      duration: MORE_MS.result,
      easing: EASE.enter,
      focus: 'h2: Not quite',
    });
    // The cross only fades in.
    expect(of(moved, 'svg.icon')).toHaveLength(1);
    expect(of(moved, 'svg.icon')[0]).toMatchObject({
      name: 'fade',
      props: 'opacity',
      duration: MORE_MS.result,
      easing: EASE.fade,
    });
    // "Not quite" has no flower.
    await expect(page.locator(FLOWER)).toHaveCount(0);
    expect(of(moved, FLOWER)).toEqual([]);
    // The wrong choice does not move. The right choice gets larger one time, as for "Right".
    expect(of(moved, 'li.opt.bad')).toEqual([]);
    expect(moved.filter((motion) => motion.iterations !== 1)).toEqual([]);
    expectRules(moved);
  });

  test('the main button works by the keyboard while the result bar comes up', async ({ page }) => {
    await watchMotion(page, { hold: true });
    await openLesson(page);
    await goToStep(page, 3);
    await radio(page, 'mother').check();
    await press(page, 'Check');
    await expect(resultHeading(page)).toBeFocused();
    await collect(page, has('div.abar'));
    // The bar is at the start of its motion, below the bottom edge. The focus did not scroll the
    // page to it, and the page has no scroll bar across.
    expect(
      await page.evaluate(() => {
        const root = document.documentElement;
        return [window.scrollY, root.scrollWidth <= root.clientWidth];
      }),
    ).toEqual([0, true]);
    const bar = (await page.locator('.abar').boundingBox())!;
    expect(bar.y).toBeGreaterThan(page.viewportSize()!.height - 30);
    // The guard against a double press of the main button.
    await page.waitForTimeout(PAUSE_MS);
    await page.keyboard.press('Tab');
    await expect(button(page, 'Back')).toBeFocused();
    await page.keyboard.press('Tab');
    await expect(button(page, 'Continue')).toBeFocused();
    await page.keyboard.press('Enter');
    await expectStep(page, 4, 'Listen, then choose the word');
  });

  test('a pressed button gets smaller, and a press at its edge counts', async ({ page }) => {
    await openLesson(page);
    const start = button(page, 'Start lesson');
    await expect(start).toHaveCSS('transition-duration', `${MS.press / 1000}s`);
    await motionEnd(page);
    const box = (await start.boundingBox())!;
    // 2 px from the left edge: the pressed button is 6% smaller, so its edge moves away.
    await page.mouse.move(box.x + 2, box.y + box.height / 2);
    await page.mouse.down();
    await expect(start).toHaveCSS('transform', PRESSED);
    await page.mouse.up();
    await expectStep(page, 1, 'New words');

    // A helper switch: its size, and the check mark that grows from 50%.
    await watchMotion(page);
    await page.reload();
    await expect(start).toBeVisible();
    await motionEnd(page);
    await takeMotions(page);
    const english = page.getByRole('button', { name: 'English' });
    const chip = (await english.boundingBox())!;
    await page.mouse.move(chip.x + chip.width / 2, chip.y + chip.height / 2);
    await page.mouse.down();
    await expect(english).toHaveCSS('transform', PRESSED);
    await page.mouse.up();
    await expect(english).toHaveAttribute('aria-pressed', 'false');
    // Off: the cross shows at once.
    await motionEnd(page);
    expect(of(await takeMotions(page), 'svg.icon')).toEqual([]);
    await english.click();
    await expect(english).toHaveAttribute('aria-pressed', 'true');
    const moved = await collect(page, has('svg.icon'));
    expect(of(moved, 'svg.icon')[0]).toMatchObject({
      name: 'from',
      from: 'scale(0.5)',
      duration: MS.quick,
      easing: EASE.pop,
    });
  });

  test('a helper switch of the path gets smaller, and a press at its edge counts', async ({
    page,
  }) => {
    await openHome(page);
    await motionEnd(page);
    const chip = page.getByRole('button', { name: 'Romanization' });
    await expect(chip).toHaveCSS('transition-duration', `${MS.press / 1000}s`);
    const before = await chip.getAttribute('aria-pressed');
    const box = (await chip.boundingBox())!;
    // 2 px from the left edge: the pressed switch is 6% smaller, so its edge moves away.
    await page.mouse.move(box.x + 2, box.y + box.height / 2);
    await page.mouse.down();
    await expect(chip).toHaveCSS('transform', PRESSED);
    await page.mouse.up();
    await expect(chip).toHaveAttribute('aria-pressed', before === 'true' ? 'false' : 'true');
  });

  for (const [device, viewport, from] of [
    ['a phone', PHONE, 'translateY(100%)'],
    ['desktop', DESKTOP, 'translateX(100%)'],
  ] as const) {
    test(`on ${device}, the sheet comes in from its edge and the scrim fades in`, async ({
      page,
    }) => {
      await page.setViewportSize(viewport);
      await watchMotion(page);
      await openHome(page);
      await motionEnd(page);
      await takeMotions(page);

      await entry(page).click();
      const title = sheet(page).getByRole('heading', { name: 'Report a problem' });
      await expect(title).toBeFocused();
      const moved = await collect(
        page,
        (list) =>
          has('dialog.sheet')(list) && list.some((motion) => motion.on.endsWith('::backdrop')),
      );
      const panel = moved.find((motion) => /^dialog\.sheet[^:]*$/.test(motion.on));
      expect(panel).toMatchObject({
        name: 'from',
        from,
        fromOpacity: '1',
        duration: MORE_MS.sheet,
        easing: EASE.enter,
        focus: 'h2: Report a problem',
      });
      expect(moved.find((motion) => motion.on.endsWith('::backdrop'))).toMatchObject({
        name: 'fade',
        props: 'opacity',
        duration: MORE_MS.sheet,
        easing: EASE.fade,
      });
      expectRules(moved);

      // To close has no motion: the sheet is gone, and the focus is back, at once.
      await sheet(page).getByRole('button', { name: 'Close' }).click();
      await expect(sheet(page)).toHaveCount(0);
      await expect(entry(page)).toBeFocused();
    });
  }

  test('the return to the path: it comes in from 104%, then the marks of the new progress show', async ({
    page,
  }) => {
    await watchMotion(page);
    await openHome(page);
    await link(page, 'Open lesson 1').click();
    await finishCourseLesson(page);
    await expect(h1(page)).toHaveText('Learn');
    await expect(h1(page)).toBeFocused();
    await expect(page.locator('html')).toHaveAttribute('data-return', 'done');
    const fresh = page.locator('.ptile[data-fresh]');
    await expect(fresh).toHaveCount(1);
    await expect(fresh).toHaveClass(/\bdone\b/);

    const moved = await collect(
      page,
      (list) => has('a.ptile.next')(list) && has('span.ptile-mark')(list),
    );
    const path = of(moved, 'div.home').at(-1);
    // The path reads its data before it gives the focus to its title: no motion holds that back.
    expect(path).toMatchObject({
      name: 'from',
      from: 'scale(1.04)',
      fromOpacity: '0',
      duration: MS.open,
      easing: EASE.enter,
    });
    // The mark of the place does not grow: the place did not change.
    expect(of(moved, 'a.place').at(-1)).toMatchObject({ from: 'none', fromOpacity: '1' });
    // Only the tile of the lesson gets its "done" mark.
    expect(of(moved, 'span.ptile-mark')).toHaveLength(1);
    expect(of(moved, 'span.ptile-mark')[0]).toMatchObject({
      from: 'scale(0)',
      duration: MORE_MS.pop,
      easing: EASE.pop,
    });
    expect(of(moved, 'span.uhead-fill')[0]).toMatchObject({
      from: 'translateX(-100%)',
      fromOpacity: '1',
      duration: MORE_MS.grow,
      easing: EASE.enter,
    });
    expect(of(moved, 'a.ptile.next')).toHaveLength(1);
    expect(of(moved, 'a.ptile.next')[0]).toMatchObject({
      name: 'pulse',
      mid: 'scale(1.04)',
      duration: MORE_MS.pop,
      iterations: 1,
    });
    // The marks take 1.1 s or less.
    const marks = moved.filter((motion) => /ptile|uhead/.test(motion.on));
    expect(Math.max(...marks.map((motion) => motion.end))).toBeLessThanOrEqual(1100);

    // The next key ends the marks, and no motion starts again.
    await motionEnd(page);
    await takeMotions(page);
    await page.keyboard.press('Shift');
    await expect(page.locator('html')).not.toHaveAttribute('data-return');
    await expect(fresh).toHaveCount(0);
    await page.evaluate(() => new Promise((done) => requestAnimationFrame(() => setTimeout(done))));
    expect(await takeMotions(page)).toEqual([]);
  });

  test('a lesson that the learner leaves before its end shows no marks of progress', async ({
    page,
  }) => {
    await watchMotion(page);
    await openHome(page);
    await link(page, 'Open lesson 1').click();
    await expect(button(page, 'Start lesson')).toBeVisible();
    await motionEnd(page);
    await takeMotions(page);
    await press(page, 'Back');
    await expect(h1(page)).toHaveText('Learn');
    await expect(page.locator('html')).toHaveAttribute('data-return', 'left');
    await settleHome(page);
    const moved = await collect(page, has('div.home'));
    await motionEnd(page);
    moved.push(...(await takeMotions(page)));
    expect(of(moved, 'div.home').at(-1)).toMatchObject({ from: 'scale(1.04)' });
    expect(moved.filter((motion) => /ptile|uhead/.test(motion.on))).toEqual([]);
  });

  test('the return to Script shows one motion: the page comes in from 104%, and `main` does not move', async ({
    page,
  }) => {
    await watchMotion(page);
    await openHome(page);
    await place(page, 'Script').click();
    await expect(h1(page)).toHaveText('Script');
    await link(page, 'Open script lesson').click();
    await expect(button(page, 'Start lesson')).toBeVisible();
    await motionEnd(page);
    await takeMotions(page);
    // The return takes long enough for a look at the page while it comes in.
    await page.addStyleTag({ content: ':root { --c-motion-open: 60s; }' });
    await press(page, 'Back');
    await expect(h1(page)).toHaveText('Script');
    await expect(page.locator('html')).toHaveAttribute('data-return', 'left');

    const moved = await collect(page, (list) => has('div.home')(list) && has('main')(list));
    // The motion of a change of place is there, but its start state is the state of the part.
    expect(of(moved, 'main')).toHaveLength(1);
    expect(of(moved, 'main')[0]).toMatchObject({ from: 'none', fromOpacity: '1' });
    expect(of(moved, 'a.place').at(-1)).toMatchObject({ from: 'none', fromOpacity: '1' });
    expect(of(moved, 'div.home')).toHaveLength(1);
    expect(of(moved, 'div.home')[0]).toMatchObject({
      from: 'scale(1.04)',
      fromOpacity: '0',
      easing: EASE.enter,
    });
    // The page shows the motion: it is larger than at rest, and not opaque yet.
    const [scale, opacity] = await page
      .locator('main > .contents > :first-child')
      .evaluate((part) => {
        const style = getComputedStyle(part);
        return [new DOMMatrix(style.transform).a, Number(style.opacity)];
      });
    expect(scale).toBeGreaterThan(1);
    expect(scale).toBeLessThanOrEqual(1.04);
    expect(opacity).toBeLessThan(1);
    expect(await page.locator('main').evaluate((part) => getComputedStyle(part).transform)).toBe(
      'none',
    );

    // A press while the page comes in changes no value of the motion: the mark stays to its end.
    // At the right edge of the page, where no control is.
    const { width, height } = page.viewportSize()!;
    await page.mouse.move(width - 40, height / 2);
    await page.mouse.down();
    await page.mouse.up();
    await expect(page.locator('html')).toHaveAttribute('data-return', 'left');
    await release(page);
    await expect(page.locator('html')).not.toHaveAttribute('data-return');
    // Without the mark, the motion of a change of place has its values again. It does not start.
    await page.evaluate(() => new Promise((done) => requestAnimationFrame(() => setTimeout(done))));
    expect(
      await page.evaluate(() => document.getAnimations().map((motion) => motion.playState)),
    ).not.toContain('running');
    await expect(page.locator('main')).toHaveCSS('opacity', '1');
    await expect(page.locator('main')).toHaveCSS('transform', AT_REST);
  });

  for (const colorScheme of ['light', 'dark'] as const) {
    test(`axe finds no violations after a motion, ${colorScheme} theme`, async ({ page }) => {
      test.setTimeout(120_000);
      await page.emulateMedia({ colorScheme, reducedMotion: 'no-preference' });
      await openHome(page);
      await scan(page, 'Learn');
      await place(page, 'You').click();
      await expect(h1(page)).toHaveText('You');
      await scan(page, 'You');
      await entry(page).click();
      await expect(sheet(page)).toBeVisible();
      await scan(page, 'the sheet');

      await openLesson(page);
      await expect(button(page, 'Start lesson')).toBeVisible();
      await scan(page, 'lesson start');
      await goToStep(page, 3);
      await scan(page, 'step');
      await radio(page, 'mother').check();
      await press(page, 'Check');
      await expect(resultHeading(page)).toHaveText('Right');
      await scan(page, 'result');
    });
  }
});
