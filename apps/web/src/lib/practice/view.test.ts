// Which element shows: the table of docs/specs/practice-days.md, section 3, and rows 30, 71 and 77
// to 79 of section 10.
import { describe, expect, it } from 'vitest';
import { learnerSettings } from '../events/learner-settings';
import type { LearnerSettings } from '../events/types';
import { answers, jan, lesson, NOW, setting, UTC } from '../../test/practice-fixtures';
import { practiceCounts, type PracticeCounts } from './counts';
import { practiceView } from './view';

const DEFAULTS: LearnerSettings = { dailyGoal: 0, showDayCount: true, dayNoteSeen: false };
const streak = { count: 5, start: 20826 };
const counts = (over: Partial<PracticeCounts> = {}): PracticeCounts => ({
  days: 12,
  streak,
  answersToday: 0,
  ...over,
});
const NOTHING = {
  days: null,
  streak: null,
  goal: null,
  goalReached: false,
  card: false,
  note: false,
};

describe('practiceView', () => {
  it('row 71: with no setting.changed event, the goal is Off and the day count shows', () => {
    // A new learner.
    expect(learnerSettings([])).toEqual(DEFAULTS);
    expect(practiceView(practiceCounts([], NOW, UTC), learnerSettings([]))).toEqual(NOTHING);
    // An existing learner, with 20 answers today.
    const events = [lesson(jan(9)), ...answers(20, jan(10)), lesson(jan(10, 13))];
    expect(learnerSettings(events)).toEqual(DEFAULTS);
    const view = practiceView(practiceCounts(events, NOW, UTC), learnerSettings(events));
    expect(view).toMatchObject({ days: 2, streak: { count: 2 }, goal: null, goalReached: false });
  });

  it('row 77: 14 answers with a goal of 20 show the chip and no goal line', () => {
    const view = practiceView(counts({ answersToday: 14 }), { ...DEFAULTS, dailyGoal: 20 });
    expect(view.goal).toEqual({ answers: 14, of: 20 });
    expect(view.goalReached).toBe(false);
  });

  it('row 78: 22 answers with a goal of 20 show 22 of 20 and the goal line', () => {
    const view = practiceView(counts({ answersToday: 22 }), { ...DEFAULTS, dailyGoal: 20 });
    expect(view.goal).toEqual({ answers: 22, of: 20 });
    expect(view.goalReached).toBe(true);
  });

  it('the goal line shows at exactly the goal', () => {
    const settings: LearnerSettings = { ...DEFAULTS, dailyGoal: 10 };
    expect(practiceView(counts({ answersToday: 9 }), settings).goalReached).toBe(false);
    expect(practiceView(counts({ answersToday: 10 }), settings).goalReached).toBe(true);
  });

  it('row 79: 0 answers with a goal of 20 show no goal chip and no goal line', () => {
    const view = practiceView(counts({ answersToday: 0 }), { ...DEFAULTS, dailyGoal: 20 });
    expect(view.goal).toBeNull();
    expect(view.goalReached).toBe(false);
    // The day row of the card still shows.
    expect(view.card).toBe(true);
  });

  it('row 30: the day after practice, the goal chip does not show', () => {
    const events = [
      ...answers(14, jan(9, 20)),
      lesson(jan(9, 21)),
      setting(jan(9), { dailyGoal: 20 }),
    ];
    const settings = learnerSettings(events);
    const evening = practiceView(practiceCounts(events, jan(9, 23, 59), UTC), settings);
    expect(evening).toMatchObject({ days: 1, goal: { answers: 14, of: 20 } });
    const morning = practiceView(practiceCounts(events, jan(10, 0, 1), UTC), settings);
    expect(morning).toMatchObject({ days: 1, streak: { count: 1 }, goal: null });
  });

  it('shows the days alone when the streak ended', () => {
    const view = practiceView(counts({ streak: null }), DEFAULTS);
    expect(view).toMatchObject({ days: 12, streak: null, card: true });
  });

  it('with "Show the day count" off, hides the days and the streak, and the goal stays', () => {
    const settings: LearnerSettings = { ...DEFAULTS, showDayCount: false, dailyGoal: 10 };
    expect(practiceView(counts({ answersToday: 14 }), settings)).toEqual({
      ...NOTHING,
      goal: { answers: 14, of: 10 },
      goalReached: true,
      card: true,
    });
    expect(practiceView(counts(), settings)).toEqual(NOTHING);
  });

  it('shows no day count with 0 practice days', () => {
    expect(practiceView(counts({ days: 0, streak: null }), DEFAULTS)).toEqual(NOTHING);
  });

  it('shows nothing while the counts are not ready, with each setting', () => {
    expect(practiceView(null, DEFAULTS)).toEqual(NOTHING);
    expect(practiceView(null, { dailyGoal: 30, showDayCount: true, dayNoteSeen: false })).toEqual(
      NOTHING,
    );
  });

  it('the note is due only with the day count in view, not seen and not rejected', () => {
    expect(practiceView(counts(), DEFAULTS).note).toBe(true);
    expect(practiceView(counts(), { ...DEFAULTS, dayNoteSeen: true }).note).toBe(false);
    expect(practiceView(counts(), DEFAULTS, true).note).toBe(false);
    expect(practiceView(counts(), { ...DEFAULTS, showDayCount: false }).note).toBe(false);
    expect(practiceView(counts({ days: 0, streak: null }), DEFAULTS).note).toBe(false);
  });
});
