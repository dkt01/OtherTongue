import { describe, expect, it } from 'vitest';
import schema from '../../../../../schemas/events/release.seen.v1.schema.json';
import { schedule } from '../srs/scheduler';
import { isValidPayload } from './payload';
import { rebuildProgress, rejectedRelease } from './progress';
import { compareReleases, RELEASE_VERSION } from './release';
import type { UserEvent } from './types';
import { uuidv7 } from './uuid';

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
const seen = (version: string, over: Partial<UserEvent> = {}) =>
  event('release.seen', { version }, over);

/** From low to high (spec section 2.1, rule 2). */
const ORDERED = [
  '0.0.9',
  '0.1.0-alpha.3',
  '0.1.0-alpha.10',
  '0.1.0',
  '0.2.0-alpha.1',
  '0.10.0',
  '1.0.0-alpha.9999',
  '1.0.0',
  '9999.9999.9999-alpha.9999',
  '9999.9999.9999',
];

const BAD = [
  'v0.1.0',
  '0.1',
  '01.0.0',
  '0.1.0-alpha.0',
  '0.1.0-beta.1',
  '10000.0.0',
  '0.1.0\n',
  '',
];

describe('the version of a release text', () => {
  it('has the pattern of the schema file', () => {
    expect(RELEASE_VERSION.source).toBe(schema.properties.version.pattern);
  });

  it('orders the numbers as numbers, and an alpha below its release', () => {
    for (const [i, a] of ORDERED.entries()) {
      for (const [j, b] of ORDERED.entries()) {
        expect(Math.sign(compareReleases(a, b)), `${a} ${b}`).toBe(Math.sign(i - j));
      }
    }
  });

  it.each(ORDERED)('accepts %s', (version) => {
    expect(isValidPayload('release.seen', { version })).toBe(true);
  });

  const badPayloads: Record<string, unknown>[] = [
    ...BAD.map((version) => ({ version })),
    {},
    { version: 1 },
    { version: ['0.1.0'] },
    { version: '0.1.0', note: 'x' },
  ];
  it.each(badPayloads)('refuses %j, and the fold skips it', (payload) => {
    expect(isValidPayload('release.seen', payload)).toBe(false);
    const events = [
      event('release.seen', payload),
      event('release.seen', payload, { rejected: 'invalid_payload' }),
    ];
    expect(rebuildProgress(events).releaseSeen).toBeNull();
    expect(rejectedRelease(events)).toBeNull();
  });
});

describe('releaseSeen and rejectedRelease', () => {
  it('give no value with no event', () => {
    expect(rebuildProgress([]).releaseSeen).toBeNull();
    expect(rejectedRelease([])).toBeNull();
  });

  it('take the highest version, in any order and with duplicates', () => {
    const high = seen('0.1.0-alpha.10');
    const low = seen('0.1.0-alpha.3');
    for (const events of [
      [high, low],
      [low, high],
      [low, high, low, high],
    ]) {
      expect(rebuildProgress(events).releaseSeen).toBe('0.1.0-alpha.10');
    }
  });

  it('count a rejected event only in rejectedRelease', () => {
    const events = [
      seen('0.2.0', { rejected: 'invalid_payload' }),
      seen('0.1.0', { rejected: 'invalid_payload' }),
    ];
    expect(rebuildProgress(events).releaseSeen).toBeNull();
    expect(rejectedRelease(events)).toBe('0.2.0');
    expect(rebuildProgress([...events, seen('0.0.1')]).releaseSeen).toBe('0.0.1');
  });

  it('skip a newer payload version and an unknown type', () => {
    const events = [
      seen('0.1.0', { v: 2 }),
      seen('0.2.0', { v: 2, rejected: 'x' }),
      event('release.dismissed', { version: '0.3.0' }),
    ];
    expect(rebuildProgress(events).releaseSeen).toBeNull();
    expect(rejectedRelease(events)).toBeNull();
  });

  it('change no other field of the progress, and not the review schedule', () => {
    const answer = {
      itemRef: 'w-1',
      quizType: 'recognition',
      promptFacet: 'script',
      answerFacet: 'gloss',
      grade: 'correct',
      lessonId: 'l1',
    };
    const base = [
      event('lesson.started', { lessonId: 'l1' }),
      event('srs.reviewed', answer),
      event('lesson.completed', { lessonId: 'l1' }),
    ];
    const all = [...base, seen('0.1.0'), seen('0.2.0', { rejected: 'x' })];
    expect(rebuildProgress(all)).toEqual({ ...rebuildProgress(base), releaseSeen: '0.1.0' });
    expect(schedule(all)).toEqual(schedule(base));
  });
});
