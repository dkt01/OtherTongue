import 'fake-indexeddb/auto';
import { afterEach, describe, expect, it, vi } from 'vitest';
import schema from '../../../../../schemas/events/setting.changed.v1.schema.json';
import { schedule } from '../srs/scheduler';
import { LAST_SUCCESS_KEY } from '../sync/engine';
import { learnerSettings, rejectedDayNote, saveSetting } from './learner-settings';
import { createEventLog, onEventAppended, type EventLog } from './log';
import { isValidPayload } from './payload';
import { rebuildProgress } from './progress';
import type { SettingChange, UserEvent } from './types';
import { uuidv7 } from './uuid';

const DEFAULTS = { dailyGoal: 0, showDayCount: true, dayNoteSeen: false };

let clock = Date.UTC(2026, 0, 1);
const event = (type: string, payload: Record<string, unknown>, over: Partial<UserEvent> = {}) => ({
  id: uuidv7(),
  userId: 'u1',
  deviceId: 'dA',
  type,
  v: 1,
  occurredAt: new Date((clock += 1000)).toISOString(),
  payload,
  ...over,
});
const changed = (payload: Record<string, unknown>, over: Partial<UserEvent> = {}) =>
  event('setting.changed', payload, over);

const GOOD: Record<string, unknown>[] = [
  { dailyGoal: 0 },
  { dailyGoal: 10 },
  { dailyGoal: 20 },
  { dailyGoal: 30 },
  { showDayCount: true },
  { showDayCount: false },
  { dayNoteSeen: true },
];
const BAD: Record<string, unknown>[] = [
  {},
  { dailyGoal: 10, showDayCount: true },
  { dailyGoal: 10, note: 'x' },
  { note: 'x' },
  { dailyGoal: 15 },
  { dailyGoal: '20' },
  { dailyGoal: null },
  { showDayCount: 0 },
  { showDayCount: 'false' },
  { dayNoteSeen: false },
  { toString: true },
];

/** The keywords of the schema file. A new keyword fails the first test below. */
function inSchema(payload: Record<string, unknown>): boolean {
  const entries = Object.entries(payload);
  const properties: Record<string, { enum?: unknown[]; type?: string; const?: unknown }> =
    schema.properties;
  if (entries.length < schema.minProperties || entries.length > schema.maxProperties) return false;
  return entries.every(([key, value]) => {
    if (!Object.hasOwn(properties, key)) return false;
    const rule = properties[key]!;
    if (rule.enum) return rule.enum.includes(value);
    return rule.type ? typeof value === rule.type : value === rule.const;
  });
}

describe('the payload of setting.changed', () => {
  it('has a schema file with only the keywords that this test reads', () => {
    expect(Object.keys(schema).sort()).toEqual(
      [
        '$schema',
        'additionalProperties',
        'maxProperties',
        'minProperties',
        'properties',
        'type',
      ].sort(),
    );
    expect(schema.additionalProperties).toBe(false);
    expect(schema.type).toBe('object');
    expect(Object.values(schema.properties).flatMap(Object.keys)).toEqual([
      'enum',
      'type',
      'const',
    ]);
    expect(schema.properties.showDayCount.type).toBe('boolean');
  });

  it('accepts the same daily goals in the writer and in the schema file', () => {
    const numbers = Array.from({ length: 1001 }, (_, n) => n);
    const accepted = numbers.filter((n) => isValidPayload('setting.changed', { dailyGoal: n }));
    expect(accepted).toEqual(schema.properties.dailyGoal.enum);
  });

  it.each(GOOD)('accepts %j, in the writer and in the schema file', (payload) => {
    expect(isValidPayload('setting.changed', payload)).toBe(true);
    expect(inSchema(payload)).toBe(true);
  });

  it.each(BAD)('refuses %j, and the fold skips it', (payload) => {
    expect(isValidPayload('setting.changed', payload)).toBe(false);
    expect(inSchema(payload)).toBe(false);
    const events = [changed(payload), changed(payload, { rejected: 'invalid_payload' })];
    expect(learnerSettings(events)).toEqual(DEFAULTS);
    expect(rejectedDayNote(events)).toBe(false);
  });
});

describe('learnerSettings', () => {
  it('gives the defaults with no event', () => {
    expect(learnerSettings([])).toEqual(DEFAULTS);
    expect(rejectedDayNote([])).toBe(false);
  });

  it('takes the later goal of 2 devices, in any order and with duplicates', () => {
    const first = changed({ dailyGoal: 10 });
    const later = changed({ dailyGoal: 20 }, { deviceId: 'dB' });
    for (const events of [
      [first, later],
      [later, first],
      [later, first, later, first],
    ]) {
      expect(learnerSettings(events).dailyGoal).toBe(20);
    }
  });

  it('lets the larger id win at the same time', () => {
    const occurredAt = '2026-01-02T00:00:00.000Z';
    const low = changed({ dailyGoal: 30 }, { id: 'a', occurredAt });
    const high = changed({ dailyGoal: 10 }, { id: 'b', occurredAt });
    expect(learnerSettings([high, low]).dailyGoal).toBe(10);
    expect(learnerSettings([low, high]).dailyGoal).toBe(10);
  });

  it('keeps one setting when another device changes another one', () => {
    const events = [
      changed({ dailyGoal: 20 }),
      changed({ showDayCount: false }, { deviceId: 'dB' }),
    ];
    expect(learnerSettings(events)).toEqual({ ...DEFAULTS, dailyGoal: 20, showDayCount: false });
  });

  it('skips a rejected event, a newer version and a bad time', () => {
    const first = changed({ dailyGoal: 10 });
    const rejected = changed({ dailyGoal: 20 }, { rejected: 'invalid_payload' });
    expect(learnerSettings([rejected])).toEqual(DEFAULTS);
    const events = [
      first,
      rejected,
      changed({ dailyGoal: 30 }, { v: 2 }),
      changed({ dailyGoal: 30 }, { occurredAt: 'tomorrow' }),
    ];
    expect(learnerSettings(events).dailyGoal).toBe(10);
  });

  it('counts only a rejected, valid dayNoteSeen in rejectedDayNote', () => {
    const rejected = { rejected: 'invalid_payload' };
    expect(rejectedDayNote([changed({ dayNoteSeen: true }, rejected)])).toBe(true);
    expect(rejectedDayNote([changed({ dayNoteSeen: true })])).toBe(false);
    expect(rejectedDayNote([changed({ dailyGoal: 10 }, rejected)])).toBe(false);
    expect(rejectedDayNote([changed({ dayNoteSeen: false }, rejected)])).toBe(false);
    expect(rejectedDayNote([changed({ dayNoteSeen: true }, { ...rejected, v: 2 })])).toBe(false);
  });

  it('changes nothing of the progress or the review schedule', () => {
    const base = [
      event('lesson.completed', { lessonId: 'l1' }),
      event('srs.reviewed', {
        itemRef: 'w-1',
        quizType: 'recognition',
        promptFacet: 'script',
        answerFacet: 'gloss',
        grade: 'correct',
        lessonId: 'l1',
      }),
    ];
    const all = [...base, changed({ dailyGoal: 10 }), changed({ dayNoteSeen: true })];
    expect(rebuildProgress(all)).toEqual(rebuildProgress(base));
    expect(schedule(all)).toEqual(schedule(base));
  });
});

// No test uses the network: the event and its outbox row are on the device.
describe('saveSetting', () => {
  let counter = 0;
  const logs: EventLog[] = [];
  function fresh(userId = `learner-${counter++}`) {
    const log = createEventLog(userId);
    logs.push(log);
    return { userId, log };
  }
  afterEach(async () => {
    vi.useRealTimers();
    while (logs.length) await logs.pop()?.close();
  });

  /** As a sync that ran to its end on this device. */
  async function synced(log: EventLog) {
    const db = await log.database();
    await db.kv.put({ key: LAST_SUCCESS_KEY, value: new Date().toISOString() });
  }
  /** As a pull: events of another device, which this log did not write. */
  async function pull(log: EventLog, ...events: UserEvent[]) {
    await (await log.database()).events.bulkAdd(events);
  }
  const settings = async (log: EventLog) => learnerSettings(await log.events());
  const count = async (log: EventLog) => (await log.events()).length;
  const clockAt = (iso: string) => {
    vi.useFakeTimers({ toFake: ['Date'] });
    vi.setSystemTime(new Date(iso));
  };
  const at = (occurredAt: string) => ({ occurredAt, deviceId: 'dB' });

  it('stores the event and its outbox row, and tells the sync', async () => {
    const { userId, log } = fresh();
    const told: string[] = [];
    const stop = onEventAppended((id) => told.push(id));
    clockAt('2026-01-10T12:00:00.000Z');
    const written = await saveSetting(log, { dailyGoal: 20 }, true);
    stop();
    expect(written).toMatchObject({
      type: 'setting.changed',
      v: 1,
      payload: { dailyGoal: 20 },
      occurredAt: '2026-01-10T12:00:00.000Z',
    });
    const db = await log.database();
    expect(await db.outbox.toArray()).toEqual([{ id: written!.id, attempts: 0 }]);
    expect(told).toEqual([userId]);
  });

  const SAME: SettingChange[] = [{ dailyGoal: 0 }, { showDayCount: true }];

  it.each(SAME)('writes nothing for %j, the default, when the data is ready', async (change) => {
    const signedUp = fresh().log;
    expect(await saveSetting(signedUp, change, true)).toBeNull();
    const before = fresh().log;
    await synced(before);
    expect(await saveSetting(before, change, false)).toBeNull();
    expect(await count(signedUp)).toBe(0);
    expect(await count(before)).toBe(0);
  });

  it('writes nothing for the value that the log has', async () => {
    const { log } = fresh();
    await saveSetting(log, { dailyGoal: 10 }, true);
    expect(await saveSetting(log, { dailyGoal: 10 }, true)).toBeNull();
    expect(await count(log)).toBe(1);
  });

  it('writes a goal of Off after a goal of 20', async () => {
    const { log } = fresh();
    await saveSetting(log, { dailyGoal: 20 }, true);
    expect(await saveSetting(log, { dailyGoal: 0 }, true)).not.toBeNull();
    expect((await settings(log)).dailyGoal).toBe(0);
  });

  it.each([
    { choice: { dailyGoal: 0 } as SettingChange, older: { dailyGoal: 20 } },
    { choice: { showDayCount: true } as SettingChange, older: { showDayCount: false } },
  ])(
    'keeps $choice, chosen before the data is ready, after the first sync',
    async ({ choice, older }) => {
      const { log } = fresh();
      expect(await saveSetting(log, choice, false)).not.toBeNull();
      await pull(log, changed(older, at('2025-01-01T00:00:00.000Z')));
      await synced(log);
      expect(await settings(log)).toEqual({ ...DEFAULTS, ...choice });
    },
  );

  // practice-days.md, case row 100: one event for one choice.
  it('writes one event for one choice before the first sync', async () => {
    const { log } = fresh();
    await saveSetting(log, { dailyGoal: 20 }, false);
    expect(await count(log)).toBe(1);
    expect((await settings(log)).dailyGoal).toBe(20);
    await pull(log, changed({ dailyGoal: 10 }, at('2025-01-01T00:00:00.000Z')));
    await synced(log);
    expect((await settings(log)).dailyGoal).toBe(20);
    expect(await count(log)).toBe(2);
  });

  it.each([true, false])('writes dayNoteSeen one time (signed up here: %s)', async (here) => {
    const { log } = fresh();
    expect(await saveSetting(log, { dayNoteSeen: true }, here)).not.toBeNull();
    expect(await saveSetting(log, { dayNoteSeen: true }, here)).toBeNull();
    expect(await count(log)).toBe(1);
  });

  it('writes no dayNoteSeen after a rejected one', async () => {
    const { log } = fresh();
    await pull(log, changed({ dayNoteSeen: true }, { rejected: 'invalid_payload' }));
    expect(await saveSetting(log, { dayNoteSeen: true }, false)).toBeNull();
    expect((await settings(log)).dayNoteSeen).toBe(false);
    expect(rejectedDayNote(await log.events())).toBe(true);
    expect(await count(log)).toBe(1);
  });

  it('sets the time 1 ms after the event that gives the value, after a fast clock', async () => {
    const { log } = fresh();
    await pull(log, changed({ dailyGoal: 10 }, at('2026-01-13T12:00:00.000Z')));
    clockAt('2026-01-10T12:00:00.000Z');
    const written = await saveSetting(log, { dailyGoal: 20 }, true);
    expect(written!.occurredAt).toBe('2026-01-13T12:00:00.001Z');
    expect((await settings(log)).dailyGoal).toBe(20);
  });

  it('uses the clock when only another setting has a later time', async () => {
    const { log } = fresh();
    await pull(log, changed({ showDayCount: false }, at('2026-01-13T12:00:00.000Z')));
    clockAt('2026-01-10T12:00:00.000Z');
    const written = await saveSetting(log, { dailyGoal: 20 }, true);
    expect(written!.occurredAt).toBe('2026-01-10T12:00:00.000Z');
  });

  it('uses the clock when the only event of the setting is rejected', async () => {
    const { log } = fresh();
    const rejected = { ...at('2026-01-13T12:00:00.000Z'), rejected: 'invalid_payload' };
    await pull(log, changed({ dailyGoal: 10 }, rejected));
    clockAt('2026-01-10T12:00:00.000Z');
    const written = await saveSetting(log, { dailyGoal: 20 }, true);
    expect(written!.occurredAt).toBe('2026-01-10T12:00:00.000Z');
  });

  it('gives 2 tabs different times, after an event with a later time', async () => {
    const { userId, log } = fresh();
    const { log: other } = fresh(userId);
    await pull(log, changed({ dailyGoal: 30 }, at('2030-01-13T12:00:00.000Z')));
    const written = await Promise.all([
      saveSetting(log, { dailyGoal: 10 }, true),
      saveSetting(other, { dailyGoal: 20 }, true),
    ]);
    expect(written.map((e) => e!.occurredAt).sort()).toEqual([
      '2030-01-13T12:00:00.001Z',
      '2030-01-13T12:00:00.002Z',
    ]);
  });

  it('refuses a bad payload and stores nothing', async () => {
    const { log } = fresh();
    const bad = { dailyGoal: 15 } as unknown as SettingChange;
    await expect(saveSetting(log, bad, true)).rejects.toThrow(/bad payload/);
    expect(await log.events()).toEqual([]);
  });
});
