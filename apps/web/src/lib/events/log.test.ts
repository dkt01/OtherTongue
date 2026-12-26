import 'fake-indexeddb/auto';
import { afterEach, describe, expect, it, vi } from 'vitest';
import * as dexieModule from '../db/dexie';
import { openUserDb } from './db';
import {
  createEventLog,
  getEventLog,
  OPEN_TIMEOUT_MS,
  setEventLogUser,
  type EventLog,
  type NewEvent,
} from './log';
import { PERSIST_KEY, type PersistRecord } from './persist';

let counter = 0;
const logs: EventLog[] = [];
function fresh(userId = `user-${counter++}`) {
  const log = createEventLog(userId);
  logs.push(log);
  return { userId, log };
}
afterEach(async () => {
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
  while (logs.length) await logs.pop()?.close();
});

/** Reads the stored rows through a second connection, as another tab would. */
async function rows(userId: string) {
  const db = await openUserDb(userId);
  const out = {
    events: await db.events.toArray(),
    outbox: await db.outbox.toArray(),
    kv: Object.fromEntries((await db.kv.toArray()).map((r) => [r.key, r.value])),
  };
  db.close();
  return out;
}

const persistRecord = async (userId: string) =>
  (await rows(userId)).kv[PERSIST_KEY] as PersistRecord | undefined;

const started: NewEvent = { type: 'lesson.started', payload: { lessonId: 'l1' } };
const completed: NewEvent = { type: 'lesson.completed', payload: { lessonId: 'l1' } };

function stubNavigator(persist?: () => Promise<boolean>, userAgent = 'Chrome/130') {
  vi.stubGlobal('navigator', { userAgent, storage: persist ? { persist } : undefined });
}

describe('appendEvent', () => {
  it('writes the event and its outbox row', async () => {
    const { userId, log } = fresh();
    const at = new Date('2026-03-04T05:06:07.008Z');
    const event = await log.appendEvent({ ...started, occurredAt: at });
    const stored = await rows(userId);
    expect(stored.events).toEqual([event]);
    expect(stored.outbox).toEqual([{ id: event.id, attempts: 0 }]);
    expect(event).toMatchObject({ userId, v: 1, occurredAt: at.toISOString() });
    expect(event.deviceId).toBe(stored.kv['deviceId']);
  });

  it.each(['outbox', 'events'])('stores nothing when the write to %s fails', async (table) => {
    const { userId, log } = fresh();
    await log.ready;
    // Fail the real IndexedDB write inside the transaction.
    const proto = IDBObjectStore.prototype;
    const add = proto.add;
    const spy = vi.spyOn(proto, 'add').mockImplementation(function (this: IDBObjectStore, ...args) {
      if (this.name === table) throw new DOMException('full', 'QuotaExceededError');
      return add.apply(this, args);
    });
    await expect(log.appendEvent(started)).rejects.toThrow();
    expect(spy).toHaveBeenCalled();
    spy.mockRestore();
    const stored = await rows(userId);
    expect(stored.events).toEqual([]);
    expect(stored.outbox).toEqual([]);
  });

  it('uses one device ID and increasing IDs, also after a restart', async () => {
    const { userId, log } = fresh();
    const [a, b] = await Promise.all([log.appendEvent(started), log.appendEvent(completed)]);
    await log.close();
    const { log: again } = fresh(userId);
    const c = await again.appendEvent(started);
    expect(new Set([a.deviceId, b.deviceId, c.deviceId]).size).toBe(1);
    expect([a.id, b.id, c.id]).toEqual([a.id, b.id, c.id].sort());
    expect((await rows(userId)).outbox).toHaveLength(3);
  });

  it('gives one device ID to two logs that open at the same time', async () => {
    const { userId, log } = fresh();
    const { log: other } = fresh(userId);
    const [a, b] = await Promise.all([log.appendEvent(started), other.appendEvent(started)]);
    expect(a.deviceId).toBe(b.deviceId);
  });
});

/** Exactly the v1 payload fields of docs/specs/progress.md section 2, for each event type. */
const V1_FIELDS: Record<string, string[]> = {
  'lesson.started': ['lessonId'],
  'lesson.completed': ['lessonId'],
  'lesson.reset': ['lessonId'],
  'srs.reviewed': ['itemRef', 'quizType', 'promptFacet', 'answerFacet', 'grade', 'lessonId'],
  'onboarding.done': [],
  'feature.unlocked': ['feature'],
  'release.seen': ['version'],
};

describe('event types', () => {
  const inputs: NewEvent[] = [
    { type: 'lesson.started', payload: { lessonId: 'l1' } },
    { type: 'lesson.completed', payload: { lessonId: 'l1' } },
    { type: 'lesson.reset', payload: { lessonId: 'l1' } },
    {
      type: 'srs.reviewed',
      payload: {
        itemRef: 'w-1',
        quizType: 'recognition',
        promptFacet: 'script',
        answerFacet: 'gloss',
        grade: 'correct',
        lessonId: 'l1',
      },
    },
    { type: 'onboarding.done', payload: {} },
    { type: 'feature.unlocked', payload: { feature: 'dictionary' } },
    { type: 'release.seen', payload: { version: '0.1.0-alpha.3' } },
  ];

  it.each(inputs)('writes $type with schema version 1 and the v1 fields only', async (input) => {
    const { log } = fresh();
    const event = await log.appendEvent(input);
    expect(event.v).toBe(1);
    expect(Object.keys(event.payload).sort()).toEqual([...V1_FIELDS[input.type]!].sort());
    for (const value of Object.values(event.payload)) expect(typeof value).toBe('string');
  });

  it('writes a letter-name answer as srs.reviewed v2', async () => {
    const { log } = fresh();
    const event = await log.appendEvent({
      type: 'srs.reviewed',
      payload: {
        itemRef: 'w-1',
        quizType: 'matching',
        promptFacet: 'script',
        answerFacet: 'gloss',
        grade: 'correct',
        lessonId: 'l1',
        variant: 'non-visual',
      },
    });
    expect(event.v).toBe(2);
    expect((await log.progress()).skills.readingScript.correct).toBe(0);
  });

  it('folds each type that it wrote', async () => {
    const { log } = fresh();
    for (const input of inputs) await log.appendEvent(input);
    const progress = await log.progress();
    expect(progress.lessons['l1']).toMatchObject({ status: 'not-started', everCompleted: true });
    expect(progress.skills.readingScript.correct).toBe(1);
    expect(progress.onboardingDone).toBe(true);
    expect(progress.featureNotices).toEqual(['dictionary']);
    expect(progress.releaseSeen).toBe('0.1.0-alpha.3');
  });
});

describe('a bad payload', () => {
  const bad: [string, unknown][] = [
    ['a score field', { type: 'lesson.completed', payload: { lessonId: 'l1', score: 90 } }],
    ['a bad lesson ID', { type: 'lesson.started', payload: { lessonId: 'Te-Lesson-1' } }],
    [
      'an extra field on srs.reviewed',
      {
        type: 'srs.reviewed',
        payload: {
          itemRef: 'w-1',
          quizType: 'recognition',
          promptFacet: 'script',
          answerFacet: 'gloss',
          grade: 'correct',
          lessonId: 'l1',
          note: 'x',
        },
      },
    ],
    ['an unknown feature', { type: 'feature.unlocked', payload: { feature: 'chat' } }],
    ['a field on onboarding.done', { type: 'onboarding.done', payload: { a: '1' } }],
    ['an unknown type', { type: 'lesson.deleted', payload: { lessonId: 'l1' } }],
  ];

  it.each(bad)('is refused with %s, and nothing is stored', async (_name, input) => {
    const { userId, log } = fresh();
    await expect(log.appendEvent(input as unknown as NewEvent)).rejects.toThrow(/bad payload/);
    const stored = await rows(userId);
    expect(stored.events).toEqual([]);
    expect(stored.outbox).toEqual([]);
  });
});

describe('progress at start', () => {
  it('is empty for a new profile', async () => {
    expect((await fresh().log.ready)?.lessons).toEqual({});
  });

  it('rebuilds from the stored events', async () => {
    const { userId, log } = fresh();
    await log.appendEvent(started);
    await log.appendEvent(completed);
    await log.close();
    const { log: again } = fresh(userId);
    expect((await again.ready)?.lessons['l1']).toMatchObject({
      status: 'completed',
      completions: 1,
    });
  });

  it('keeps users apart', async () => {
    const { log } = fresh();
    await log.appendEvent(completed);
    expect((await fresh().log.progress()).lessons).toEqual({});
  });

  it('has one app-wide log, for the signed-in user only', async () => {
    expect(() => getEventLog()).toThrow('no user is signed in');

    await setEventLogUser('user-a');
    const shared = getEventLog();
    logs.push(shared);
    expect(getEventLog()).toBe(shared);
    expect((await shared.appendEvent(started)).userId).toBe('user-a');

    await setEventLogUser('user-a');
    expect(getEventLog()).toBe(shared);

    await setEventLogUser(null);
    expect(() => getEventLog()).toThrow('no user is signed in');
  });
});

describe('a database that fails', () => {
  it('ready gives null, appendEvent rejects, and the next call tries again', async () => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => undefined);
    const load = vi.spyOn(dexieModule, 'loadDexie').mockRejectedValue(new Error('no chunk'));
    const { log } = fresh();
    expect(await log.ready).toBeNull();
    await expect(log.appendEvent(started)).rejects.toThrow('no chunk');
    expect(warn).toHaveBeenCalledTimes(1);
    load.mockRestore();
    await expect(log.appendEvent(started)).resolves.toMatchObject({ type: 'lesson.started' });
  });

  it('does not hang when the database never answers', async () => {
    vi.useFakeTimers();
    try {
      vi.spyOn(console, 'warn').mockImplementation(() => undefined);
      vi.spyOn(dexieModule, 'loadDexie').mockReturnValue(new Promise(() => undefined));
      const log = createEventLog('stalled'); // not in `logs`: close() would wait forever
      const append = expect(log.appendEvent(started)).rejects.toThrow('no answer');
      await vi.advanceTimersByTimeAsync(OPEN_TIMEOUT_MS);
      await append;
      expect(await log.ready).toBeNull();
    } finally {
      vi.useRealTimers();
    }
  });
});

describe('persist() after the first completed lesson', () => {
  it('does not run before a lesson is completed', async () => {
    const persist = vi.fn(async () => true);
    stubNavigator(persist);
    const { userId, log } = fresh();
    await log.appendEvent(started);
    await log.close();
    expect(persist).not.toHaveBeenCalled();
    expect(await persistRecord(userId)).toBeUndefined();
  });

  it.each([
    [true, 'granted'],
    [false, 'denied'],
  ])('runs once and stores the answer %s as %s', async (answer, result) => {
    const persist = vi.fn(async () => answer);
    stubNavigator(persist);
    const { userId, log } = fresh();
    await Promise.all([log.appendEvent(completed), log.appendEvent(completed)]);
    await log.close();
    expect((await persistRecord(userId))?.result).toBe(result);
    const { log: again } = fresh(userId);
    await again.appendEvent(completed);
    await again.close();
    expect(persist).toHaveBeenCalledTimes(1);
  });

  it('stores unsupported when the browser has no persist()', async () => {
    stubNavigator();
    const { userId, log } = fresh();
    await log.appendEvent(completed);
    await log.close();
    expect((await persistRecord(userId))?.result).toBe('unsupported');
  });

  it('keeps the event and tries again later when persist() throws', async () => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => undefined);
    const persist = vi.fn(async () => true).mockRejectedValueOnce(new Error('nope'));
    stubNavigator(persist);
    const { userId, log } = fresh();
    await log.appendEvent(completed);
    await vi.waitFor(() => expect(warn).toHaveBeenCalled());
    expect(await persistRecord(userId)).toBeUndefined();
    await log.appendEvent(completed);
    await log.close();
    expect((await persistRecord(userId))?.result).toBe('granted');
    expect((await rows(userId)).events).toHaveLength(2);
  });

  it('asks again from the installed app after a refusal in a tab, then stops', async () => {
    const persist = vi.fn(async () => false);
    stubNavigator(persist);
    let standalone = false;
    vi.stubGlobal('matchMedia', () => ({ matches: standalone }));
    const { userId, log } = fresh();
    await log.appendEvent(completed);
    await vi.waitFor(async () => expect(await persistRecord(userId)).toBeDefined());
    await log.appendEvent(completed); // still a tab: no second call
    await log.close();
    expect(persist).toHaveBeenCalledTimes(1);
    standalone = true;
    const { log: installed } = fresh(userId);
    await installed.appendEvent(completed);
    await installed.close();
    expect(await persistRecord(userId)).toMatchObject({ result: 'denied', installed: true });
    const { log: again } = fresh(userId);
    await again.appendEvent(completed);
    await again.close();
    expect(persist).toHaveBeenCalledTimes(2);
  });

  it.each([
    ['a browser tab', false, 0],
    ['the installed app', true, 1],
  ])('on Firefox in %s, follows the install rule', async (_where, standalone, calls) => {
    const persist = vi.fn(async () => true);
    stubNavigator(persist, 'Mozilla/5.0 Gecko/20100101 Firefox/140.0');
    vi.stubGlobal('matchMedia', () => ({ matches: standalone }));
    const { log } = fresh();
    await log.appendEvent(completed);
    await log.close();
    expect(persist).toHaveBeenCalledTimes(calls);
  });
});
