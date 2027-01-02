// What NVDA says on the places Learn and Script, in the wide layout: the next-lesson card, a press
// on a word tile, the focus after a lesson, and the "Today" card of Learn
// (docs/screen-reader-checklist.md, section 5, "Next-lesson card, word tile and focus after a
// lesson", and 'The "Today" card on desktop', steps J1 and J2). The course is the test course of
// src/test/course-fixtures.ts. The phone layout is a manual TalkBack check.
//
// Each action that moves the focus must make NVDA say the new item by itself. So the test reads the
// speech of that action. It does not ask NVDA for the focus.
import { nvdaTest as test } from '@guidepup/playwright';
import { expect, type Page } from '@playwright/test';
import { openHome, toLessonEnd } from '../../e2e/lib/course.ts';
import { ports } from '../../e2e/lib/ports.ts';
import { signedIn } from '../../e2e/lib/signed-in.ts';
import { logNvda, openWithNvda } from './open.ts';

test.use({
  storageState: signedIn(`http://localhost:${ports.app}`),
  // What NVDA says for each step, and not only the first.
  nvdaStartOptions: { capture: true },
});

// The log of the run shows what NVDA said, also after a pass.
test.afterEach(async ({ nvda }, testInfo) => {
  if (testInfo.status !== testInfo.expectedStatus) await logNvda(nvda);
  else console.log(await nvda.spokenPhraseLog());
});

type Options = { captureOptions: { initialTimeout: number } };

/** The part of the `nvda` fixture that the helpers need. */
interface Reader<Command> {
  perform(command: Command, options: Options): Promise<void>;
  act(options: Options): Promise<void>;
  lastSpokenPhrase(): Promise<string>;
}

/** A key can take more than 1 s to speak on a CI runner (culture.sr.ts). */
const SPEECH_WAIT: Options = { captureOptions: { initialTimeout: 5_000 } };

/** Presses a browse mode key until NVDA says `pattern`, and gives those words. */
async function moveTo<Command>(
  nvda: Reader<Command>,
  command: Command,
  pattern: RegExp,
  most = 15,
): Promise<string> {
  const said: string[] = [];
  for (let at = 0; at < most; at++) {
    await nvda.perform(command, SPEECH_WAIT);
    const phrase = await nvda.lastSpokenPhrase();
    if (pattern.test(phrase)) return phrase;
    said.push(phrase);
  }
  throw new Error(`NVDA did not say ${pattern} in ${most} keys. It said:\n${said.join('\n')}`);
}

/** Reads down line by line, up to the line with `last`. Gives all the lines. */
async function readTo<Command>(
  nvda: Reader<Command>,
  down: Command,
  last: RegExp,
  most = 20,
): Promise<string> {
  const lines: string[] = [];
  for (let at = 0; at < most; at++) {
    await nvda.perform(down, SPEECH_WAIT);
    lines.push(await nvda.lastSpokenPhrase());
    if (last.test(lines.at(-1)!)) return lines.join('\n');
  }
  throw new Error(`NVDA did not read ${last} in ${most} lines. It read:\n${lines.join('\n')}`);
}

/** Enter on the item of the browse mode cursor, and all that NVDA says by itself after it. */
async function activate<Command>(nvda: Reader<Command>): Promise<string> {
  await nvda.act(SPEECH_WAIT);
  return nvda.lastSpokenPhrase();
}

/** A heading as NVDA says it: its text, its role and its level, in either order. */
const heading = (text: string, level: 1 | 2) =>
  new RegExp(
    `${text}[\\s\\S]{0,40}heading[\\s\\S]{0,10}level ${level}|heading[\\s\\S]{0,10}level ${level}[\\s\\S]{0,40}${text}`,
    'i',
  );

const title = (page: Page, level: 1 | 2, name: string) =>
  page.getByRole('heading', { level, name, exact: true });

interface Place {
  name: 'Learn' | 'Script';
  path: string;
  /** The small line of the next-lesson card. CSS makes it uppercase. */
  lead: RegExp;
  /** The word of the card and its helper lines, in their order. */
  word: RegExp;
  lessonTitle: string;
  open: string;
  /** A tile that is not the next lesson: its words in their order. */
  tile: RegExp;
  tileTitle: string;
  /** The number of that lesson in its unit. */
  tileNumber: number;
  /** The unit of that tile, if it is closed at the start. */
  closedUnit?: RegExp;
}

const PLACES: Place[] = [
  {
    name: 'Learn',
    path: '/',
    lead: /start here[\s\S]*unit 1[\s\S]*lesson 1[\s\S]*speech/i,
    word: /అమ్మ[\s\S]*amma[\s\S]*mother/,
    lessonTitle: 'Mother',
    open: 'Open lesson 1',
    tile: /అక్క[\s\S]*akka[\s\S]*older sister[\s\S]*3\.? Older sister[\s\S]*Speech[\s\S]*Not started[\s\S]*Draft/,
    tileTitle: 'Older sister',
    tileNumber: 3,
  },
  {
    name: 'Script',
    path: '/script',
    lead: /next script lesson[\s\S]*unit 1[\s\S]*lesson 2/i,
    word: /అ ఆ[\s\S]*a, aa[\s\S]*short a, long a/,
    lessonTitle: 'First letters',
    open: 'Open script lesson',
    tile: /ఇ[\s\S]*short i[\s\S]*1\.? More letters[\s\S]*Script[\s\S]*Not started/,
    tileTitle: 'More letters',
    tileNumber: 1,
    closedUnit: /^Unit 2 /,
  },
];

for (const place of PLACES) {
  test.describe(place.name, () => {
    test('NVDA reads the next-lesson card', async ({ page, nvda }) => {
      await openHome(page);
      await openWithNvda({ page, nvda }, place.path, place.name);

      await moveTo(nvda, nvda.keyboardCommands.moveToNextHeading, heading(place.name, 1), 2);
      const card = await readTo(nvda, nvda.keyboardCommands.moveToNext, new RegExp(place.open));
      expect(card).toMatch(place.lead);
      expect(card).toMatch(place.word);
      expect(card).toMatch(heading(place.lessonTitle, 2));
      expect(card).toMatch(/Draft lesson, not yet checked by a native speaker/);
      // The last line is the one that readTo stopped on: the link of the card.
      const link = card.split('\n').at(-1)!;
      expect(link).toMatch(new RegExp(place.open));
      expect(link).toMatch(/\blink\b/);
      // The large letter behind the text is a decoration: NVDA does not read it by itself. NVDA can
      // put words before Telugu text ("Telugu (not supported), అ"), so match the letter as an item.
      expect(card).not.toMatch(/(?:^|[\s,.])అ(?=[,.]|$)/m);
    });

    test('NVDA presses a word tile, and the focus moves to the lesson and back', async ({
      page,
      nvda,
    }) => {
      await openHome(page);
      await openWithNvda({ page, nvda }, place.path, place.name);
      if (place.closedUnit) {
        // `click` of Playwright leaves the focus on the unit button. In CI run 53228281175, the
        // Enter of NVDA on the tile then closed the unit. This event does not move the focus.
        const unit = page.getByRole('button', { name: place.closedUnit });
        await unit.dispatchEvent('click');
        await expect(unit).toHaveAttribute('aria-expanded', 'true');
      }

      const tileName = new RegExp(`${place.tileNumber}\\.? ${place.tileTitle}`);
      const tile = await moveTo(nvda, nvda.keyboardCommands.moveToNextLink, tileName);
      expect(tile).toMatch(place.tile);

      const opened = await activate(nvda);
      await expect(title(page, 2, place.tileTitle)).toBeFocused();
      expect(opened).toMatch(heading(place.tileTitle, 2));

      await moveTo(nvda, nvda.keyboardCommands.moveToNextButton, /Back to the path/, 4);
      const back = await activate(nvda);
      await expect(page.getByRole('link', { name: tileName })).toBeFocused();
      expect(back).toMatch(tileName);
      // The tile of the lesson beside the path is the current item.
      expect(back).toMatch(/current/i);
    });

    test('NVDA says the title of the page after a lesson', async ({ page, nvda }) => {
      await openHome(page);
      await openWithNvda({ page, nvda }, place.path, place.name);

      await moveTo(nvda, nvda.keyboardCommands.moveToNextLink, new RegExp(place.open));
      await activate(nvda);
      await expect(page).toHaveURL(/\/lesson\//);
      // The steps of the lesson are not a part of this test: Playwright does them.
      await toLessonEnd(page);

      await moveTo(nvda, nvda.keyboardCommands.moveToNextButton, /Back to the path/, 6);
      const returned = await activate(nvda);
      await expect(title(page, 1, place.name)).toBeFocused();
      expect(returned).toMatch(heading(place.name, 1));
    });
  });
}

test.describe('Today card', () => {
  test.use({ timezoneId: 'UTC' });

  /** 2027-01-10 in UTC. */
  const NOW = Date.UTC(2027, 0, 10, 12);
  const DAY_MS = 86_400_000;

  /**
   * 12 days of practice with 5 in a row, 14 answers today and a goal of 20, on a device that
   * synced before, so that the counts are ready (e2e/practice-days.spec.ts).
   */
  async function practice(page: Page) {
    await page.clock.setFixedTime(NOW);
    await openHome(page);
    await page.evaluate(
      async ({ now, day }) => {
        const log = window.otEventLog!;
        const add = (type: string, payload: object, at: number) =>
          log.appendEvent({ type, payload, occurredAt: new Date(at) } as never);
        await add('onboarding.done', {}, now - 40 * day);
        await add('setting.changed', { dayNoteSeen: true }, now - 40 * day);
        await add('setting.changed', { dailyGoal: 20 }, now - 40 * day);
        // Days ago: 0 to 4 are the 5 days in a row. 18 to 30 are 7 other days. The total is 12.
        for (const ago of [30, 28, 26, 24, 22, 20, 18, 4, 3, 2, 1, 0]) {
          await add('lesson.completed', { lessonId: 'te-lesson-1' }, now - ago * day);
        }
        for (let answer = 0; answer < 14; answer++) {
          await add(
            'srs.reviewed',
            {
              itemRef: 'te-amma',
              quizType: 'recognition',
              promptFacet: 'script',
              answerFacet: 'gloss',
              grade: 'correct',
              lessonId: 'te-lesson-1',
            },
            now + answer * 1000,
          );
        }
        const db = await log.database();
        await db.kv.put({ key: 'lastSuccessAt', value: '2026-12-01T00:00:00.000Z' });
      },
      { now: NOW, day: DAY_MS },
    );
  }

  test('NVDA reads the "Today" card of Learn', async ({ page, nvda }) => {
    await practice(page);
    await openWithNvda({ page, nvda }, '/', 'Learn');
    await expect(page.getByRole('region', { name: 'Today' })).toBeVisible();

    // The region "Today" is a landmark.
    const landmark = await moveTo(nvda, nvda.keyboardCommands.moveToNextLandmark, /Today/, 8);
    const lines = await readTo(nvda, nvda.keyboardCommands.moveToNext, /lessons? done/, 12);
    const card = `${landmark}\n${lines}`;
    expect(card).toMatch(heading('Today', 2));
    // The rows in the order of step J2: the goal, the day count, the last line.
    expect(card).toMatch(
      /14 of 20[\s\S]*answers today[\s\S]*12 days[\s\S]*practiced[\s\S]*5[\s\S]*in a row[\s\S]*1 item in review[\s\S]*1 of 4 lessons done/,
    );
    // The ring, the flower and the middle dot are decorations, and no part is a control. The dot
    // can show as the character or as its NVDA name, "middle dot".
    expect(lines).not.toMatch(/·|\b(dot|graphic|image|link|button)\b/i);
  });
});
