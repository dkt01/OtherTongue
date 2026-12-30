import { beforeEach, describe, expect, it } from 'vitest';
import { createClickRules } from './click-rules';

/** Keyboard spec section 4.2, step 1. `detail` is 1 for a pointer click and 0 for Enter. */
describe('click rules', () => {
  let time = 0;
  let rules = createClickRules(() => time);

  beforeEach(() => {
    time = 0;
    rules = createClickRules(() => time);
  });

  const press = (id: string) => {
    rules.pointerDown(id);
    rules.pointerUp();
  };

  it('ignores the click that follows a pointer press', () => {
    press('ka');
    expect(rules.click('ka', 1)).toBe(false);
  });

  it('keeps the flag when pointerleave comes after pointerup, as for a touch tap', () => {
    press('ka');
    rules.pointerLeave('ka');
    expect(rules.click('ka', 1)).toBe(false);
  });

  it('presses on a click with detail 0, also right after a pointer press', () => {
    press('ka');
    expect(rules.click('ka', 0)).toBe(true);
  });

  it('clears the flag on a drag off while down', () => {
    rules.pointerDown('ka');
    rules.pointerLeave('ka');
    rules.pointerUp();
    expect(rules.click('ka', 1)).toBe(true);
  });

  it('keeps the flag when the pointer leaves another key', () => {
    rules.pointerDown('ka');
    rules.pointerLeave('space');
    rules.pointerUp();
    expect(rules.click('ka', 1)).toBe(false);
  });

  it('clears the flag on pointercancel', () => {
    rules.pointerDown('ka');
    rules.pointerCancel();
    expect(rules.click('ka', 1)).toBe(true);
  });

  it('presses on a click with no pointerdown, such as a TalkBack double-tap', () => {
    expect(rules.click('ka', 1)).toBe(true);
  });

  it('ignores the click of another key within 300 ms of the pointerup', () => {
    press('ka');
    time = 300;
    expect(rules.click('sign-aa', 1)).toBe(false);
    expect(rules.click('sign-aa', 1)).toBe(true);
  });

  it('presses on a click of another key after 300 ms', () => {
    press('ka');
    time = 301;
    expect(rules.click('sign-aa', 1)).toBe(true);
  });

  it('presses on a click of another key with detail 0', () => {
    press('ka');
    expect(rules.click('sign-aa', 0)).toBe(true);
  });

  it('holds the flag for 1000 ms after pointerup, not longer', () => {
    press('ka');
    time = 1000;
    expect(rules.click('ka', 1)).toBe(false);
    press('ka');
    time = 2001;
    expect(rules.click('ka', 1)).toBe(true);
  });

  it('presses a click-only key after a press whose click never came', () => {
    press('sign-aa');
    rules.clickOnlyDown('hide');
    rules.pointerUp();
    expect(rules.click('hide', 1)).toBe(true);
  });

  it('forgets the click-only press after a press on another key or a cancel', () => {
    rules.clickOnlyDown('hide');
    press('ka');
    expect(rules.click('hide', 1)).toBe(false);
    rules.clickOnlyDown('hide');
    press('ka');
    rules.clickOnlyDown('hide');
    rules.pointerCancel();
    press('ka');
    expect(rules.click('hide', 1)).toBe(false);
  });

  it('keeps the flag of another key while a click-only key is pressed', () => {
    rules.pointerDown('ka');
    rules.clickOnlyDown('hide');
    rules.pointerUp();
    expect(rules.click('ka', 1)).toBe(false);
  });

  it('ignores one click only for each press', () => {
    press('ka');
    expect(rules.click('ka', 1)).toBe(false);
    expect(rules.click('ka', 1)).toBe(true);
  });
});
