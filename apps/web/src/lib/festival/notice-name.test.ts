import { describe, expect, it } from 'vitest';
import { noticeName, SOFT_HYPHEN } from './notice-name';

describe('the name of a festival in the notice', () => {
  const breaks = { 'te-fest-a': `Maha${SOFT_HYPHEN}shiva${SOFT_HYPHEN}ratri` };

  it('has the break points of the festival', () => {
    expect(noticeName('te-fest-a', 'Mahashivaratri', breaks)).toBe('Maha\u00ADshiva\u00ADratri');
  });

  it('is the name of the pack for a festival with no break point', () => {
    expect(noticeName('te-fest-b', 'Mahashivaratri', breaks)).toBe('Mahashivaratri');
    expect(noticeName('constructor', 'Ugadi', breaks)).toBe('Ugadi');
    expect(noticeName('toString', 'Ugadi', {})).toBe('Ugadi');
  });

  it('is the name of the pack if the pack changed the name', () => {
    expect(noticeName('te-fest-a', 'Maha Shivaratri', breaks)).toBe('Maha Shivaratri');
  });

  it('has no break point in a release: no person selected one yet', () => {
    // The test build is not the `e2e` build, so this is the list of a release.
    expect(noticeName('te-fest-long', 'Longfestivalnameday')).toBe('Longfestivalnameday');
  });
});
