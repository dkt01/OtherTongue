import { describe, expect, it } from 'vitest';
import { barStays, LATE_PRESS_MS, latePressGuard } from './sheet';

describe('the pinned bar', () => {
  it('stays while it takes 25% of the sheet or less', () => {
    expect(barStays(100, 400)).toBe(true);
    expect(barStays(101, 400)).toBe(false);
  });
});

describe('a late press', () => {
  function start() {
    let time = 1000;
    const press = latePressGuard(() => time);
    return { press, pass: (ms: number) => (time += ms) };
  }

  it('does nothing before the first frame and for 500 ms after it', () => {
    const { press, pass } = start();
    expect(press.down(true)).toBe(true);
    expect(press.click()).toBe(true);
    press.shown();
    pass(LATE_PRESS_MS - 1);
    expect(press.down(true)).toBe(true);
    expect(press.click()).toBe(true);
    pass(1);
    expect(press.down(true)).toBe(false);
    expect(press.click()).toBe(false);
  });

  it('lets a key and a click with no press of a pointer work at once', () => {
    const { press } = start();
    press.shown();
    expect(press.click()).toBe(false);
    // A press that ended with no click, then Enter on a button.
    press.down(true);
    press.key();
    expect(press.click()).toBe(false);
  });

  it('drops a late press that the browser cancels', () => {
    const { press } = start();
    expect(press.down(true)).toBe(true);
    press.cancel();
    expect(press.click()).toBe(false);
  });

  it('does not count a press beside the controls', () => {
    const { press } = start();
    press.shown();
    expect(press.down(false)).toBe(false);
    expect(press.click()).toBe(false);
  });
});
