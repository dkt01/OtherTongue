import { describe, expect, it } from 'vitest';
import { supportsApp } from './version';

describe('supportsApp', () => {
  it.each([
    ['1.2.3', '1.2.3'],
    ['1.2.2', '1.2.3'],
    ['1.1.9', '1.2.0'],
    ['0.9.9', '1.0.0'],
    ['1.9.0', '1.10.0'],
    ['1.2.3', '1.2.3-rc.1'],
    ['1.2.3', '1.2.3+build.5'],
  ])('accepts a pack for %s in app %s', (min, app) => {
    expect(supportsApp(min, app)).toBe(true);
  });

  it.each([
    ['1.2.4', '1.2.3'],
    ['1.3.0', '1.2.9'],
    ['2.0.0', '1.9.9'],
    ['1.2.4', '1.2.3-rc.1'],
  ])('refuses a pack for %s in app %s', (min, app) => {
    expect(supportsApp(min, app)).toBe(false);
  });

  it.each([undefined, 1, '', '1.2', '1.2.3.4', '01.2.3', '1.2.3-rc.1', '9007199254740993.0.0'])(
    'refuses the minimum version %s',
    (min) => {
      expect(supportsApp(min, '1.2.3')).toBe(false);
    },
  );

  it.each(['', '1.2', '1.2.x', '1.2.3rc1'])('refuses every pack in app version "%s"', (app) => {
    expect(supportsApp('0.0.1', app)).toBe(false);
  });
});
