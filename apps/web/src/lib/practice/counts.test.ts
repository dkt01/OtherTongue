// The case table of docs/specs/practice-days.md, section 10: the rows of the counts and of
// "Welcome back." that name bead 7 with a unit test. Each test names its row. The zone comes from
// the parameter `dayOf`, but rows 23, 24 and 84 use the real `localDay`.
import { afterEach, describe, expect, it, vi } from 'vitest';
import type { UserEvent } from '../events/types';
import {
  answer,
  answers,
  event,
  jan,
  janDay,
  K,
  lesson,
  N,
  NOW,
  setting,
  UTC,
} from '../../test/practice-fixtures';
import { localDay, practiceCounts, welcomeBack } from './counts';

const DAY_MS = 86_400_000;
const count = (events: UserEvent[], now = NOW, dayOf = UTC) => practiceCounts(events, now, dayOf);
const streak = (length: number, start: number) => ({ count: length, start: janDay(start) });

describe('days, streak and answers of today', () => {
  it('row 1: no events give no count', () => {
    expect(count([])).toEqual({ days: 0, streak: null, answersToday: 0 });
  });

  it('row 2: one wrong answer today makes a practice day', () => {
    expect(count([answer(jan(10), 'wrong')])).toEqual({
      days: 1,
      streak: streak(1, 10),
      answersToday: 1,
    });
  });

  it('row 3: 2 lessons on one day are one practice day', () => {
    expect(count([lesson(jan(10, 9)), lesson(jan(10, 12))])).toEqual({
      days: 1,
      streak: streak(1, 10),
      answersToday: 0,
    });
  });

  it('row 4: practice on the 2 days before today is a streak of 2', () => {
    expect(count([lesson(jan(8)), lesson(jan(9))])).toMatchObject({
      days: 2,
      streak: streak(2, 8),
    });
  });

  it('row 5: 1 missed day ends the streak, and the days stay', () => {
    expect(count([lesson(jan(7)), lesson(jan(8))])).toEqual({
      days: 2,
      streak: null,
      answersToday: 0,
    });
  });

  it('row 6: practice after a missed day starts a streak of 1', () => {
    expect(count([lesson(jan(7)), lesson(jan(8)), lesson(jan(10))])).toMatchObject({
      days: 3,
      streak: streak(1, 10),
    });
  });

  it('row 7: no other event type makes a practice day', () => {
    const others = [
      event('lesson.started', jan(10), { lessonId: 'lesson-1' }),
      event('lesson.reset', jan(10), { lessonId: 'lesson-1' }),
      event('onboarding.done', jan(10), {}),
      event('release.seen', jan(10), { version: '0.1.0' }),
      setting(jan(10), { dailyGoal: 20 }),
      event('feature.unlocked', jan(10), { feature: 'dictionary' }),
    ];
    for (const other of others) {
      expect(count([other]), other.type).toEqual({ days: 0, streak: null, answersToday: 0 });
    }
    expect(count(others)).toEqual({ days: 0, streak: null, answersToday: 0 });
  });

  describe('row 8: an event that does not count', () => {
    const none = { days: 0, streak: null, answersToday: 0 };

    it('a rejected event', () => {
      expect(count([answer(jan(10), 'correct', { rejected: 'invalid_payload' })])).toEqual(none);
      expect(count([lesson(jan(10), { rejected: 'invalid_payload' })])).toEqual(none);
    });

    it('a duplicate ID counts one time', () => {
      const one = answer(jan(10));
      expect(count([one, { ...one }, { ...one, serverSeq: 4 }])).toMatchObject({
        days: 1,
        answersToday: 1,
      });
    });

    it('2 copies of one ID on 2 days: the copy that sorts first counts, in each order', () => {
      const early = lesson(jan(8));
      const late = { ...early, occurredAt: new Date(jan(10)).toISOString() };
      const expected = { days: 1, streak: null, answersToday: 0 };
      expect(count([early, late])).toEqual(expected);
      expect(count([late, early])).toEqual(expected);
    });

    it('a bad payload', () => {
      expect(count([event('lesson.completed', jan(10), {})])).toEqual(none);
      expect(count([event('lesson.completed', jan(10), { lessonId: 'L 1' })])).toEqual(none);
      expect(count([event('lesson.completed', jan(10), { lessonId: 'l1', score: 3 })])).toEqual(
        none,
      );
      expect(count([event('srs.reviewed', jan(10), { itemRef: 'item-1' })])).toEqual(none);
      expect(count([answer(jan(10), 'perfect')])).toEqual(none);
    });

    it('a bad time', () => {
      expect(count([lesson(jan(10), { occurredAt: 'yesterday' })])).toEqual(none);
      expect(count([answer(jan(10), 'correct', { occurredAt: '2027-01-10' })])).toEqual(none);
    });

    it('an unknown v', () => {
      expect(count([lesson(jan(10), { v: 2 })])).toEqual(none);
      expect(count([answer(jan(10), 'correct', { v: 3 })])).toEqual(none);
      // v2 needs `variant`.
      expect(count([answer(jan(10), 'correct', { v: 2 })])).toEqual(none);
    });

    it('a letter-name answer (v2) counts', () => {
      const v2 = answer(jan(10));
      v2.v = 2;
      v2.payload = { ...v2.payload, variant: 'non-visual' };
      expect(count([v2])).toMatchObject({ days: 1, answersToday: 1 });
    });
  });

  it('row 9: a lesson that no pack has counts, because the counts read no pack', () => {
    const retired = { lessonId: 'retired-lesson-99' };
    expect(count([event('lesson.completed', jan(10), retired)])).toMatchObject({ days: 1 });
  });

  it('row 10: a lesson reset after practice changes no count', () => {
    const practice = [lesson(jan(9)), answer(jan(10, 9)), lesson(jan(10, 10))];
    const reset = event('lesson.reset', jan(10, 11), { lessonId: 'lesson-1' });
    expect(count([...practice, reset])).toEqual(count(practice));
    expect(count(practice)).toEqual({ days: 2, streak: streak(2, 9), answersToday: 1 });
  });

  it('row 11: a sync adds the day before the streak', () => {
    const had = [lesson(jan(8)), lesson(jan(9)), lesson(jan(10))];
    expect(count(had)).toMatchObject({ days: 3, streak: streak(3, 8) });
    expect(count([...had, lesson(jan(7))])).toMatchObject({ days: 4, streak: streak(4, 7) });
  });

  it('row 12: a sync adds an old day that does not join the streak', () => {
    const had = [lesson(jan(9)), lesson(jan(10))];
    expect(count([...had, lesson(jan(1))])).toMatchObject({ days: 3, streak: streak(2, 9) });
  });

  it('row 13: an answer of today from another device counts today', () => {
    const here = [answer(jan(10, 9))];
    const other = answer(jan(10, 8), 'hint', { deviceId: 'd2', serverSeq: 12 });
    expect(count([...here, other]).answersToday).toBe(2);
  });

  it('row 14: a rejected event takes its day away at the next read', () => {
    const only = lesson(jan(9));
    const today = lesson(jan(10));
    expect(count([only, today])).toMatchObject({ days: 2, streak: streak(2, 9) });
    const rejected = { ...only, rejected: 'invalid_payload' };
    expect(count([rejected, today])).toMatchObject({ days: 1, streak: streak(1, 10) });
  });

  it('row 15: a matching step with 3 pairs gives 3 answers', () => {
    const pairs = ['item-1', 'item-2', 'item-3'].map((itemRef) =>
      event('srs.reviewed', jan(10), {
        itemRef,
        quizType: 'matching',
        promptFacet: 'script',
        answerFacet: 'gloss',
        grade: 'correct',
        lessonId: 'lesson-1',
      }),
    );
    expect(count(pairs).answersToday).toBe(3);
  });

  it('an answer of another day is not an answer of today', () => {
    expect(count([answer(jan(9)), answer(jan(10))]).answersToday).toBe(1);
  });
});

describe('time zone', () => {
  const lessons = (...times: number[]) => times.map((time) => lesson(time));
  const result = (days: number, length: number, start: number) => ({
    days,
    streak: streak(length, start),
  });

  it('row 16: from K to N (west), fewer days', () => {
    const events = lessons(
      jan(4, 14, 30),
      jan(5, 2, 30),
      jan(6, 14, 30),
      jan(7, 2, 30),
      jan(8, 14, 30),
      jan(9, 2, 30),
    );
    const now = jan(9, 3);
    expect(count(events, now, K)).toMatchObject(result(6, 6, 4));
    expect(count(events, now, N)).toMatchObject(result(3, 1, 8));
  });

  it('row 17: from K to N, a streak ends', () => {
    const events = lessons(jan(4, 14, 30), jan(5, 2, 30), jan(6, 14, 30));
    const now = jan(6, 15);
    expect(count(events, now, K)).toMatchObject(result(3, 3, 4));
    expect(count(events, now, N)).toMatchObject(result(2, 1, 6));
  });

  it('row 18: from K to N, 2 streaks join', () => {
    const events = lessons(jan(4, 14, 30), jan(6, 2, 30));
    const now = jan(6, 3);
    expect(count(events, now, K)).toMatchObject(result(2, 1, 6));
    expect(count(events, now, N)).toMatchObject(result(2, 2, 4));
  });

  it('row 19: from N to K (east), more days', () => {
    const events = lessons(jan(4, 14, 30), jan(5, 2, 30));
    const now = jan(5, 3);
    expect(count(events, now, N)).toMatchObject(result(1, 1, 4));
    expect(count(events, now, K)).toMatchObject(result(2, 2, 4));
  });

  it('row 20: from N to K, a streak ends', () => {
    const events = lessons(jan(4, 14, 30), jan(5, 20));
    const now = jan(5, 20, 30);
    expect(count(events, now, N)).toMatchObject(result(2, 2, 4));
    expect(count(events, now, K)).toMatchObject(result(2, 1, 6));
  });

  it('row 21: from N to K, 2 streaks join', () => {
    const events = lessons(jan(5, 2, 30), jan(6, 14, 30));
    const now = jan(6, 15);
    expect(count(events, now, N)).toMatchObject(result(2, 1, 6));
    expect(count(events, now, K)).toMatchObject(result(2, 2, 5));
  });

  it('row 22: 2 devices with the same events show the counts of their own zones', () => {
    const events = [...lessons(jan(4, 14, 30), jan(5, 2, 30)), answer(jan(5, 2, 40))];
    const copy = structuredClone(events);
    const now = jan(5, 3);
    const inK = count(events, now, K);
    const inN = count(events, now, N);
    expect(inK).toEqual({ days: 2, streak: streak(2, 4), answersToday: 1 });
    expect(inN).toEqual({ days: 1, streak: streak(1, 4), answersToday: 1 });
    // No count and no zone is stored: the events do not change, and a second read agrees.
    expect(events).toEqual(copy);
    expect(count(events, now, K)).toEqual(inK);
  });
});

describe('the real localDay, in America/New_York', () => {
  // The zone of the test machine comes back after each test.
  afterEach(() => vi.unstubAllEnvs());

  /**
   * Sets the `TZ` variable of the process, which Node reads again at each change. A `localDay`
   * with one fixed offset fails 1 or more of these rows. First check that the zone applies.
   */
  function inNewYork() {
    vi.stubEnv('TZ', 'America/New_York');
    expect(new Date(Date.UTC(2027, 0, 10, 12)).getTimezoneOffset()).toBe(300);
    expect(new Date(Date.UTC(2027, 6, 10, 12)).getTimezoneOffset()).toBe(240);
  }
  const day = (year: number, month: number, date: number) =>
    Date.UTC(year, month - 1, date) / DAY_MS;
  const lessons = (...times: number[]) => times.map((time) => lesson(time));

  it('gives the calendar date of the zone, also across a clock change', () => {
    inNewYork();
    expect(localDay(Date.UTC(2027, 0, 10, 4, 59))).toBe(day(2027, 1, 9));
    expect(localDay(Date.UTC(2027, 0, 10, 5, 0))).toBe(day(2027, 1, 10));
    expect(localDay(Date.UTC(2027, 6, 10, 3, 59))).toBe(day(2027, 7, 9));
    expect(localDay(Date.UTC(2027, 6, 10, 4, 0))).toBe(day(2027, 7, 10));
  });

  it('row 23: the 23-hour day when DST starts, 14 March 2027', () => {
    inNewYork();
    const events = lessons(
      Date.UTC(2027, 2, 14, 4, 30), // 13th 23:30 EST
      Date.UTC(2027, 2, 14, 5, 30), // 14th 00:30 EST
      Date.UTC(2027, 2, 15, 3, 30), // 14th 23:30 EDT
      Date.UTC(2027, 2, 15, 4, 30), // 15th 00:30 EDT
    );
    const now = Date.UTC(2027, 2, 15, 5, 0); // 15th 01:00 EDT
    expect(practiceCounts(events, now)).toEqual({
      days: 3,
      streak: { count: 3, start: day(2027, 3, 13) },
      answersToday: 0,
    });
  });

  it('row 24: the 25-hour day when DST ends, 7 November 2027', () => {
    inNewYork();
    const events = lessons(
      Date.UTC(2027, 10, 7, 3, 30), // 6th 23:30 EDT
      Date.UTC(2027, 10, 8, 4, 30), // 7th 23:30 EST
      Date.UTC(2027, 10, 8, 5, 30), // 8th 00:30 EST
    );
    const now = Date.UTC(2027, 10, 8, 6, 0); // 8th 01:00 EST
    expect(practiceCounts(events, now)).toEqual({
      days: 3,
      streak: { count: 3, start: day(2027, 11, 6) },
      answersToday: 0,
    });
  });

  it('row 84: a summer time that the app reads in winter', () => {
    inNewYork();
    const events = lessons(
      Date.UTC(2026, 6, 9, 16, 0), // 9 July 12:00 EDT
      Date.UTC(2026, 6, 10, 4, 30), // 10 July 00:30 EDT
    );
    const now = Date.UTC(2027, 0, 10, 17, 0); // 10 January 12:00 EST
    expect(practiceCounts(events, now)).toEqual({ days: 2, streak: null, answersToday: 0 });
  });
});

describe('a wrong clock', () => {
  it('row 25: an event of tomorrow counts in nothing today, and counts when its day comes', () => {
    const events = [answer(jan(11, 9)), lesson(jan(11, 10))];
    expect(count(events, jan(10, 12))).toEqual({ days: 0, streak: null, answersToday: 0 });
    expect(count(events, jan(11, 0, 1))).toEqual({
      days: 1,
      streak: streak(1, 11),
      answersToday: 1,
    });
  });

  it('row 26: an event later today than now counts today', () => {
    expect(count([answer(jan(10, 23, 30))], jan(10, 12))).toEqual({
      days: 1,
      streak: streak(1, 10),
      answersToday: 1,
    });
  });

  it('rows 27 and 28: a fast clock, and then the time that the server moved', () => {
    // Row 27: the clock says 13 January. No sync.
    const first = lesson(jan(13, 11));
    expect(count([first], jan(13, 12))).toMatchObject({ days: 1, streak: streak(1, 13) });
    // Row 28: the pull wrote the latest value of the server, the push plus 5 minutes.
    const moved = { ...first, occurredAt: new Date(jan(10, 12, 5)).toISOString(), serverSeq: 1 };
    expect(count([moved], jan(10, 12))).toMatchObject({ days: 1, streak: streak(1, 10) });
  });

  it('row 29: a slow clock leaves the event on its earlier day', () => {
    const first = lesson(jan(8, 11));
    expect(count([first], jan(8, 12))).toMatchObject({ days: 1, streak: streak(1, 8) });
    // After the correction, the push and the pull: the server did not move the time.
    expect(count([{ ...first, serverSeq: 1 }], jan(10, 12))).toMatchObject({
      days: 1,
      streak: null,
    });
  });
});

describe('midnight', () => {
  it('row 30: after midnight, the days and the streak stay and the answers of today are 0', () => {
    const events = [...answers(14, jan(9, 20)), lesson(jan(9, 21))];
    const evening = count(events, jan(9, 23, 59));
    expect(evening).toEqual({ days: 1, streak: streak(1, 9), answersToday: 14 });
    expect(count(events, jan(10, 0, 1))).toEqual({ ...evening, answersToday: 0 });
  });

  it('row 32: a lesson over midnight makes 2 practice days', () => {
    const events = [...answers(3, jan(9, 23, 50)), answer(jan(10, 0, 2)), lesson(jan(10, 0, 5))];
    expect(count(events, jan(10, 0, 6))).toEqual({
      days: 2,
      streak: streak(2, 9),
      // Only the answer after midnight.
      answersToday: 1,
    });
  });
});

describe('"Welcome back."', () => {
  const back = (events: UserEvent[], end: UserEvent, now = jan(15, 23), dayOf = UTC) =>
    welcomeBack(events, end.id, now, dayOf);

  it('row 33: the first lesson of a new learner has no text', () => {
    const end = lesson(jan(10));
    expect(back([answer(jan(10, 11)), end], end)).toBe(false);
  });

  it('row 34: 6 missed days give no text', () => {
    const end = lesson(jan(10));
    expect(back([lesson(jan(3)), end], end)).toBe(false);
  });

  it('row 35: 7 missed days give the text', () => {
    const end = lesson(jan(10));
    expect(back([lesson(jan(2)), end], end)).toBe(true);
    // The order of arrival does not matter.
    expect(back([end, lesson(jan(2))], end)).toBe(true);
  });

  it('row 36: a second lesson end, on the same day or later, has no text', () => {
    const first = lesson(jan(10, 12));
    const sameDay = lesson(jan(10, 13));
    const later = lesson(jan(12));
    const events = [lesson(jan(2)), first, sameDay, later];
    expect(back(events, first)).toBe(true);
    expect(back(events, sameDay)).toBe(false);
    expect(back(events, later)).toBe(false);
  });

  it('row 37: a short review does not use the text up', () => {
    const review = answers(4, jan(10, 9));
    for (const endDate of [10, 11]) {
      const end = lesson(jan(endDate, 12));
      const events = [lesson(jan(2)), ...review, end];
      // The review end has no `lesson.completed` event, so no ID gives the text there.
      for (const reviewed of review) expect(back(events, reviewed)).toBe(false);
      expect(back(events, end), `lesson end on ${endDate} January`).toBe(true);
    }
  });

  it('row 38: a lesson that starts before midnight and ends after it has the text', () => {
    const end = lesson(jan(11, 0, 5));
    const events = [
      lesson(jan(2)),
      event('lesson.started', jan(10, 23, 50), { lessonId: 'lesson-1' }),
      ...answers(3, jan(10, 23, 52)),
      end,
    ];
    expect(back(events, end)).toBe(true);
  });

  it('row 39: only the first lesson end after the gap has the text', () => {
    const ends = [lesson(jan(10)), lesson(jan(11)), lesson(jan(15))];
    const events = [lesson(jan(2)), ...ends];
    expect(ends.map((end) => back(events, end))).toEqual([true, false, false]);
  });

  it('row 41: a device that did not get the old practice knows no gap', () => {
    const end = lesson(jan(10));
    expect(back([end], end)).toBe(false);
  });

  it('row 85: a lesson end on another device, which this device did not get', () => {
    const old = lesson(jan(2));
    const there = lesson(jan(10, 9), { deviceId: 'd2' });
    const here = lesson(jan(10, 12));
    // This device does not have the event of 09:00, so it shows the text.
    expect(back([old, here], here)).toBe(true);
    // The other device showed it too. After the sync, the end of 12:00 is not the first.
    expect(back([old, there], there)).toBe(true);
    expect(back([old, there, here], here)).toBe(false);
  });

  it('a log without the event of the run gives no text', () => {
    const end = lesson(jan(10));
    expect(back([lesson(jan(2))], end)).toBe(false);
    expect(back([lesson(jan(2)), { ...end, rejected: 'invalid_payload' }], end)).toBe(false);
    // An event of a day after today does not count.
    expect(back([lesson(jan(2)), end], end, jan(9, 12))).toBe(false);
  });

  it('a later event does not change the answer for an earlier lesson end', () => {
    const end = lesson(jan(10, 12));
    const events = [lesson(jan(2)), end, lesson(jan(10, 13)), ...answers(2, jan(11))];
    expect(back(events, end)).toBe(true);
  });

  it('the latest gap counts, and the days come from the zone', () => {
    // Two gaps. A lesson end after the first gap does not use up the second.
    const end = lesson(jan(20));
    const events = [event('lesson.completed', Date.UTC(2026, 11, 20, 12), { lessonId: 'l1' })];
    events.push(lesson(jan(2)), lesson(jan(3)), end);
    expect(back(events, end, jan(20, 23))).toBe(true);
    // 2 January 02:30 UTC and 10 January 04:00 UTC: 8 days apart in K and in N.
    const zoned = lesson(jan(10, 4));
    // With practice on 3 January in K, the last 2 practice days are 7 days apart: no gap.
    const noGap = [lesson(jan(2, 2, 30)), lesson(jan(3, 2, 30)), zoned];
    expect(back(noGap, zoned, jan(10, 6), K)).toBe(false);
    const alone = [lesson(jan(2, 2, 30)), zoned];
    expect(back(alone, zoned, jan(10, 6), K)).toBe(true);
    // In N: 1 January 21:30 and 9 January 23:00.
    expect(back(alone, zoned, jan(10, 6), N)).toBe(true);
    const close = lesson(jan(9, 4));
    // In K: 2 and 9 January, 6 missed days. In N: 1 and 8 January.
    expect(back([lesson(jan(2, 2, 30)), close], close, jan(10, 6), K)).toBe(false);
    // 2 January 06:00 UTC is 2 January in N. 10 January 04:00 UTC is 9 January in N: no gap.
    expect(back([lesson(jan(2, 6)), zoned], zoned, jan(10, 6), N)).toBe(false);
    expect(back([lesson(jan(2, 6)), zoned], zoned, jan(10, 6), K)).toBe(true);
  });
});
