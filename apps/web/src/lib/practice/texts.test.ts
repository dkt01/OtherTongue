// The words of the counts and the texts of the group "Motivation" of Settings are the texts of the
// design standard (docs/design-standard/words.md, "Texts of the day counts and the daily goal").
// The test reads the table of the standard, so a text that changes in one place only fails here.
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import { goalText } from './bar-text';
import {
  ANSWERS_TODAY,
  answersToday,
  DAILY_GOAL,
  DAILY_GOAL_HINT,
  dayCountText,
  daysPracticed,
  daysText,
  GOAL_CHOICES,
  IN_A_ROW,
  MOTIVATION,
  PRACTICED,
  reachedGoal,
  SHOW_DAY_COUNT,
  SHOW_DAY_COUNT_HINT,
} from './texts';

const here = dirname(fileURLToPath(import.meta.url));
const repo = join(here, '..', '..', '..', '..', '..');
const words = readFileSync(join(repo, 'docs/design-standard/words.md'), 'utf8');

/**
 * A cell of the row of the table that has `where` in its first cell. Cell 1 is "Text", and cell 2
 * is "With a count of 1".
 */
function standard(where: string, cell: 1 | 2 = 1): string {
  const rows = words.split(/\r?\n/).filter((line) => line.startsWith(`| ${where} |`));
  expect(rows, where).toHaveLength(1);
  const cells = rows[0]!.split(' | ');
  return cells[cell]!.replace(/\s*\|$/, '').trim();
}

/** The markup of a component: its source with no script, no style and no comment. */
function markup(file: string): string {
  return readFileSync(join(here, file), 'utf8')
    .replace(/<script[\s\S]*?<\/script>/g, '')
    .replace(/<style[\s\S]*?<\/style>/g, '')
    .replace(/<!--[\s\S]*?-->/g, '');
}

/**
 * The 2 parts of a markup. `code` is the text in each `{...}`. `fixed` is all the other text: the
 * tags, their attributes and the text in view. It has no class name.
 */
function parts(view: string): { fixed: string; code: string } {
  let fixed = '';
  let code = '';
  let depth = 0;
  for (const char of view) {
    if (char === '}') depth -= 1;
    if (depth > 0) code += char;
    else if (char === '{' || char === '}') {
      fixed += ' ';
      code += ' ';
    } else fixed += char;
    if (char === '{') depth += 1;
  }
  expect(depth, 'the braces of the markup').toBe(0);
  return { fixed: fixed.replace(/\bclass="[^"]*"|\bclass:[\w-]+/g, ' '), code };
}

/** The word "day" or "days". A name such as `view.days` or `daysText` is not this word. */
const DAY = /(?<![\w.])days?(?![\w(])/i;

/**
 * The copies of "day" or "days" in a markup. A copy is in a line of the fixed text, or in a string
 * of the code.
 */
function dayCopies(view: string): string[] {
  const { fixed, code } = parts(view);
  const strings = code.match(/'[^']*'|"[^"]*"|`[^`]*`/g) ?? [];
  return [...fixed.split(/\r?\n/), ...strings]
    .filter((part) => DAY.test(part))
    .map((part) => part.trim());
}

describe('the words of the counts', () => {
  it('has the singular of "days" for a count of 1', () => {
    expect(daysText(1)).toBe('1 day');
    expect(daysText(2)).toBe('2 days');
    expect(daysText(143)).toBe('143 days');
  });

  it('builds each text of a count from the same words', () => {
    expect(daysPracticed(12)).toBe(`${daysText(12)} ${PRACTICED}`);
    expect(daysPracticed(1)).toBe(`${daysText(1)} ${PRACTICED}`);
    expect(dayCountText(12, 5)).toBe(`${daysText(12)} ${PRACTICED}, 5 ${IN_A_ROW}`);
    expect(dayCountText(12, null)).toBe(daysPracticed(12));
    expect(answersToday(22)).toBe(`22 ${ANSWERS_TODAY}.`);
  });

  it('has the texts of the standard for the chips and the "Today" card', () => {
    expect(standard('Day chip: the days practiced')).toBe(`"${daysText(12)} ${PRACTICED}"`);
    expect(standard('Day chip: the streak')).toBe(`"5 ${IN_A_ROW}"`);
    expect(standard('Day chip: the text for a screen reader')).toBe(
      `"${dayCountText(12, 5)}". Before the next practice: "${dayCountText(12, null)}"`,
    );
    expect(standard('Goal chip: in view, and the text for a screen reader')).toBe(
      `"${goalText(14, 20)} ${ANSWERS_TODAY}"`,
    );
    expect(standard('"Today" card: the goal row')).toBe(
      `"${goalText(14, 20)}", then "${ANSWERS_TODAY}"`,
    );
    expect(standard('"Today" card: the day row')).toBe(
      `"${daysText(12)}", then "${PRACTICED}", then "5 ${IN_A_ROW}"`,
    );
  });

  it('has the texts of the standard for an end', () => {
    expect(standard('An end: the goal line')).toBe(
      `"${answersToday(22)} ${reachedGoal(20)}" The first sentence is bold`,
    );
    expect(standard('An end: the day line')).toBe(
      `"${daysPracticed(12)} · 5 ${IN_A_ROW}". The first fact is bold`,
    );
    expect(standard('An end: the status region')).toBe(`"${dayCountText(12, 5)}"`);
  });

  it('has the texts of the standard for a count of 1', () => {
    expect(standard('Day chip: the days practiced', 2)).toBe(`"${daysText(1)} ${PRACTICED}"`);
    expect(standard('Day chip: the streak', 2)).toBe(`"1 ${IN_A_ROW}"`);
    expect(standard('Day chip: the text for a screen reader', 2)).toBe(`"${dayCountText(1, 1)}"`);
    expect(standard('"Today" card: the day row', 2)).toBe(
      `"${daysText(1)}", then "${PRACTICED}", then "1 ${IN_A_ROW}"`,
    );
    expect(standard('An end: the day line', 2)).toBe(`"${daysPracticed(1)} · 1 ${IN_A_ROW}"`);
    expect(standard('An end: the status region', 2)).toBe(`"${dayCountText(1, 1)}"`);
  });

  // The top bar, the "Today" card and an end have one source for the words (bead cdta.74.18).
  // An end uses `daysPracticed`. It has `daysText` and `PRACTICED`.
  it.each([
    ['TopChips.svelte', '{daysText('],
    ['TodayCard.svelte', '{daysText('],
    ['../player/Gains.svelte', '{daysPracticed('],
  ])('%s takes the words from this module, and has no copy of a word', (file, days) => {
    const view = markup(file);
    expect(view).toContain(days);
    expect(view).toContain('{IN_A_ROW}');
    for (const word of [PRACTICED, IN_A_ROW, ANSWERS_TODAY]) {
      expect(view, word).not.toContain(word);
    }
    expect(dayCopies(view)).toEqual([]);
  });

  it('finds each copy of "day" or "days" in a markup', () => {
    // No copy: a class name, and the names of the code.
    expect(dayCopies('<b class="stat day" class:day={on}>{daysText(view.days)}</b>')).toEqual([]);
    expect(dayCopies('{#if view.days !== null}<i>{daysPracticed(practice.days)}</i>{/if}')).toEqual(
      [],
    );
    // A copy in the text in view, or in an attribute.
    expect(dayCopies('<b>{view.days} days</b>')).toEqual(['<b>   days</b>']);
    expect(dayCopies('<b>1 day</b>')).toEqual(['<b>1 day</b>']);
    expect(dayCopies('<b aria-label="12 days">12</b>')).toEqual(['<b aria-label="12 days">12</b>']);
    // A copy in a string of the code.
    expect(dayCopies("<b>{n} {n === 1 ? 'day' : 'days'}</b>")).toEqual(["'day'", "'days'"]);
    expect(dayCopies('<b>{`${n} days`}</b>')).toEqual(['`${n} days`']);
  });
});

const HINTS = [DAILY_GOAL_HINT, SHOW_DAY_COUNT_HINT];

/** The sentences of a hint. Each one ends with a full stop. */
const sentences = (hint: string) => hint.match(/[^.]+\./g)!.map((sentence) => sentence.trim());

describe('the texts of the group "Motivation"', () => {
  it('has the names of the standard', () => {
    expect(standard('Settings: the name of the group')).toBe(`"${MOTIVATION}"`);
    expect(standard('Settings: the name of the second control')).toBe(`"${SHOW_DAY_COUNT}"`);
  });

  it('has the daily goal with its 4 choices, and Off is the first one', () => {
    const labels = GOAL_CHOICES.map(([, label]) => `"${label}"`).join(', ');
    expect(standard('Settings: the name of the first control, and its 4 choices')).toBe(
      `"${DAILY_GOAL}". ${labels}`,
    );
    expect(GOAL_CHOICES.map(([goal]) => goal)).toEqual([0, 10, 20, 30]);
    expect(GOAL_CHOICES[0]).toEqual([0, 'Off']);
  });

  it('has each hint with the words of the standard', () => {
    expect(standard('Settings: the hint of "Daily goal"')).toBe(`"${DAILY_GOAL_HINT}"`);
    expect(standard('Settings: the hint of "Show the day count"')).toBe(`"${SHOW_DAY_COUNT_HINT}"`);
  });

  // docs/design-standard/patterns/motivation.md, "Stage 2", rule 3.
  it('obeys the limits of the hints', () => {
    expect(DAILY_GOAL_HINT).toContain('Nothing happens when you miss the goal.');
    expect(SHOW_DAY_COUNT_HINT).toContain('The app sends no reminders.');
    for (const hint of HINTS) {
      // The 2 values sync.
      expect(hint.endsWith(' Saved with your progress.')).toBe(true);
      expect(hint).not.toMatch(/on this device/i);
      // A hint has 4 sentences, and no sentence has more than 25 words.
      expect(sentences(hint)).toHaveLength(4);
      for (const sentence of sentences(hint)) {
        expect(sentence.split(/\s+/).length, sentence).toBeLessThanOrEqual(25);
      }
    }
    // No text about what occurs after a day with no practice.
    expect(SHOW_DAY_COUNT_HINT).not.toMatch(/does not go down|starts again|start again/i);
  });

  // docs/design-standard/words.md, rule 7 of these texts.
  it('has no word about a loss', () => {
    const loss = /\b(streak|lost|lose|missed|broke|broken|ended|left|keep it|hurry|expire)\b/i;
    for (const text of [MOTIVATION, DAILY_GOAL, SHOW_DAY_COUNT, ...HINTS]) {
      expect(text).not.toMatch(loss);
    }
  });

  it('names each of the 3 places in each hint', () => {
    for (const hint of HINTS) {
      expect(hint).toContain('at the top');
      expect(hint).toContain('on the “Today” card on desktop');
      expect(hint).toMatch(/(at the end of|after) a lesson or a short review/);
    }
  });
});
