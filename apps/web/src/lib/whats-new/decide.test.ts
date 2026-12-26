import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  askAfterWait,
  askBeforeWait,
  askOnOtherPlace,
  checkAccount,
  checkBeforeWait,
  popupNotOpened,
  seenVersion,
  textsToShow,
  whatsNewResult,
  type WhatsNewFacts,
  type WhatsNewQuestion,
} from './decide';

const alpha = (n: number) => ({ version: `0.1.0-alpha.${n}` });
const NEWEST = [alpha(3)];

/** An old account with its data, that saw no release text, on a quiet home. */
const facts: WhatsNewFacts = {
  releaseSeen: null,
  rejectedRelease: null,
  signedUpHere: false,
  dataReady: true,
  onboardingDone: true,
  hasProgress: true,
  messageFirst: false,
  tabHidden: false,
  controlUsed: false,
  leftHome: false,
};
const fresh = { onboardingDone: false, hasProgress: false };
const result = (change: Partial<WhatsNewFacts> = {}, entries = NEWEST) =>
  whatsNewResult(entries, { ...facts, ...change });

describe('whatsNewResult: the checks of the decision table', () => {
  it.each<[string, Partial<WhatsNewFacts>]>([
    ['the account saw the newest text', { releaseSeen: '0.1.0-alpha.3' }],
    ['the account saw a higher version', { releaseSeen: '0.1.0' }],
    ['the server rejected this version', { rejectedRelease: '0.1.0-alpha.3' }],
    ['the server rejected a higher version', { rejectedRelease: '0.2.0' }],
    [
      'only the rejected value is high enough',
      { releaseSeen: '0.1.0-alpha.2', rejectedRelease: '0.1.0-alpha.3' },
    ],
  ])('1: nothing when %s', (_name, change) => {
    expect(result(change)).toBe('nothing');
  });

  it('1: nothing when the build has no release text', () => {
    expect(result({ signedUpHere: true }, [])).toBe('nothing');
  });

  it.each<[string, Partial<WhatsNewFacts>]>([
    ['the account was made in this page load', { signedUpHere: true, dataReady: false }],
    ['the data of an unused account is ready', fresh],
  ])('2: write when %s', (_name, change) => {
    expect(result(change)).toBe('write');
    // It goes before checks 3 and 4: the tour has priority, and the user can use it.
    expect(result({ ...change, messageFirst: true, controlUsed: true })).toBe('write');
  });

  it.each<[string, Partial<WhatsNewFacts>]>([
    ['the tour is done', { hasProgress: false }],
    ['a lesson has progress', { onboardingDone: false }],
    ['the account saw an older text', { ...fresh, releaseSeen: '0.1.0-alpha.2' }],
  ])('2: no write when %s', (_name, change) => {
    expect(result(change)).toBe('show');
  });

  it.each(['messageFirst', 'tabHidden'] as const)('3: later for %s', (fact) => {
    expect(result({ [fact]: true })).toBe('later');
    // It goes before check 4.
    expect(result({ [fact]: true, controlUsed: true })).toBe('later');
  });

  it.each(['controlUsed', 'leftHome'] as const)('4: next start for %s', (fact) => {
    expect(result({ [fact]: true })).toBe('next-start');
    // It goes before check 5.
    expect(result({ [fact]: true, dataReady: false })).toBe('next-start');
  });

  it('5: later when the data is not ready', () => {
    expect(result({ dataReady: false })).toBe('later');
  });

  it('6: show', () => {
    expect(result()).toBe('show');
  });
});

describe('the checks of the earlier steps', () => {
  it('checks 1 and 2 only on another place', () => {
    expect(checkAccount(NEWEST, { ...facts, ...fresh })).toBe('write');
    expect(checkAccount(NEWEST, { ...facts, releaseSeen: '0.1.0-alpha.3' })).toBe('nothing');
    expect(checkAccount(NEWEST, facts)).toBeNull();
  });

  it('checks 1 to 3 before the wait', () => {
    expect(checkBeforeWait(NEWEST, { ...facts, tabHidden: true })).toBe('later');
    // Data that is not ready waits for the pull. It gives no result yet.
    expect(checkBeforeWait(NEWEST, { ...facts, dataReady: false })).toBeNull();
  });
});

describe('the cases of the spec', () => {
  it('update from alpha.2: shows the newest text only', () => {
    expect(result()).toBe('show');
    expect(textsToShow([alpha(3), alpha(2)], seenVersion(facts))).toEqual({
      texts: [alpha(3)],
      more: false,
    });
  });

  it('one new release: shows its text', () => {
    const entries = [alpha(4), alpha(3)];
    expect(result({ releaseSeen: '0.1.0-alpha.3' }, entries)).toBe('show');
    expect(textsToShow(entries, '0.1.0-alpha.3').texts).toEqual([alpha(4)]);
  });

  it('4 skipped releases: shows 3, newest first, and the line about Settings', () => {
    const entries = [7, 6, 5, 4, 3].map(alpha);
    expect(textsToShow(entries, '0.1.0-alpha.3')).toEqual({
      texts: [7, 6, 5].map(alpha),
      more: true,
    });
    expect(textsToShow(entries, '0.1.0-alpha.4').more).toBe(false);
  });

  it('new account: writes before the tour, also on Script', () => {
    const account = { ...facts, ...fresh, signedUpHere: true, dataReady: false };
    expect(checkAccount(NEWEST, account)).toBe('write');
  });

  it('sign-in on a new device, the pull does not end: writes nothing', () => {
    expect(result({ ...fresh, dataReady: false })).toBe('later');
  });

  it('roll back to a lower newest text: nothing', () => {
    expect(result({ releaseSeen: '0.1.0-alpha.4' })).toBe('nothing');
  });

  it('second device offline: shows when its own log has no event for this version', () => {
    expect(result({ releaseSeen: '0.1.0-alpha.2' })).toBe('show');
  });
});

describe('seenVersion', () => {
  it.each([
    [null, null, null],
    ['0.1.0', null, '0.1.0'],
    [null, '0.1.0', '0.1.0'],
    ['0.1.0-alpha.10', '0.1.0', '0.1.0'],
    ['0.2.0', '0.1.0', '0.2.0'],
  ])('of %s and %s is %s', (releaseSeen, rejectedRelease, seen) => {
    expect(seenVersion({ releaseSeen, rejectedRelease })).toBe(seen);
  });
});

describe('the decision of a page load', () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  function question(change: Partial<WhatsNewQuestion<WhatsNewFacts>> = {}) {
    return {
      userId: 'u1',
      entries: NEWEST,
      ended: [] as string[],
      facts: vi.fn(async () => facts),
      ...change,
    };
  }
  const withFacts = (change: Partial<WhatsNewFacts>) => async () => ({ ...facts, ...change });

  it('ends after show, for this user only', async () => {
    const first = question();
    await expect(askAfterWait(first)).resolves.toBe('show');
    await expect(askAfterWait(first)).resolves.toBe('nothing');
    await expect(askAfterWait({ ...first, userId: 'u2' })).resolves.toBe('show');
  });

  it.each<[string, Partial<WhatsNewFacts>]>([
    ['nothing', { releaseSeen: '0.1.0-alpha.3' }],
    ['write', { signedUpHere: true }],
    ['next-start', { controlUsed: true }],
  ])('ends after %s', async (expected, change) => {
    const first = question({ facts: withFacts(change) });
    await expect(askAfterWait(first)).resolves.toBe(expected);
    await expect(askAfterWait({ ...first, facts: withFacts({}) })).resolves.toBe('nothing');
  });

  it('decides again on a later visit', async () => {
    const first = question({ facts: withFacts({ messageFirst: true }) });
    await expect(askBeforeWait(first)).resolves.toBe('later');
    await expect(askBeforeWait({ ...first, facts: withFacts({}) })).resolves.toBeNull();
    await expect(askAfterWait({ ...first, facts: withFacts({}) })).resolves.toBe('show');
  });

  it('gives no result for an old account on another place', async () => {
    const first = question();
    await expect(askOnOtherPlace(first)).resolves.toBeNull();
    expect(first.ended).toEqual([]);
  });

  it('decides again when the popup did not open', async () => {
    const first = question({ ended: ['u2'] });
    await expect(askAfterWait(first)).resolves.toBe('show');
    popupNotOpened('u1', first.ended);
    expect(first.ended).toEqual(['u2']);
    popupNotOpened('u1', first.ended);
    expect(first.ended).toEqual(['u2']);
    await expect(askAfterWait(first)).resolves.toBe('show');
  });

  it('shows one popup for two questions at the same time', async () => {
    const first = question();
    await expect(Promise.all([askAfterWait(first), askAfterWait(first)])).resolves.toEqual([
      'show',
      'nothing',
    ]);
  });

  it('reads nothing with an empty file', async () => {
    const first = question({ entries: [] });
    await expect(askAfterWait(first)).resolves.toBe('nothing');
    expect(first.facts).not.toHaveBeenCalled();
  });

  it('decides nothing when nobody is signed in', async () => {
    const first = question({ userId: undefined });
    await expect(askAfterWait(first)).resolves.toBe('later');
    expect(first.facts).not.toHaveBeenCalled();
    expect(first.ended).toEqual([]);
  });

  it('shows nothing and does not reject when the storage fails', async () => {
    vi.spyOn(console, 'warn').mockImplementation(() => {});
    const first = question({ facts: vi.fn(() => Promise.reject(new Error('no database'))) });
    for (const ask of [askOnOtherPlace, askBeforeWait, askAfterWait]) {
      await expect(ask(first)).resolves.toBe('later');
    }
    expect(first.ended).toEqual([]);
  });
});
