import 'fake-indexeddb/auto';
import { afterEach, describe, expect, it } from 'vitest';
import { createEventLog, onEventAppended, type EventLog } from './log';
import { markReleaseSeen } from './release-seen';

let counter = 0;
const logs: EventLog[] = [];
function fresh(userId = `reader-${counter++}`) {
  const log = createEventLog(userId);
  logs.push(log);
  return { userId, log };
}
afterEach(async () => {
  while (logs.length) await logs.pop()?.close();
});

const versions = async (log: EventLog) => (await log.events()).map((e) => e.payload['version']);

describe('markReleaseSeen', () => {
  // The network is not used: the event and its outbox row are on the device.
  it('stores the event and its outbox row, and tells the sync', async () => {
    const { userId, log } = fresh();
    const told: string[] = [];
    const stop = onEventAppended((id) => told.push(id));
    const event = await markReleaseSeen(log, '0.1.0-alpha.3');
    stop();
    expect(event).toMatchObject({
      type: 'release.seen',
      v: 1,
      payload: { version: '0.1.0-alpha.3' },
    });
    const db = await log.database();
    expect(await db.outbox.toArray()).toEqual([{ id: event!.id, attempts: 0 }]);
    expect(told).toEqual([userId]);
  });

  it('adds no event for the same version or a lower one', async () => {
    const { log } = fresh();
    await markReleaseSeen(log, '0.1.0-alpha.10');
    const told: string[] = [];
    const stop = onEventAppended((id) => told.push(id));
    expect(await markReleaseSeen(log, '0.1.0-alpha.10')).toBeNull();
    expect(await markReleaseSeen(log, '0.1.0-alpha.3')).toBeNull();
    stop();
    expect(told).toEqual([]);
    expect(await versions(log)).toEqual(['0.1.0-alpha.10']);
    expect(await (await log.database()).outbox.count()).toBe(1);
    expect(await markReleaseSeen(log, '0.1.0')).not.toBeNull();
    expect((await log.progress()).releaseSeen).toBe('0.1.0');
  });

  it('adds no event for a rejected version or a lower one', async () => {
    const { log } = fresh();
    const first = await markReleaseSeen(log, '0.2.0');
    await (await log.database()).events.update(first!.id, { rejected: 'invalid_payload' });
    expect(await markReleaseSeen(log, '0.2.0')).toBeNull();
    expect(await markReleaseSeen(log, '0.1.0')).toBeNull();
    expect(await versions(log)).toEqual(['0.2.0']);
    expect(await markReleaseSeen(log, '0.3.0')).not.toBeNull();
  });

  it('writes one event for two tabs at the same time', async () => {
    const { userId, log } = fresh();
    const { log: other } = fresh(userId);
    const written = await Promise.all([
      markReleaseSeen(log, '0.1.0'),
      markReleaseSeen(other, '0.1.0'),
    ]);
    expect(written.filter(Boolean)).toHaveLength(1);
    expect(await versions(log)).toEqual(['0.1.0']);
  });

  it('refuses a bad version and stores nothing', async () => {
    const { log } = fresh();
    await expect(markReleaseSeen(log, 'v0.1.0')).rejects.toThrow(/bad payload/);
    expect(await log.events()).toEqual([]);
  });
});
