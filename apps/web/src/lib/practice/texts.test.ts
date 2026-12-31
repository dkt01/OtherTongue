// The texts of the group "Motivation" of Settings are the texts of the design standard
// (docs/design-standard/words.md, "Texts of the day counts and the daily goal"). The test reads the
// table of the standard, so a text that changes in one place only fails here.
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import {
  DAILY_GOAL,
  DAILY_GOAL_HINT,
  GOAL_CHOICES,
  MOTIVATION,
  SHOW_DAY_COUNT,
  SHOW_DAY_COUNT_HINT,
} from './texts';

const repo = join(dirname(fileURLToPath(import.meta.url)), '..', '..', '..', '..', '..');
const words = readFileSync(join(repo, 'docs/design-standard/words.md'), 'utf8');

/** The cell "Text" of the row of the table that has `where` in its first cell. */
function standard(where: string): string {
  const rows = words.split(/\r?\n/).filter((line) => line.startsWith(`| ${where} |`));
  expect(rows, where).toHaveLength(1);
  return rows[0]!.split(' | ')[1]!.trim();
}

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
